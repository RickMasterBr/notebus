// Aceite do contrato v1-e4-06, parte 1: a projeção no traçado e o classificador a pé/veículo dão o mesmo que o código do Fable
// (13/11/2026). O exemplo do Fable tem a geometria da MOBILIS e não entra no repositório (D-091): aqui o percurso é inventado
// e os valores esperados saíram de rodar o código ORIGINAL do Fable sobre ele. Escrito pela coordenação; o worker não o altera.
import { describe, expect, it } from "vitest";
import { DETECTION_CONFIG } from "./detectionConfig.ts";
import { buildPatternTrack } from "./patternTrack.ts";
import { advance, buildRoute, pointAt, type Route, type TrackCursor } from "./trackProjection.ts";
import { feedTravelMode, initialTravelMemory } from "./travelMode.ts";

/** Percurso inventado, em metros: vai 900 m, volta pela mesma rua (12 m ao lado) e segue para longe. Uma paragem a cada 300 m. */
const XY = [[0, 0], [900, 0], [900, 12], [0, 12], [0, 700], [2600, 700]].map(([x, y]) => ({ x: x!, y: y! }));
const KINDS = { onibus: [8, 0], fila: [1.6, 0], a_pe: [1.3, 1.9], correndo: [3.4, 2.8], sacode: [7, 0.5] } as const;
type Kind = keyof typeof KINDS;
/** Pontos a cada 30 m de quem segue o percurso, com ruído de até 12 m e 40 s parado a cada 300 m de ônibus. Sorteio próprio: igual em todo sistema. */
function samplesOf(kind: Kind, ped: boolean, seed: number): { t: number; x: number; y: number; steps: number | null }[] {
  let s = seed * 7919;
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const [v, cadence] = KINDS[kind];
  const out: { t: number; x: number; y: number; steps: number | null }[] = [];
  let t = 0;
  for (let d = 30; d <= 2400; d += 30) {
    const dt = Math.round(30 / (v * (0.8 + rnd() * 0.4))) + (cadence < 1 && d % 300 === 0 ? 40 : 0);
    t += dt;
    const p = at(d);
    out.push({ t, x: p.x + (rnd() - 0.5) * 24, y: p.y + (rnd() - 0.5) * 24, steps: ped ? Math.round(dt * cadence) : null });
  }
  return out;
}
function at(d: number) {
  let left = d;
  for (let i = 1; i < XY.length; i++) {
    const a = XY[i - 1]!, b = XY[i]!, len = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= len) return { x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len };
    left -= len;
  }
  return XY.at(-1)!;
}
/** Do código original do Fable: [quem, com passos, sorteio, progresso final, soma dos progressos, estados na ordem e por quantos pontos]. */
const FABLE: [Kind, boolean, number, number, number, string][] = [
  ["onibus", true, 1, 2406.2, 97559, "unknown 7, vehicle 73"],
  ["onibus", true, 2, 2406.2, 97228, "unknown 8, vehicle 72"],
  ["onibus", false, 1, 2406.2, 97559, "unknown 8, vehicle 72"],
  ["onibus", false, 2, 2406.2, 97228, "unknown 13, vehicle 67"],
  ["fila", true, 1, 2406.2, 97559, "unknown 7, vehicle 73"],
  ["fila", true, 2, 2406.2, 97228, "unknown 8, vehicle 72"],
  ["fila", false, 1, 2406.2, 97559, "unknown 9, foot_probable 71"],
  ["fila", false, 2, 2406.2, 97228, "unknown 9, foot_probable 71"],
  ["a_pe", true, 1, 2406.2, 97559, "unknown 2, foot 78"],
  ["a_pe", true, 2, 2406.2, 97228, "unknown 2, foot 78"],
  ["a_pe", false, 1, 2406.2, 97559, "unknown 10, foot_probable 70"],
  ["a_pe", false, 2, 2406.2, 97228, "unknown 9, foot_probable 71"],
  ["correndo", true, 1, 2406.2, 97559, "unknown 4, foot 76"],
  ["correndo", true, 2, 2406.2, 97228, "unknown 4, foot 76"],
  ["correndo", false, 1, 2406.2, 97559, "unknown 27, vehicle 53"],
  ["correndo", false, 2, 2406.2, 97228, "unknown 80"],
  ["sacode", true, 1, 2406.2, 97559, "unknown 8, vehicle 72"],
  ["sacode", true, 2, 2406.2, 97228, "unknown 13, vehicle 67"],
  ["sacode", false, 1, 2406.2, 97559, "unknown 8, vehicle 72"],
  ["sacode", false, 2, 2406.2, 97228, "unknown 13, vehicle 67"],
];
const cum = XY.reduce<number[]>((c, p, i) => (i === 0 ? [0] : [...c, c[i - 1]! + Math.hypot(p.x - XY[i - 1]!.x, p.y - XY[i - 1]!.y)]), []);
const plane: Route = { xy: XY, cum, stops: [], toXY: (p) => ({ x: p.lon, y: p.lat }) };

