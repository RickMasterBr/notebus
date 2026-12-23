// Aceite do contrato v1-e4-12 (D-570, D-571): a linha de paragens do cartão. Escrito pela coordenação; o worker não o altera.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { STOP_EDGE, stopLineLayout } from "./stopLineLayout";

const line = (count: number, passed: number, chosen = true) => ({
  dots: Array.from({ length: count }, (_, i) => ({ position: i + 2, passed: i < passed, isAlight: chosen && i === count - 1 })),
  progress: count === 0 ? null : passed / count,
});

describe("a linha de paragens", () => {
  it("bolinhas igualmente espaçadas, a descida no fim e o selo na posição provável", () => {
    const at = stopLineLayout(line(4, 2), 316);
    expect(at.board).toBe(8);
    expect(at.end).toBe(308);
    expect(at.dots.map((d) => d.x)).toEqual([83, 158, 233, 308]);
    expect(at.dots.map((d) => d.passed)).toEqual([true, true, false, false]);
    expect(at.dots.map((d) => d.isAlight)).toEqual([false, false, false, true]);
    expect(at.badge).toBe(158);
  });

  it("sem paragens ou sem hora, o selo fica no embarque", () => {
    expect(stopLineLayout(line(0, 0), 316)).toMatchObject({ dots: [], badge: 18 });
    expect(stopLineLayout({ ...line(4, 0), progress: null }, 316).badge).toBe(18);
  });

  it("propriedade: nada sai da largura, nada se encosta, a descida nunca some nem é tapada, e o selo só avança", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 80 }), fc.integer({ min: 240, max: 700 }), fc.boolean(), (count, width, chosen) => {
        let last = 0;
        for (let passed = 0; passed <= count; passed++) {
          const at = stopLineLayout(line(count, passed, chosen), width);
          const xs = at.dots.map((d) => d.x);
          expect(xs.every((x, i) => x > (i === 0 ? at.board : xs[i - 1]! + 7) && x <= width - STOP_EDGE)).toBe(true);
          expect(at.dots[at.dots.length - 1]).toMatchObject({ x: at.end, isAlight: chosen });
          expect(at.badge - 18).toBeGreaterThanOrEqual(0);
          expect(at.badge + 18).toBeLessThanOrEqual(chosen ? at.end - STOP_EDGE : width);
          expect(at.badge).toBeGreaterThanOrEqual(last);
          last = at.badge;
        }
      }),
    );
  });
});
