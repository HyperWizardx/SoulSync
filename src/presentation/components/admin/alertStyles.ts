// Estilo y texto de seguimiento de cada prioridad de alerta (panel y ficha del estudiante).
import { AlertTriangle, BellRing, Eye } from "lucide-react";
import type { AlertPriority, StudentAlert } from "@/service/server-functions/admin.functions";
import { FOLLOW_UP_WINDOW_DAYS } from "@/domain/research/alerts";

export const PRIORITY_STYLE: Record<AlertPriority, { label: string; chip: string; Icon: typeof AlertTriangle }> = {
  urgente: { label: "Urgente", chip: "bg-destructive/15 text-destructive", Icon: AlertTriangle },
  atencion: { label: "Atención", chip: "bg-amber-500/15 text-amber-500", Icon: BellRing },
  vigilar: { label: "Vigilar", chip: "bg-sky-500/15 text-sky-500", Icon: Eye },
};

/** Texto del estado del seguimiento según la ventana de su prioridad. */
export function followUpText(a: Pick<StudentAlert, "priority" | "daysSinceFollowUp" | "followUpPending">) {
  if (a.daysSinceFollowUp === null) return "Seguimiento pendiente · sin registros";
  const when = a.daysSinceFollowUp === 0 ? "hoy" : a.daysSinceFollowUp === 1 ? "ayer" : `hace ${a.daysSinceFollowUp} días`;
  return a.followUpPending
    ? `Seguimiento pendiente · último ${when} (ventana ${FOLLOW_UP_WINDOW_DAYS[a.priority]} d)`
    : `Seguimiento al día · ${when}`;
}
