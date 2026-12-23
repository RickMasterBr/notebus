// Aceite do v1-e4-10 (coordenação): a linha de paragens e as quatro linhas da tela cheia (D-570, D-576). Não alterar.
import { describe, expect, it } from "vitest";
import { journeyStops } from "./journeyStops";
import { tripProgress } from "./tripProgress";

const rows = Array.from({ length: 10 }, (_, i) => ({ position: i + 2, stopId: `s${i}`, name: `P${i + 2}`, time: `08:${String(16 + i * 2).padStart(2, "0")}`, approximate: i % 2 === 0, number: null, minute: 496 + i * 2 }));
const board = { position: 1, name: "Arrabalde", time: "08:13" };
const stops = (nowMinute: number | null, chosenPosition: number | null = 9) => journeyStops({ rows, board, chosenPosition, nowMinute });
const lines = (v: ReturnType<typeof stops>) => v.collapsed.map((r) => [r.kind, r.text]);

describe("paragens a bordo", () => {
  it("quatro linhas: embarque, a próxima, mais N paragens e a descida", () => {
    const v = stops(495);
    expect(lines(v)).toEqual([["board", "Arrabalde"], ["next", "P2"], ["more", "mais 6 paragens"], ["alight", "P9"]]);
    expect(v.collapsed[1]!.time).toBe("~08:16");
    expect(v.collapsed[3]!.time).toBe("08:30");
    expect(v.collapsed[0]!.a11y).toBe("Embarque: Arrabalde, 08:13");
    expect(v.collapsed[2]!.a11y).toBe("mais 6 paragens. Ver todas as paragens");
    expect(v.remaining).toBe(8);
  });
  it("a próxima avança na hora da paragem: um antes, o minuto e um depois", () => {
    expect([stops(495).next!.name, stops(496).next!.name, stops(497).next!.name]).toEqual(["P2", "P3", "P3"]);
  });
  it("a próxima deve ser a sua: quando a próxima, pela hora, é a da descida", () => {
    expect(stops(507).nextIsAlight).toBe(false);
    expect(stops(508).nextIsAlight).toBe(true);
    expect(lines(stops(508))).toEqual([["board", "Arrabalde"], ["alight", "P9"]]);
    expect(stops(700).nextIsAlight).toBe(true);
    expect(stops(700).remaining).toBe(1);
    expect(stops(700, null).nextIsAlight).toBe(false);
  });
  it("uma paragem no meio é mais 1 paragem; sem descida não há linha de descida", () => {
    expect(lines(stops(505))[2]).toEqual(["more", "mais 1 paragem"]);
    expect(lines(stops(495, null))).toEqual([["board", "Arrabalde"], ["next", "P2"], ["more", "mais 9 paragens"]]);
  });
  it("a linha do cartão vai do embarque à descida e reaproveita tripProgress", () => {
    const v = stops(501);
    expect(v.dots).toHaveLength(8);
    expect(v.dots.filter((d) => d.passed)).toHaveLength(3);
    expect(v.dots[v.dots.length - 1]).toEqual({ position: 9, passed: false, isAlight: true });
    expect(v.progress).toBe(tripProgress(rows, 1, 9, 501));
    expect(v.nowMinute).toBe(501);
  });
  it("propriedade: nunca mais de quatro linhas, e o que falta só diminui", () => {
    for (const chosen of [null, 2, 3, 4, 9, 11, 99]) {
      let left = Infinity;
      for (let m = 490; m < 525; m++) {
        const v = stops(m, chosen);
        expect(v.collapsed.length).toBeLessThanOrEqual(4);
        expect(v.remaining).toBeLessThanOrEqual(left);
        left = v.remaining;
      }
    }
    expect(journeyStops({ rows: [], board, chosenPosition: null, nowMinute: 500 }).collapsed).toHaveLength(1);
    expect(stops(null).next!.name).toBe("P2");
  });
});
