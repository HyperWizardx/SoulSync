/**
 * Registro de una misión completada — capa de Infraestructura.
 * La recompensa sale SIEMPRE del catálogo de misiones (no del teléfono) y la afinidad del
 * arquetipo guardado en el perfil suma XP. Lo usan la server function y la herramienta MCP.
 * Lee con la sesión del usuario (RLS) y escribe el progreso con gameWriter: el navegador no puede.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { getMissionById, missionCategory, pathBlocker } from "@/domain/gamification/missionsData";
import { isEffectActive, isoDay } from "@/domain/gamification/progression";
import { CATEGORY_LABEL, isAffine } from "@/domain/identity/archetype";
import { planMissionCompletion } from "@/application/gamification/completeMission";
import { addTimelineEvent, hasActiveConsent } from "./wellbeingRepository";
import { consumeUses, evaluateAndGrant } from "./gamificationRepository";
import { markRecommendationTaken } from "./recommendationRepository";
import { gameWriter } from "./gameWriter";

type Db = SupabaseClient<Database>;

export class UnknownMissionError extends Error {
  constructor(id: string) { super(`Misión desconocida: ${id}`); }
}

type CompletionResult = {
  leveledUp: boolean; newLevel: number; xp: number; streak: number; unlockedAchievements: string[];
  gainedXp: number; gainedCoins: number; gainedGems: number; boosted: boolean; affinity: boolean;
  /** true = ya se cobró hoy: cuenta como práctica, sin recompensa. */
  repeated: boolean;
};

/** Código de Postgres para "fila duplicada" (índice único de un cobro por misión y día). */
const UNIQUE_VIOLATION = "23505";

