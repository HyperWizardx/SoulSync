/** Validación compartida de la fecha local que manda el teléfono — capa de Servicio. */
import { z } from "zod";

/** Fecha local del teléfono; se acepta solo si está a un día de la del servidor (zonas horarias). */
export const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(
  (d) => Math.abs(Date.parse(`${d}T12:00:00Z`) - Date.now()) <= 2 * 86_400_000,
  "Fecha fuera de rango",
);
