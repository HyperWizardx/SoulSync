/**
 * El equipo (psicología e investigación) prueba la app con sus propias cuentas: esas cuentas no son
 * estudiantes, así que se quitan de cada lista con `user_id` antes de armar paneles, métricas o entrenar.
 */
export function withoutStaff<T extends object>(snapshot: T, staff: ReadonlySet<string>): T {
  if (staff.size === 0) return snapshot;
  const out: Record<string, unknown> = { ...(snapshot as Record<string, unknown>) };
  for (const [key, value] of Object.entries(snapshot)) {
    if (Array.isArray(value)) out[key] = value.filter((row: { user_id?: unknown }) => !staff.has(String(row?.user_id)));
  }
  return out as T;
}