async function readPlayer(db: Db, userId: string) {
  const [pRes, sRes, aRes] = await Promise.all([
    db.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
    db.from("user_stats").select("*").eq("user_id", userId).maybeSingle(),
    db.from("user_attributes").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  if (!pRes.data || !sRes.data || !aRes.data) throw new Error("Perfil no inicializado");
  return { p: pRes.data, s: sRes.data, a: aRes.data };
}

export async function completeCatalogMission(
  db: Db, userId: string, input: { missionId: string; durationSeconds?: number },
): Promise<CompletionResult> {
  const mission = getMissionById(input.missionId);
  if (!mission) throw new UnknownMissionError(input.missionId);
  const category = missionCategory(mission);
  const isAR = mission.isAR ?? false;
  const r = mission.reward;

  // 1. Estado actual, objetos activos/equipados y si esta misión ya se cobró hoy (día de Colombia).
  const now = Date.now();
  const today = isoDay(now);
  const [player, efRes, invRes, todayRes, writer] = await Promise.all([
    readPlayer(db, userId),
    db.from("item_effects").select("*").eq("user_id", userId),
    db.from("inventory").select("*").eq("user_id", userId).eq("equipped", true),
    db.from("mission_completions").select("id").eq("user_id", userId).eq("mission_id", mission.id).eq("completed_date", today).limit(1),
    gameWriter(db),
  ]);
  let { p, s, a } = player;
  if (mission.requiredLevel && p.level < mission.requiredLevel) throw new Error(`Requiere nivel ${mission.requiredLevel}`);
  if (mission.archetype !== undefined && mission.archetype !== p.archetype) throw new Error("Esta misión es exclusiva de otro arquetipo.");
  if (mission.path) {
    const { data: doneRows } = await db.from("mission_completions").select("mission_id").eq("user_id", userId).like("mission_id", `${mission.path.id}-%`);
    const blocker = pathBlocker(mission, new Set((doneRows ?? []).map((r) => r.mission_id as string)));
    if (blocker) throw new Error(`Primero cumple «${blocker.title}»`);
  }

  const effects = (efRes.data ?? [])
    .map((row) => ({
      id: row.id as string,
      item_key: row.item_key as string,
      effect: row.effect as string,
      magnitude: Number(row.magnitude),
      uses_left: (row.uses_left as number | null) ?? null,
      expires_at: (row.expires_at as string | null) ?? null,
    }))
    .filter((e) => isEffectActive(e));
  const equippedKeys = (invRes.data ?? []).map((row) => (row.item_key as string | null) ?? "");
  const affinity = isAffine(p.archetype, category);

  // Una misión paga una vez por día: repetirla (o repetir la petición) es práctica sin recompensa.
  const repeat = (): CompletionResult => ({
    leveledUp: false, newLevel: p.level, xp: p.xp, streak: p.streak, unlockedAchievements: [],
    gainedXp: 0, gainedCoins: 0, gainedGems: 0, boosted: false, affinity, repeated: true,
  });
  if (todayRes.data?.length) return repeat();

  // 2. Caso de uso: cálculo puro del resultado con la recompensa del catálogo.
  const plan = (st: typeof player) => planMissionCompletion(
    {
      xp: st.p.xp, level: st.p.level, coins: st.p.coins, gems: st.p.gems, streak: st.p.streak, lastMissionDate: st.p.last_mission_date,
      stats: { bienestar: st.s.bienestar, resiliencia: st.s.resiliencia, energia: st.s.energia, claridad: st.s.claridad },
      attributes: {
        resiliencia: st.a.resiliencia, empatia: st.a.empatia, mindfulness: st.a.mindfulness,
        autoconocimiento: st.a.autoconocimiento, conexion_social: st.a.conexion_social, creatividad: st.a.creatividad,
      },
    },
    {
      xp: r.xp ?? 0, coins: r.coins ?? 0, gems: r.gems ?? 0, stats: r.stats ?? {},
      attributes: {
        resiliencia: r.attributes?.resiliencia, empatia: r.attributes?.empatia, mindfulness: r.attributes?.mindfulness,
        autoconocimiento: r.attributes?.autoconocimiento, conexion_social: r.attributes?.conexionSocial, creatividad: r.attributes?.creatividad,
      },
    },
    effects,
    equippedKeys,
    now,
    affinity,
  );
  let result = plan({ p, s, a });

  // 3. Primero se reserva el cobro del día: con el índice único (migración 0012) dos peticiones a
  // la vez no pueden pasar ambas; la que llega segunda queda como práctica.
  const { data: claim, error: claimErr } = await writer.from("mission_completions").insert({
    user_id: userId, mission_id: mission.id, title: mission.title, xp_earned: result.gainedXp,
    is_ar: isAR, category, completed_date: result.today,
  }).select("id").single();
  if (claimErr) {
    if (claimErr.code === UNIQUE_VIOLATION) return repeat();
    throw new Error(claimErr.message);
  }
  const releaseClaim = () => writer.from("mission_completions").delete().eq("id", claim.id).eq("user_id", userId);

  // Luego se paga. El perfil se guarda solo si nadie lo cambió desde que se leyó (p. ej. una
  // compra a la vez); si cambió, se vuelve a leer y a calcular, hasta 3 intentos.
  for (let attempt = 0; ; attempt++) {
    const { data: saved, error: saveErr } = await writer.from("profiles").update(result.profile)
      .eq("user_id", userId).eq("xp", p.xp).eq("coins", p.coins).eq("gems", p.gems).select("user_id");
    if (saveErr) { await releaseClaim(); throw new Error(saveErr.message); }
    if (saved?.length) break;
    if (attempt >= 2) { await releaseClaim(); throw new Error("Tu progreso se está guardando. Intenta de nuevo en un momento."); }
    ({ p, s, a } = await readPlayer(db, userId));
    result = plan({ p, s, a });
  }
  const results = await Promise.all([
    writer.from("user_stats").update(result.stats).eq("user_id", userId),
    writer.from("user_attributes").update(result.attributes).eq("user_id", userId),
  ]);
  const err = results.find((res) => res.error)?.error;
  if (err) throw new Error(err.message);

  // 4. Telemetría de bienestar (solo con consentimiento) y logros, en paralelo: tablas distintas.
  const recordTelemetry = async () => {
    const [, consented] = await Promise.all([consumeUses(writer, userId, result.effectsToConsume), hasActiveConsent(db, userId)]);
    if (!consented) return;
    await Promise.all([
      writer.from("task_events").insert({
        user_id: userId, mission_id: mission.id, title: mission.title, category, status: "completed",
        duration_seconds: input.durationSeconds ?? 0, is_ar: isAR, occurred_date: result.today,
      }),
      addTimelineEvent(db, userId, {
        kind: "task_completed",
        title: `Misión cumplida: ${mission.title}`,
        detail: `+${result.gainedXp} XP · ${CATEGORY_LABEL[category]}${result.boosted ? " · con objeto activo" : ""}${affinity ? " · afín a tu arquetipo" : ""}`,
        payload: { missionId: mission.id, xp: result.gainedXp, isAR, boosted: result.boosted, affinity },
      }),
    ]);
    // El hito va después de la tarea para que el historial los muestre en orden.
    if (result.leveledUp) {
      await addTimelineEvent(db, userId, {
        kind: "milestone", title: `Subiste a nivel ${result.profile.level}`,
        detail: "¡Tu héroe se hizo más fuerte!", payload: { level: result.profile.level },
      });
    }
  };
  const [unlocked] = await Promise.all([
    evaluateAndGrant(db, userId, { level: result.profile.level, streak: result.profile.streak }),
    recordTelemetry(),
    markRecommendationTaken(db, userId, mission.id, result.today), // evalúa el recomendador
  ]);

  return {
    leveledUp: result.leveledUp,
    newLevel: result.profile.level,
    xp: result.profile.xp,
    streak: result.profile.streak,
    unlockedAchievements: unlocked,
    gainedXp: result.gainedXp,
    gainedCoins: result.gainedCoins,
    gainedGems: r.gems ?? 0,
    boosted: result.boosted,
    affinity,
    repeated: false,
  };
}
