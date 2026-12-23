// Aceite do contrato v1-e4-05 (D-493), parte do domínio: o formato do arquivo aceita `patternShapes` e `buildPatternTrack`
// dá a distância acumulada na escala das paragens. Dados inventados (D-091). Escrito pela coordenação; o worker não o altera.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildPatternTrack, distanceM, officialId, parseSeedFile } from "./index.ts";

const withId = <T extends { key: string }>(x: T) => ({ id: officialId(x.key), ...x });
const P = "mobilis/2026-09-01/pattern/L1";
const POINTS = [[39, -8], [39.001, -8], [39.001, -8.002]];

function seed(patternShapes?: unknown, formatVersion = 2): Record<string, unknown> {
  const line = withId({ key: "mobilis/line/1", code: "1", name: "Linha Exemplo", color: "#7A3FF2" });
  const stops = [1, 2].map((n) => withId({ key: `mobilis/stop/900${n}`, name: `Ponto ${n}`, aliases: [], externalId: null }));
  const pattern = withId({ key: P, code: "L1", lineId: line.id, label: "sentido Largo", isCircular: false });
  return {
    format: "notebus.mobilis-seed", formatVersion,
    network: { name: "Rede Exemplo", timezone: "Europe/Lisbon" }, dataset: { name: "exemplo", version: "2026-09-01" },
    stops, lines: [line], patterns: [pattern],
    patternStops: stops.map((s, i) => withId({ key: `${P}/pos/${i + 1}`, patternId: pattern.id, position: i + 1, stopId: s.id, isTimepoint: false, timepointLabel: null })),
    timetables: [], trips: [], stopTimes: [],
    ...(patternShapes === undefined ? {} : { patternShapes }),
  };
}
const shape = (over: Record<string, unknown> = {}) => ({ ...withId({ key: `${P}/shape` }), patternId: officialId(P), points: POINTS, ...over });
const refused = (s: unknown) => expect(() => parseSeedFile(s)).toThrow(/arquivo de importação inválido/);

describe("patternShapes no arquivo de importação", () => {
  it("aceita o traçado no formato 2 e o devolve igual", () => {
    expect((parseSeedFile(seed([shape()])) as { patternShapes?: unknown }).patternShapes).toEqual([shape()]);
  });

  it("arquivo sem traçado, de formato 1 ou 2, continua válido", () => {
    expect(parseSeedFile(seed())).not.toHaveProperty("patternShapes");
    expect(parseSeedFile(seed(undefined, 1)).formatVersion).toBe(1);
    expect(() => parseSeedFile(seed([]))).not.toThrow();
  });

  it("recusa no formato 1, lista que não é lista, menos de dois pontos, par malformado e coordenada fora de faixa", () => {
    refused(seed([shape()], 1));
    refused(seed({}));
    for (const points of [undefined, [], [[39, -8]], [[39, -8], [39]], [[39, -8], [39, -8, 1]], [[39, -8], ["39", -8]], [[39, -8], [91, -8]], [[39, -8], [39, -181]], [[39, -8], [NaN, -8]]]) {
      refused(seed([shape({ points })]));
    }
  });

  it("recusa percurso que não existe, dois traçados do mesmo percurso, chave de outro nome e ID que não é o da chave", () => {
    refused(seed([shape({ patternId: officialId("outro") })]));
    refused(seed([shape(), shape()]));
    refused(seed([shape(withId({ key: `${P}/tracado` }))]));
    refused(seed([shape({ id: officialId("outro") })]));
  });
});

describe("buildPatternTrack", () => {
  const pts = POINTS as [number, number][];
  const leg = (a: number, b: number) => distanceM({ lat: pts[a]![0], lon: pts[a]![1] }, { lat: pts[b]![0], lon: pts[b]![1] });

  it("sem comprimento: coordenadas intactas e a soma crua das distâncias", () => {
    const t = buildPatternTrack(pts);
    expect(t.map((p) => [p.lat, p.lon])).toEqual(pts);
    expect(t[0]!.distM).toBe(0);
    expect(t[1]!.distM).toBeCloseTo(leg(0, 1), 6);
    expect(t[2]!.distM).toBeCloseTo(leg(0, 1) + leg(1, 2), 6);
  });

  it("com comprimento: começa em 0, termina exatamente nele e estica por igual", () => {
    const t = buildPatternTrack(pts, 300);
    expect(t[0]!.distM).toBe(0);
    expect(t[2]!.distM).toBe(300);
    expect(t[1]!.distM).toBeCloseTo((300 * leg(0, 1)) / (leg(0, 1) + leg(1, 2)), 6);
  });

  it("comprimento 0, ou pontos todos iguais: não divide por zero", () => {
    expect(buildPatternTrack(pts, 0)).toEqual(buildPatternTrack(pts));
    expect(buildPatternTrack([[39, -8], [39, -8]], 300).map((p) => p.distM)).toEqual([0, 0]);
  });

  it("propriedade: a distância nunca diminui, é finita e fica entre 0 e o comprimento", () => {
    const point = fc.tuple(fc.double({ min: 39.6, max: 39.9, noNaN: true }), fc.double({ min: -9, max: -8.6, noNaN: true }));
    fc.assert(
      fc.property(fc.array(point, { minLength: 2, maxLength: 60 }), fc.integer({ min: 1, max: 40_000 }), (points, length) => {
        const d = buildPatternTrack(points, length).map((p) => p.distM);
        return d.length === points.length && d[0] === 0 && d.every((v, i) => Number.isFinite(v) && v <= length + 1e-6 && (i === 0 || v >= d[i - 1]! - 1e-6));
      }),
      { numRuns: 500 },
    );
  });
});
