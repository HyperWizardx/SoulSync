/** Pruebas de las reglas de progresión del dominio. */
import { describe, expect, it } from "vitest";
import { applyDeltas, applyXp, dayOf, effectiveStreak, isEffectActive, isoDay, nextStreak } from "./progression";

const base = { today: "2026-10-20", yesterday: "2026-10-19", beforeYesterday: "2026-10-18" };

describe("progresión", () => {
  it("cada 600 XP se sube un nivel", () => {
    expect(applyXp(550, 2, 100)).toEqual({ xp: 50, level: 3, leveledUp: true });
    expect(applyXp(0, 1, 1250)).toEqual({ xp: 50, level: 3, leveledUp: true });
    expect(applyXp(10, 1, 20).leveledUp).toBe(false);
  });
  it("la racha sube si la última misión fue ayer", () => {
    expect(nextStreak({ ...base, last: "2026-10-19", streak: 4, hasShield: false })).toEqual({ streak: 5, shieldUsed: false });
  });
  it("la racha no cambia con una segunda misión el mismo día", () => {
    expect(nextStreak({ ...base, last: "2026-10-20", streak: 4, hasShield: true }).streak).toBe(4);
  });
  it("el escudo salva la racha tras un solo día perdido y se gasta", () => {
    expect(nextStreak({ ...base, last: "2026-10-18", streak: 4, hasShield: true })).toEqual({ streak: 5, shieldUsed: true });
  });
  it("el escudo no cubre una ausencia larga y no se gasta", () => {
    expect(nextStreak({ ...base, last: "2026-10-15", streak: 4, hasShield: true })).toEqual({ streak: 1, shieldUsed: false });
  });
  it("la racha guardada vale solo si la última misión fue hoy o ayer", () => {
    const now = Date.parse("2026-10-20T15:00:00Z");
    expect(effectiveStreak(20, "2026-10-20", now)).toBe(20);
    expect(effectiveStreak(20, "2026-10-19", now)).toBe(20);
    expect(effectiveStreak(20, "2026-10-07", now)).toBe(0);
    expect(effectiveStreak(5, null, now)).toBe(0);
  });
  it("sin escudo un hueco reinicia la racha a 1", () => {
    expect(nextStreak({ ...base, last: "2026-10-15", streak: 4, hasShield: false }).streak).toBe(1);
  });
  it("el día es el de Colombia: las 19:30 de Bogotá (00:30 UTC) siguen siendo el mismo día", () => {
    const tue1930Bogota = Date.parse("2026-10-21T00:30:00Z");
    expect(isoDay(tue1930Bogota)).toBe("2026-10-20");
    expect(isoDay(tue1930Bogota, -1)).toBe("2026-10-19");
    expect(isoDay(Date.parse("2026-10-21T05:00:00Z"))).toBe("2026-10-21");
    expect(dayOf("2026-10-21T00:30:00Z")).toBe("2026-10-20");
    expect(dayOf("2026-10-21")).toBe("2026-10-21");
  });
  it("los atributos quedan entre 0 y 100", () => {
    expect(applyDeltas({ a: 98, b: 2 }, { a: 5, b: -5 })).toEqual({ a: 100, b: 0 });
  });
  it("un efecto sin usos o expirado no está activo", () => {
    expect(isEffectActive({ uses_left: 0, expires_at: null })).toBe(false);
    expect(isEffectActive({ uses_left: null, expires_at: "2000-01-01T00:00:00Z" })).toBe(false);
    expect(isEffectActive({ uses_left: 2, expires_at: null })).toBe(true);
  });
});
