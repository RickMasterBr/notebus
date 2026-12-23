// Aceite do contrato v1-e4-11b (D-565, D-569, D-577): a Régua em pontos de tela. Escrito pela coordenação; o worker não o altera.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { timeRuler, type TimeRulerInput } from "./timeRuler";
import { rulerLayout } from "./timeRulerLayout";

const MIN = 60_000;
const T = Date.UTC(2027, 0, 14, 8, 0);
const input = (over: Partial<Record<"early" | "usual" | "until" | "you", number>> & Partial<Pick<TimeRulerInput, "fromRecords" | "atStop" | "late">> = {}): TimeRulerInput => {
  const { early = 7, usual = 12, until = 16, you = 4, fromRecords = true, atStop = false, late = false } = over;
  return { early: T + early * MIN, usual: T + usual * MIN, until: T + until * MIN, you: T + you * MIN, fromRecords, atStop, late, lineCode: "1" };
};
const layout = (over: Parameters<typeof input>[0], width = 333) => rulerLayout(timeRuler(input(over)), width, 1);

describe("rulerLayout", () => {
  it("com folga: o caminho vai de você à barra, o selo fica no fim dela e o tracejado vem depois", () => {
    const at = layout({});
    expect(at.path).toEqual({ left: at.you, width: at.bar.left - at.you });
    expect(at.badge).toBe(at.bar.left + at.bar.width);
    expect(at.dashes.length).toBeGreaterThan(2);
    expect(at.dashes.every((d) => d.left >= at.badge && !d.gray)).toBe(true);
    expect(at.grayBar).toBeNull();
    expect(at.youLow).toBe(false);
  });

  it("dentro da barra não há caminho; em cima do selo a bolinha desce", () => {
    expect(layout({ you: 9, atStop: true }).path).toBeNull();
    expect(layout({ you: 12, atStop: true }).youLow).toBe(true);
  });

  it("atrasado: a barra cheia fica toda cinza e o tracejado só até agora", () => {
    const at = layout({ you: 14, atStop: true, late: true });
    expect(at.grayBar).toEqual(at.bar);
    expect(at.dashes[0]?.gray).toBe(true);
    expect(at.dashes[at.dashes.length - 1]?.gray).toBe(false);
  });

  it("sem registro: só o contorno, sem tracejado e sem cinza", () => {
    const at = layout({ fromRecords: false, you: 14, atStop: true, late: true });
    expect(at.dashes).toEqual([]);
    expect(at.tailLabel).toBeNull();
    expect(at.grayBar).toBeNull();
  });

  it("faixa de zero minuto ainda mostra um risco de barra", () => {
    expect(layout({ early: 12, usual: 12, until: 12 }).bar.width).toBe(2);
  });

  it("os nomes nunca saem da Régua nem se encostam, em qualquer hora e largura", () => {
    const case_ = fc.record({
      early: fc.integer({ min: 0, max: 20 }), a: fc.integer({ min: 0, max: 15 }), b: fc.integer({ min: 0, max: 15 }), you: fc.integer({ min: -30, max: 80 }),
      fromRecords: fc.boolean(), atStop: fc.boolean(), late: fc.boolean(), width: fc.integer({ min: 260, max: 420 }),
    });
    fc.assert(
      fc.property(case_, ({ a, b, width, early, ...rest }) => {
        const at = layout({ ...rest, early, usual: early + a, until: early + a + b }, width);
        const inside = [at.barLabel, at.tailLabel, at.youLabel, at.note].every((box) => box === null || (box.left >= 0 && box.left + box.width <= width + 1));
        const above = at.tailLabel === null || at.barLabel.left + at.barLabel.width <= at.tailLabel.left;
        const note = at.note;
        const below = note === null || (note.side === "right" ? at.youLabel.left + at.youLabel.width <= note.left : note.left + note.width <= at.youLabel.left);
        const whole = [at.you, at.badge, at.bar.left, at.bar.width, at.barLabel.left, at.youLabel.left].every(Number.isInteger);
        return inside && above && below && whole;
      }),
      { numRuns: 500 },
    );
  });
});
