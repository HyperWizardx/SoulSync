import { dayOf } from "../gamification/progression";
import type { RiskLevel, TrendDirection } from "@/domain/wellbeing/types";

/**
 * Código de participante estable y seudónimo derivado del id de usuario.
 * Determinista: el mismo usuario siempre obtiene el mismo código, y el código
 * no permite reconstruir el id original de forma trivial.
 */
export function participantCode(userId: string): string {
  const hex = userId.replace(/[^a-f0-9]/gi, "").toUpperCase();
  return `P-${hex.slice(0, 6) || "000000"}`;
}

export interface StudentRow {
  userId: string;
  participantCode: string;
  name: string;
  email: string | null;
  level: number;
  streak: number;
  archetype: number | null;
  consent: "vigente" | "revocado" | "ninguno" | "desactualizado";
  riskLevel: RiskLevel | null;
  score: number | null;
  trend: TrendDirection | null;
  coverage: number;
  checkins14: number;
  missions7: number;
  skipped7: number;
  adherence7: number | null;
  lastCheckin: string | null;
  lastActivity: string | null;
  /** Criterio v4: confianza, reglas de seguridad activadas y factores principales. */
  confidence?: "alta" | "media" | "baja" | null;
  safetyFlags?: number;
  topFactors?: string[];
  lastFollowUp?: string | null;
  /** Último WHO-5 (0–25) de las últimas 4 semanas, solo con consentimiento vigente. */
  who5Raw?: number | null;
  /** El pronóstico de ánimo anticipa una bajada en los próximos registros. */
  forecastDip?: boolean;
}

export interface PopulationMetrics {
  total: number;
  withConsent: number;
  withSignal: number;
  riskDistribution: Record<RiskLevel, number>;
  trendDistribution: Record<TrendDirection, number>;
  avgAdherence7: number | null;
  avgCheckins14: number | null;
  avgCoverage: number | null;
  skipRate: number | null;
  activeToday: number;
}

const RISK_KEYS: RiskLevel[] = ["bajo", "moderado", "alto", "insuficiente"];
const TREND_KEYS: TrendDirection[] = ["mejorando", "estable", "empeorando", "indeterminada"];

const mean = (values: number[]): number | null =>
  values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;

/** Agrega la población a partir de las filas ya calculadas. Función pura. */
export function aggregatePopulation(rows: StudentRow[], today: string): PopulationMetrics {
  const riskDistribution = Object.fromEntries(RISK_KEYS.map((k) => [k, 0])) as Record<RiskLevel, number>;
  const trendDistribution = Object.fromEntries(TREND_KEYS.map((k) => [k, 0])) as Record<
    TrendDirection,
    number
  >;

  let withConsent = 0;
  let withSignal = 0;
  let activeToday = 0;
  let completed = 0;
  let skipped = 0;
  const adherences: number[] = [];
  const checkinCounts: number[] = [];
  const coverages: number[] = [];

  for (const row of rows) {
    if (row.consent === "vigente") withConsent += 1;
    if (row.riskLevel) {
      riskDistribution[row.riskLevel] += 1;
      if (row.riskLevel !== "insuficiente") withSignal += 1;
    }
    if (row.trend) trendDistribution[row.trend] += 1;
    if (row.lastActivity && dayOf(row.lastActivity) === today) activeToday += 1;
    if (row.adherence7 !== null) adherences.push(row.adherence7);
    if (row.consent === "vigente") {
      checkinCounts.push(row.checkins14);
      coverages.push(row.coverage);
    }
    completed += row.missions7;
    skipped += row.skipped7;
  }

  return {
    total: rows.length,
    withConsent,
    withSignal,
    riskDistribution,
    trendDistribution,
    avgAdherence7: mean(adherences),
    avgCheckins14: mean(checkinCounts),
    avgCoverage: mean(coverages),
    skipRate: completed + skipped === 0 ? null : skipped / (completed + skipped),
    activeToday,
  };
}

/** Serializa CSV sin permitir fórmulas en textos aportados por participantes. */
export function toCsv(headers: string[], rows: (string | number | null)[][]): string {
  const escape = (v: string | number | null) => {
    const raw = v === null || v === undefined ? "" : String(v);
    // El prefijo se aplica a texto, no a números negativos legítimos.
    const s = typeof v === "string" && /^[\s\u0000-\u001f\u007f]*[=+@-]/.test(raw) ? `'${raw}` : raw;
    return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
}
