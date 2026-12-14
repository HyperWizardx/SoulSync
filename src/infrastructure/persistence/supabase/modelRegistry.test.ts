// fetchAll lee por páginas: un error a mitad no debe devolver datos incompletos como si fueran todos.
import { describe, expect, it } from "vitest";
import { fetchAll } from "./modelRegistry";

describe("fetchAll", () => {
  it("junta todas las páginas", async () => {
    const rows = await fetchAll(async (a, b) => ({ data: Array.from({ length: Math.min(b, 4) - a + 1 }, (_, i) => a + i).filter((n) => n < 5), error: null }), 2);
    expect(rows).toEqual([0, 1, 2, 3, 4]);
  });
  it("falla si una página falla, en vez de devolver solo las primeras", async () => {
    const page = async (a: number) => (a === 0 ? { data: [1, 2], error: null } : { data: null, error: { message: "timeout" } });
    await expect(fetchAll(page, 2)).rejects.toThrow();
  });
});
