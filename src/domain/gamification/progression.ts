/**
 * Reglas puras de progresión (XP, nivel, racha, atributos) — capa de Dominio.
 * Sin base de datos ni React: mismas entradas → mismas salidas.
 */

/** XP necesaria para subir un nivel. */
export const XP_PER_LEVEL = 600;

/** Acota un atributo/estadística al rango 0–100. */
export const clampStat = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n));

/** Un efecto está activo si le quedan usos y no ha expirado. */
export function isEffectActive(e: { uses_left: number | null; expires_at: string | null }, now = Date.now()) {
  if (e.uses_left !== null && e.uses_left <= 0) return false;
  if (e.expires_at !== null && Date.parse(e.expires_at) < now) return false;
  return true;
}

/** Suma XP y sube los niveles que correspondan. */
export function applyXp(xp: number, level: number, gained: number) {
  let nextXp = xp + gained;
  let nextLevel = level;
  while (nextXp >= XP_PER_LEVEL) {
    nextXp -= XP_PER_LEVEL;
    nextLevel += 1;
  }
  return { xp: nextXp, level: nextLevel, leveledUp: nextLevel > level };
}

/**
 * Calcula la racha tras completar una misión hoy.
 * Ayer → +1; hoy → igual; un solo día perdido (anteayer) con Escudo Emocional → +1 (y se gasta); si no → 1.
 */
export function nextStreak(params: {
  last: string | null;
  today: string;
  yesterday: string;
  beforeYesterday: string;
  streak: number;
  hasShield: boolean;
}) {
  const { last, today, yesterday, beforeYesterday, streak, hasShield } = params;
  if (last === today) return { streak, shieldUsed: false };
  if (last === yesterday) return { streak: streak + 1, shieldUsed: false };
  if (hasShield && streak > 0 && last === beforeYesterday) return { streak: streak + 1, shieldUsed: true };
  return { streak: 1, shieldUsed: false };
}

/** Aplica deltas (y bonus opcionales) a un mapa de valores 0–100. */
export function applyDeltas<K extends string>(
  base: Record<K, number>,
  deltas: Partial<Record<K, number>>,
  bonus: Partial<Record<string, number>> = {},
): Record<K, number> {
  const out = {} as Record<K, number>;
  for (const k of Object.keys(base) as K[]) {
    out[k] = clampStat(base[k] + (deltas[k] ?? 0) + Math.round(bonus[k] ?? 0));
  }
  return out;
}

// shortcut: un solo huso horario (Colombia, UTC-5, sin horario de verano); si la app sale del país, usar la zona de cada estudiante.
const APP_UTC_OFFSET_MS = -5 * 3_600_000;

/**
 * Día del calendario en Colombia (YYYY-MM-DD) desplazado `days` días desde `now`.
 * El servidor corre en UTC: sin el desfase, desde las 19:00 de Bogotá ya contaba el día siguiente.
 */
export const isoDay = (now: number, days = 0) =>
  new Date(now + APP_UTC_OFFSET_MS + days * 86_400_000).toISOString().slice(0, 10);

/** Día en Colombia de una marca de tiempo guardada (answered_at, generated_at…). Una fecha sola se deja igual. */
export const dayOf = (timestamp: string) => (timestamp.length <= 10 ? timestamp : isoDay(Date.parse(timestamp)));

/** Días de diferencia entre dos fechas ISO `YYYY-MM-DD` (NaN si alguna no es válida). */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.NaN;
  return Math.round((b - a) / 86_400_000);
}

/** Racha vigente: la guardada solo vale si la última misión fue hoy o ayer; si no, ya se rompió (solo se guarda al completar). */
export const effectiveStreak = (streak: number | null, last: string | null, now: number) =>
  last && last >= isoDay(now, -1) ? (streak ?? 0) : 0;
