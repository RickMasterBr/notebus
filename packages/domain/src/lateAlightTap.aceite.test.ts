// Aceite do v1-e4-15b (D-579): a descida tocada depois da hora não entra em nenhuma média. Escrito pela coordenação; o
// worker não o altera. Dados inventados (D-091); valores calculados à mão.
import { describe, expect, it } from "vitest";
import { type LateAlightInput, type PassageRecord, type PassageTarget, estimateDeviation, expectedTime, isLateAlightTap } from "./index";

const MIN = 60_000;
const NOW = Date.UTC(2026, 9, 15, 7, 0);
const TAP = Date.UTC(2026, 9, 8, 7, 52);
const target: PassageTarget = { tripId: "t", patternId: "p", position: 5, stopId: "k", dayType: "weekday", validFrom: null };
const record = (deviation: number, over: Partial<PassageRecord> = {}): PassageRecord => ({
  deviation, observedAt: TAP, serviceDate: "2026-10-08", dayType: "weekday", tripId: "t", patternId: "p", position: 5, stopId: "k",
  matchStatus: "auto", mode: "live", kind: "alighted", ...over,
});
const late = (over: Partial<PassageRecord> = {}) => record(8, { mode: "later", lateTap: true, ...over });

describe("isLateAlightTap: qual descida não ensina horário", () => {
  const tapped: LateAlightInput = { kind: "alighted", mode: "later", observedAt: TAP, recordedAt: TAP };
  const cases: [string, Partial<LateAlightInput>, boolean][] = [
    ["tocada depois da hora, com a hora do toque", {}, true],
    ["tocada em até 5 minutos (ao vivo)", { mode: "live" }, false],
    ["anotada com a hora esperada ('Onde você desceu?', D-418)", { recordedAt: TAP + 6 * MIN }, false],
    ["hora corrigida à mão para trás", { recordedAt: TAP + MIN }, false],
    ["hora corrigida à mão para a frente", { recordedAt: TAP - MIN }, false],
    ["de memória", { mode: "memory" }, false],
    ["embarque", { kind: "boarded" }, false],
    ["vi passar", { kind: "passed" }, false],
  ];
  it.each(cases)("%s", (_name, over, expected) => {
    expect(isLateAlightTap({ ...tapped, ...over })).toBe(expected);
  });
});

describe("a estatística ignora a descida tocada depois da hora nos três níveis", () => {
  const levels: [string, Partial<PassageRecord>][] = [
    ["mesma viagem", {}],
    ["mesmo ponto, outra viagem", { tripId: "u" }],
    ["mesmo percurso, outro ponto", { tripId: "u", position: 3, stopId: "c" }],
  ];
  it.each(levels)("%s: sozinha, é como não haver registro", (_name, over) => {
    const base = { position: 5, minute: 524, kind: "official" as const };
    expect(estimateDeviation("official", [late(over)], target, NOW)).toEqual(estimateDeviation("official", [], target, NOW));
    expect(expectedTime(base, [late(over)], { target, now: NOW })).toEqual(expectedTime(base, []));
    // A mesma descida sem a marca empurra a hora: sem isto, o teste não provaria nada.
    expect(expectedTime(base, [late({ ...over, lateTap: false })], { target, now: NOW }).center).toBeGreaterThan(525);
  });

  it.each(levels)("%s: junto de outros registros, centro, faixa, contagem, confiança e última são os dos outros", (_name, over) => {
    const others = [record(0), record(1, { kind: "boarded" }), record(2, { tripId: "u" }), record(-1, { tripId: "u", position: 3, stopId: "c" })];
    const without = estimateDeviation("official", others, target, NOW);
    expect(without.count).toBe(2);
    for (const list of [[...others, late(over)], [late(over), ...others]]) expect(estimateDeviation("official", list, target, NOW)).toEqual(without);
  });

  it("descida anotada depois sem a marca (hora esperada ou corrigida à mão) conta como antes", () => {
    expect(estimateDeviation("official", [record(2, { mode: "later" })], target, NOW)).toEqual(estimateDeviation("official", [record(2)], target, NOW));
  });
});
