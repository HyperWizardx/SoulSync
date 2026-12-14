/** Recomendaciones accionables: cada factor de riesgo con su misión de FACTOR_MISSION (una sola tabla). Dominio puro. */
import type { FactorExplanation } from "@/domain/wellbeing/types";
import { FACTOR_MISSION } from "@/domain/wellbeing/factorActions";
import { getMissionById } from "@/domain/gamification/missionsData";

export interface MissionSuggestion { missionId: string; title: string; reason: string; }

/** Hasta `limit` misiones únicas para los factores de riesgo de mayor contribución. El malestar en la escala no lleva misión: se deriva a Bienestar. */
export function suggestMissions(explanation: FactorExplanation[], limit = 3): MissionSuggestion[] {
  const out: MissionSuggestion[] = [];
  for (const f of explanation) {
    if (f.direction !== "riesgo") continue;
    const id = FACTOR_MISSION[f.key];
    const mission = id ? getMissionById(id) : undefined;
    if (mission && !out.some((o) => o.missionId === mission.id)) out.push({ missionId: mission.id, title: mission.title, reason: f.description });
    if (out.length >= limit) break;
  }
  return out;
}
