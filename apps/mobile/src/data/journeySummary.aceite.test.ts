// Aceite do v1-e4-10 (coordenação): o porta a porta com "cerca de" (D-573). Não alterar.
import { describe, expect, it } from "vitest";
import { journeySummary, type JourneySummaryInput } from "./journeySummary";

const at = (hhmm: string) => Date.parse(`2027-01-04T${hhmm}:00Z`);
const full: JourneySummaryInput = {
  plan: { walkToStopMin: 6, walkToPlaceMin: 4 }, leftOriginAt: at("08:00"), stopArrivedAt: at("08:07"), boardedAt: at("08:13"),
  alightedAt: at("08:26"), arrivedAt: at("08:30"), arrivalEstimated: false, tableDiffMin: -1,
};
const sum = (over: Partial<JourneySummaryInput> = {}) => journeySummary({ ...full, ...over })!;
const parts = (v: ReturnType<typeof sum>) => v.segments.map((s) => s.text);

describe("porta a porta", () => {
  it("tudo por toque: sem cerca de, um trecho por linha com início e fim", () => {
    const v = sum();
    expect(v.headline).toBe("30 min porta a porta");
    expect(parts(v)).toEqual(["11 min a pé", "6 min esperando", "13 min no ônibus"]);
    expect(v.legs.map((l) => [l.kind, l.hours])).toEqual([["walk_to_stop", "08:00–08:07"], ["wait", "08:07–08:13"], ["bus", "08:13–08:26"], ["walk_to_place", "08:26–08:30"]]);
    expect(v.table).toBe("1 min antes da tabela");
    expect(v.a11y).toBe("30 min porta a porta. 11 min a pé. 6 min esperando. 13 min no ônibus. 1 min antes da tabela");
  });
  it("sem o toque em Cheguei ao ponto, a pé e espera são cerca de; o total continua medido", () => {
    const v = sum({ stopArrivedAt: null });
    expect(v.headline).toBe("30 min porta a porta");
    expect(parts(v)).toEqual(["cerca de 10 min a pé", "cerca de 7 min esperando", "13 min no ônibus"]);
  });
  it("chegada estimada ou sem Saí agora: o total leva cerca de", () => {
    expect(sum({ arrivalEstimated: true }).headline).toBe("cerca de 30 min porta a porta");
    const noLeave = sum({ leftOriginAt: null, stopArrivedAt: null });
    expect(noLeave.headline).toBe("cerca de 23 min porta a porta");
    expect(noLeave.legs[0]).toMatchObject({ kind: "walk_to_stop", approximate: true, minutes: 6 });
  });
  it("sem o Vou neste, só o tempo no ônibus; sem descida, nada", () => {
    const v = sum({ plan: null, arrivedAt: at("08:26"), tableDiffMin: null });
    expect(v.headline).toBe("13 min no ônibus");
    expect(v.segments.map((s) => s.kind)).toEqual(["bus"]);
    expect(v.table).toBeNull();
    expect(journeySummary({ ...full, alightedAt: null })).toBeNull();
    expect(sum({ tableDiffMin: 0 }).table).toBe("na hora da tabela");
  });
  it("propriedade: as partes somam o total e nenhuma é negativa, com qualquer toque faltando", () => {
    const some = <T,>(value: T): (T | null)[] => [value, null];
    for (const walk of some(6)) for (const place of some(4)) for (const left of [...some(at("08:00")), at("08:20")]) for (const reached of [...some(at("08:07")), at("08:15")]) for (const arrived of [...some(at("08:30")), at("08:26")]) for (const estimated of [true, false]) {
      const v = sum({ plan: { walkToStopMin: walk, walkToPlaceMin: place }, leftOriginAt: left, stopArrivedAt: reached, arrivedAt: arrived, arrivalEstimated: estimated });
      expect(v.segments.reduce((n, s) => n + s.minutes, 0)).toBe(v.totalMin);
      for (const leg of v.legs) expect(leg.minutes).toBeGreaterThanOrEqual(0);
    }
  });
});
