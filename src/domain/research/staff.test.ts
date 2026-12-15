import { describe, expect, it } from "vitest";
import { withoutStaff } from "./staff";

describe("withoutStaff", () => {
  it("quita las filas del equipo de cada lista y deja lo demás igual", () => {
    const emails = new Map([["a", "a@x"]]);
    const snap = { profiles: [{ user_id: "a" }, { user_id: "staff" }], checkins: [{ user_id: "staff", mood: 3 }], emails, since: "2026-12-01" };
    const out = withoutStaff(snap, new Set(["staff"]));
    expect(out.profiles).toEqual([{ user_id: "a" }]);
    expect(out.checkins).toEqual([]);
    expect(out.emails).toBe(emails);
    expect(out.since).toBe("2026-12-01");
    expect(snap.profiles).toHaveLength(2);
  });

  it("sin equipo devuelve lo mismo", () => {
    const snap = { profiles: [{ user_id: "a" }] };
    expect(withoutStaff(snap, new Set())).toBe(snap);
  });
});