describe("projeção e classificador: iguais ao código do Fable", () => {
  it.each(FABLE)("%s, passos %s, sorteio %s", (kind, ped, seed, last, sum, states) => {
    let cursor: TrackCursor = { progress: 0, atMs: 0, xy: XY[0]! }, mem = initialTravelMemory(), total = 0;
    const runs: [string, number][] = [];
    for (const p of samplesOf(kind, ped, seed)) {
      cursor = advance(plane, cursor, { atMs: p.t * 1000, xy: p }).cursor;
      mem = feedTravelMode(mem, { atS: p.t, progress: cursor.progress, xy: p, steps: p.steps });
      total += cursor.progress;
      const run = runs.at(-1);
      if (run?.[0] === mem.state) run[1]++; else runs.push([mem.state, 1]);
    }
    expect(cursor.progress).toBeCloseTo(last, 0);
    expect(Math.abs(total - sum)).toBeLessThan(2);
    expect(runs.map(([s, n]) => `${s} ${n}`).join(", ")).toBe(states);
  });

  it("os números são os da simulação do Fable, num objeto só e congelado", () => {
    expect(DETECTION_CONFIG.travel).toEqual({
      winMinM: 40, winMaxS: 45, openMaxS: 90, cadFoot: 1, cadStill: 0.25, footMinSteps: 25, footMinM: 10, vFootMax: 6.5, vFast: 5.5, fastMinM: 100, walkLo: 0.6, walkHi: 2.4,
      vehicleConfirmM: 200, footConfirmM: 100, footConfirmSteps: 60, footWeakM: 250,
    });
    expect(DETECTION_CONFIG.projection).toEqual({ backM: 60, tolM: 25, passGapM: 150, maxSpeedMs: 11, speedSlackM: 150, minWindowM: 450, movedFactor: 4, movedSlackM: 200 });
    for (const part of [DETECTION_CONFIG, ...Object.values(DETECTION_CONFIG)]) expect(Object.isFrozen(part)).toBe(true);
  });
});

describe("buildRoute sobre o traçado do banco (v1-e4-05)", () => {
  const track = buildPatternTrack([[39.7, -8.8], [39.7, -8.79], [39.71, -8.79]], 2000);
  const stops = [0, 1000, 2000].map((distM, i) => ({ patternStopId: `ps-${i}`, position: i + 1, distM }));
  const route = buildRoute(track, stops);

  it("usa a distância acumulada do banco e põe cada vértice em cima de si mesmo", () => {
    expect(route.cum).toEqual(track.map((p) => p.distM));
    for (const p of track) {
      const a = route.toXY(p), b = pointAt(route, p.distM);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.01);
    }
    expect(Math.hypot(route.xy[1]!.x, route.xy[1]!.y)).toBeCloseTo(855.5, 0);   // 0,01° de longitude a 39,7° de latitude
  });

  it("dá a hora de cada paragem cruzada, interpolada, com metade do intervalo como incerteza", () => {
    const start: TrackCursor = { progress: 900, atMs: 0, xy: pointAt(route, 900) };
    const r = advance(route, start, { atMs: 20_000, xy: pointAt(route, 1100) });
    expect(r.crossings.map((c) => c.stop.patternStopId)).toEqual(["ps-1"]);
    expect(Math.abs(r.crossings[0]!.atMs - 10_000)).toBeLessThan(50);
    expect(r.crossings[0]!.halfWindowMs).toBe(10_000);
    expect(advance(route, r.cursor, { atMs: 40_000, xy: pointAt(route, 900) }).cursor.progress).toBe(r.cursor.progress);   // só cresce
  });
});
