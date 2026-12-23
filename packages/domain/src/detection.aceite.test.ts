// Aceite do contrato v1-e4-06, parte 2: do ponto de GPS aos eventos da Jornada, os portões e as três posições (D-561).
// Tudo inventado (D-091). Escrito pela coordenação; o worker não o altera.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DETECTION_OFF, EMPTY_OBSERVATION, observe, shadowFor, stepJourney, type Candidate, type DetectionSetting, type Guess, type Observation } from "./detection.ts";
import { DETECTION_CONFIG } from "./detectionConfig.ts";
import { newJourney, reduce, type AutoTransition, type Journey, type JourneyEvent, type StopRef } from "./journey.ts";
import { boardGates, feedTracker, passagesToCommit, startTracker, tripWindow, type TrackPointFix, type Tracker, type TripWindowsAt } from "./journeyGates.ts";
import { buildPatternTrack } from "./patternTrack.ts";
import * as domain from "./index.ts";
import { buildRoute, type Route } from "./trackProjection.ts";

const S = 1000, M = 60_000;
/** Metros para graus no equador, onde os dois eixos valem o mesmo. */
const DEG = (6_371_008.8 * Math.PI) / 180;
const geo = (x: number, y: number) => ({ lat: y / DEG, lon: x / DEG });
const routeOf = (id: string, xy: [number, number][], stopEvery = 300): Route => {
  const track = buildPatternTrack(xy.map(([x, y]) => [y / DEG, x / DEG] as const));
  const n = Math.floor(track.at(-1)!.distM / stopEvery) + 1;
  return buildRoute(track, Array.from({ length: n }, (_, i) => ({ patternStopId: `${id}-${i}`, position: i + 1, distM: i * stopEvery })));
};
const ref = (route: Route, i: number): StopRef => ({ patternStopId: route.stops[i]!.patternStopId, position: route.stops[i]!.position });
/** Reta de 6 km; e uma linha que divide com ela os primeiros 1.500 m e vira. */
const A = routeOf("a", [[0, 0], [6000, 0]]);
const B = routeOf("b", [[0, 0], [1500, 0], [1500, 3000]]);
const any: TripWindowsAt = () => null;
const watching: DetectionSetting = { position: "watching", live: {} };
const ALL: AutoTransition[] = ["leave", "reach_stop", "board", "approach", "alight", "arrive"];

const fix = (atMs: number, x: number, y: number, steps: number | null, accuracyM: number | null = 8): TrackPointFix => ({ ...geo(x, y), atMs, accuracyM, steps });
/** Anda de `from` a `to` na reta, um ponto a cada 30 m. */
function leg(from: number, to: number, speed: number, cadence: number | null, startMs: number, y = 0): TrackPointFix[] {
  const out: TrackPointFix[] = [], dt = 30 / speed;
  for (let k = 1; k * 30 <= to - from; k++) out.push(fix(startMs + Math.round(k * dt * S), from + k * 30, y, cadence === null ? null : Math.round(dt * cadence)));
  return out;
}
/** Chega à paragem dos 300 m, espera 4 min sem gerar ponto, anda de ônibus até 30 m depois da dos 3.000 m e sai a pé para longe da rua. */
const STEPS_AT = 4 * M + (2730 / 8) * S;
function trip(ped = true): TrackPointFix[] {
  const bus = leg(300, 3030, 8, ped ? 0 : null, 4 * M);
  const walk = Array.from({ length: 10 }, (_, k) => fix(STEPS_AT + 5 * S + (k + 1) * 20 * S, 3030, (k + 1) * 30, ped ? 36 : null));
  return [fix(0, 300, 5, null), ...bus, ...walk];
}
function feedAll(route: Route, points: TrackPointFix[], windows: TripWindowsAt = any): { tracker: Tracker; events: JourneyEvent[]; trackers: Tracker[] } {
  let tracker = startTracker(route, route.stops[1]!, points[0]!);
  const events: JourneyEvent[] = [], trackers: Tracker[] = [];
  for (const p of points.slice(1)) {
    const s = feedTracker(route, tracker, p, windows);
    tracker = s.tracker;
    events.push(...s.events);
    trackers.push(tracker);
  }
  return { tracker, events, trackers };
}
const of = <T extends JourneyEvent["type"]>(events: JourneyEvent[], type: T) => events.filter((e): e is Extract<JourneyEvent, { type: T }> => e.type === type);
function observeAll(points: TrackPointFix[], candidates: Candidate[], setting: DetectionSetting = watching): { o: Observation; guesses: Guess[] } {
  let o: Observation = EMPTY_OBSERVATION;
  const guesses: Guess[] = [];
  for (const p of points) {
    const s = observe(o, candidates, p, setting);
    o = s.observation;
    guesses.push(...s.guesses);
  }
  return { o, guesses };
}
const cand = (routeId: string, route: Route, over: Partial<Candidate> = {}): Candidate => ({ routeId, route, tripWindowsAt: any, ...over });

describe("rastreador: do ponto ao evento", () => {
  it("viagem inteira: embarque na paragem certa, na hora em que o ônibus saiu e não na do último ponto antes da espera", () => {
    const { events, tracker } = feedAll(A, trip());
    const [board] = of(events, "vehicle_confirmed");
    expect(of(events, "vehicle_confirmed")).toHaveLength(1);
    expect(board!.boardStop).toEqual(ref(A, 1));
    expect(Math.abs(board!.onsetAtMs - 4 * M)).toBeLessThan(5 * S);
    expect(board!.gates).toEqual({ wasAtStop: true, onPattern: true, timeFitsTrip: null, paceOk: null });
    const [foot] = of(events, "foot_confirmed");
    expect(foot).toMatchObject({ nearestStop: ref(A, 10), certain: true });
    expect(Math.abs(foot!.onsetAtMs - STEPS_AT)).toBeLessThan(10 * S);
    expect(tracker.phase).toBe("ended");
  });

  it("as passagens: só depois do embarque, com a hora certa e a paragem de embarque de fora; cada uma nova repete route_consolidated", () => {
    const { events, tracker } = feedAll(A, trip());
    const passages = passagesToCommit(tracker);
    expect(passages.map((p) => p.stop.position)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11]);
    for (const p of passages) expect(Math.abs(p.atMs - (4 * M + ((p.stop.distM - 300) / 8) * S))).toBeLessThan(3 * S);
    expect(of(events, "route_consolidated")).toHaveLength(8);   // as duas primeiras juntas, depois uma a uma
    expect(of(events, "route_consolidated")[0]!.atMs).toBeGreaterThan(of(events, "vehicle_confirmed")[0]!.atMs);
  });

  it("a hora de saída continua certa quando o primeiro trecho depois da espera já passa de 40 m", () => {
    const { events } = feedAll(A, [fix(0, 300, 5, null), fix(4 * M + 6 * S, 348, 0, 0), ...leg(348, 1548, 8, 0, 4 * M + 6 * S)]);
    expect(Math.abs(of(events, "vehicle_confirmed")[0]!.onsetAtMs - 4 * M)).toBeLessThan(5 * S);
  });

  it("andou até a paragem seguinte e embarcou lá: o embarque é nela, e ela não conta como passagem", () => {
    const at = (270 / 1.3) * S, walked = leg(300, 570, 1.3, 1.8, 0), bus = leg(570, 1530, 8, 0, at + 2 * M);
    const { events, tracker } = feedAll(A, [fix(0, 300, 5, null), ...walked, ...bus]);
    expect(of(events, "vehicle_confirmed")[0]!.boardStop).toEqual(ref(A, 2));
    expect(passagesToCommit(tracker).map((p) => p.stop.position)).toEqual([4, 5, 6]);
    const dense = routeOf("d", [[0, 0], [6000, 0]], 150);
    let t = startTracker(dense, dense.stops[2]!, fix(0, 300, 5, null));
    for (const p of [...walked, ...bus]) t = feedTracker(dense, t, p, any).tracker;
    expect(passagesToCommit(t).map((p) => p.stop.position)).toEqual([6, 7, 8, 9, 10, 11]);   // a 6 fica a 150 m, antes de o veículo se confirmar
  });

  it("a paragem da descida é a de onde os passos começaram, e não a de onde a pessoa já está", () => {
    const bus = [fix(0, 300, 5, null), ...leg(300, 3120, 8, 0, 4 * M)];
    const { events } = feedAll(A, [...bus, ...leg(3120, 3420, 1.4, 1.8, 4 * M + (2820 / 8) * S + 5 * S)]);
    expect(of(events, "foot_confirmed")[0]!.nearestStop).toEqual(ref(A, 10));
  });

  it("sem passos, 'a pé' é só provável e a viagem segue", () => {
    const { events, tracker } = feedAll(A, trip(false));
    expect(of(events, "vehicle_confirmed")).toHaveLength(1);
    expect(of(events, "foot_confirmed").every((e) => !e.certain)).toBe(true);
    expect(tracker.phase).toBe("riding");
  });

  it("ponto sem precisão, impreciso ou fora de ordem não conta, e os passos dele passam para o seguinte", () => {
    const start = startTracker(A, A.stops[1]!, fix(0, 300, 0, null));
    for (const bad of [fix(10 * S, 2000, 0, 12, 51), fix(10 * S, 2000, 0, 12, null), fix(0, 2000, 0, 12)]) {
      const s = feedTracker(A, start, bad, any);
      expect(s.events).toEqual([]);
      expect(s.tracker).toEqual({ ...start, pendingSteps: 12 });
    }
    expect(feedTracker(A, start, fix(10 * S, 330, 0, 5, 50), any).tracker.cursor.progress).toBeCloseTo(330, 3);
  });

  it("rua paralela a 100 m: nenhuma paragem cruzada, nenhum veículo no percurso", () => {
    const { events, tracker } = feedAll(A, [fix(0, 300, 5, null), ...leg(300, 3000, 8, 0, M, 100)]);
    expect(of(events, "vehicle_confirmed")).toEqual([]);
    expect(tracker.buffer).toEqual([]);
  });

  it("saiu do percurso antes de consolidar: left_route, buffer vazio e fim; depois de consolidar, a viagem segue", () => {
    const off = (x: number, at: number) => [1, 2, 3].map((k) => fix(at + k * 5 * S, x + 30, k * 100, 0));
    const early = feedAll(A, [fix(0, 300, 5, null), ...leg(300, 630, 8, 0, M), ...off(630, M + 42 * S)]);
    expect(of(early.events, "left_route")).toHaveLength(1);
    expect(early.tracker).toMatchObject({ phase: "ended", buffer: [] });
    const late = feedAll(A, [fix(0, 300, 5, null), ...leg(300, 1500, 8, 0, M), ...off(1500, M + 150 * S)]);
    expect(of(late.events, "left_route")).toHaveLength(1);
    expect(late.tracker.phase).toBe("riding");
  });

  it("buraco de mais de 3 min entre dois pontos: as paragens dele ficam sem hora", () => {
    const at = M + (1230 / 8) * S;
    const points = (gapMs: number) => [fix(0, 300, 5, null), ...leg(300, 1530, 8, 0, M), fix(at + gapMs, 2130, 0, 0), ...leg(2130, 2730, 8, 0, at + gapMs)];
    const positions = (gapMs: number) => passagesToCommit(feedAll(A, points(gapMs)).tracker).map((p) => p.stop.position);
    expect(positions(3 * M)).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
    expect(positions(3 * M + S)).toEqual([3, 4, 5, 6, 9, 10]);
  });

  it("não consolida enquanto a média passa de 14 m/s (não é ônibus urbano)", () => {
    const points = (speed: number) => [fix(0, 300, 5, null), ...leg(300, 5000, speed, 0, M)];
    expect(of(feedAll(A, points(13)).events, "route_consolidated").length).toBeGreaterThan(0);
    const fast = of(feedAll(A, points(20)).events, "route_consolidated");
    expect(fast.every((e) => e.atMs < M + (700 / 20) * S)).toBe(true);
  });
});

describe("portões do embarque", () => {
  const base = { lastNearStopAtMs: 9 * M, onsetAtMs: 10 * M, lateralM: [12, 80, 20], tripWindows: [{ fromMs: 8 * M, toMs: 25 * M }], vehicleM: 900, vehicleS: 150 };
  it("cada um fecha sozinho, e o que não dá para avaliar é nulo, não aberto", () => {
    expect(boardGates(base)).toEqual({ wasAtStop: true, onPattern: true, timeFitsTrip: true, paceOk: true });
    expect(boardGates({ ...base, lastNearStopAtMs: null }).wasAtStop).toBe(false);
    expect(boardGates({ ...base, lastNearStopAtMs: 0 }).wasAtStop).toBe(true);
    expect(boardGates({ ...base, lastNearStopAtMs: -1 }).wasAtStop).toBe(false);
    expect(boardGates({ ...base, lastNearStopAtMs: 11 * M }).wasAtStop).toBe(false);
    expect(boardGates({ ...base, lateralM: [90, 80, 20] }).onPattern).toBe(false);
    expect(boardGates({ ...base, lateralM: [20] }).onPattern).toBe(false);
    expect(boardGates({ ...base, onsetAtMs: 26 * M }).timeFitsTrip).toBe(false);
    expect(boardGates({ ...base, tripWindows: [] }).timeFitsTrip).toBe(false);
    expect(boardGates({ ...base, tripWindows: null }).timeFitsTrip).toBeNull();
    expect(boardGates({ ...base, vehicleS: 50 }).paceOk).toBe(false);
    expect(boardGates({ ...base, vehicleM: 300, vehicleS: 15 }).paceOk).toBeNull();
  });
  it("a janela da viagem abre 2 min antes e fecha 15 min depois", () => {
    expect(tripWindow(10 * M, 12 * M)).toEqual({ fromMs: 8 * M, toMs: 27 * M });
  });
});

describe("a porta da Jornada (D-561)", () => {
  const stopDist = Object.fromEntries(A.stops.map((s) => [s.patternStopId, s.distM]));
  const gates = { wasAtStop: true, onPattern: true, timeFitsTrip: true, paceOk: true };
  const stop = ref(A, 1), alight = ref(A, 10);
  const sensor: JourneyEvent[] = [
    { type: "leave", atMs: 1, source: "geofence" }, { type: "stop_reached", atMs: 1, stop, source: "fix" }, { type: "stop_left_on_foot", atMs: 1 },
    { type: "vehicle_confirmed", atMs: 1, onsetAtMs: 0, boardStop: stop, gates }, { type: "vehicle_confirmed", atMs: 1, onsetAtMs: 0, boardStop: stop, gates: { ...gates, onPattern: false } },
    { type: "route_consolidated", atMs: 1 }, { type: "left_route", atMs: 1 }, { type: "progress", atMs: 1, progressM: 2900, etaAlightS: 10 },
    { type: "foot_confirmed", atMs: 1, onsetAtMs: 0, nearestStop: alight, certain: true }, { type: "foot_confirmed", atMs: 1, onsetAtMs: 0, nearestStop: stop, certain: false },
    { type: "place_reached", atMs: 1, source: "fix" },
  ];
  const states: Journey[] = (["planned", "walking_to_stop", "at_stop", "riding", "alighting", "walking_to_place"] as const)
    .flatMap((state) => [false, true].map((boardProvisional) => ({ ...newJourney("j", 0, stop, alight), state, boardProvisional })));

  it("configuração que falta é DESLIGADA: as seis chaves de sombra saem sempre, e só `true` com a posição 'ligado' tira da sombra", () => {
    const allDark = Object.fromEntries(ALL.map((t) => [t, true]));
    expect(DETECTION_OFF).toEqual({ position: "off", live: {} });
    const live = Object.fromEntries(ALL.map((t) => [t, true]));
    for (const s of [DETECTION_OFF, watching, { position: "on", live: {} }, { position: "off", live }, { position: "watching", live }, { position: "on", live: { board: undefined, alight: false } }] as DetectionSetting[])
      expect(shadowFor(s)).toEqual(allDark);
    expect(shadowFor({ position: "on", live: { alight: true } })).toEqual({ ...allDark, alight: false });
  });

  it("evento de sensor sem a transição liberada não muda nada e não devolve efeito, em nenhum estado", () => {
    for (const s of [DETECTION_OFF, watching, { position: "on", live: {} }] as DetectionSetting[]) for (const j of states) for (const e of sensor) {
      const r = stepJourney(j, e, s, stopDist);
      expect(r.journey).toBe(j);
      expect(r.effects).toEqual([]);
    }
  });

  it("com a transição liberada, o evento chega à Jornada; as outras continuam fechadas", () => {
    const on: DetectionSetting = { position: "on", live: { board: true } };
    const j = newJourney("j", 0, stop, alight);
    const boarded = stepJourney(j, sensor[3]!, on, stopDist);
    expect(boarded.journey.state).toBe("riding");
    expect(stepJourney(boarded.journey, sensor[5]!, on, stopDist).effects).toEqual([{ type: "commit_buffer" }]);
    expect(stepJourney(boarded.journey, sensor[8]!, on, stopDist).effects).toEqual([]);
  });

  it("o toque vale sempre; mas sem embarque automático ele não grava o buffer, e desligado não arma região nem liga amostragem", () => {
    const tap: JourneyEvent = { type: "board_tap", atMs: 5, stop };
    const off = stepJourney(newJourney("j", 0, stop, alight), tap, DETECTION_OFF, stopDist);
    expect(off.journey).toEqual(reduce(newJourney("j", 0, stop, alight), tap, { shadow: {}, stopDist }).journey);
    expect(off.effects.map((f) => f.type)).toEqual(["close_stop_visit", "open_ride", "disarm_region", "signal"]);
    expect(stepJourney(newJourney("j", 0, stop, alight), tap, watching, stopDist).effects.map((f) => f.type)).toContain("arm_region");
    for (const s of [DETECTION_OFF, watching, { position: "on", live: { alight: true } }] as DetectionSetting[]) {
      const r = stepJourney(off.journey, { type: "alight_tap", atMs: 9, stop: alight }, s, stopDist);
      expect(r.journey.state).toBe("walking_to_place");
      expect(r.effects.some((f) => f.type === "commit_buffer")).toBe(false);
    }
  });
});

describe("observar: os palpites", () => {
  const board = (g: Guess[]) => g.filter((x) => x.transition === "board");

  it("desligado não faz nada e esquece; observando dá chegada, embarque, aproximação e descida, cada um uma vez e com a hora do fato", () => {
    const c = [cand("A", A, { alightStop: ref(A, 10) })];
    expect(observeAll(trip(), c, DETECTION_OFF)).toEqual({ o: EMPTY_OBSERVATION, guesses: [] });
    const half = observeAll(trip().slice(0, 12), c).o;
    expect(half.watches.length).toBeGreaterThan(0);
    expect(observe(half, c, trip()[12]!, DETECTION_OFF).observation).toEqual(EMPTY_OBSERVATION);
    const { guesses, o } = observeAll(trip(), c);
    expect(guesses.map((g) => [g.transition, g.stop!.position])).toEqual([["reach_stop", 2], ["board", 2], ["approach", 11], ["alight", 11]]);
    const [, b, , a] = guesses;
    expect(Math.abs(b!.atMs - 4 * M)).toBeLessThan(5 * S);
    expect(b!.detectedAtMs).toBeGreaterThan(b!.atMs);
    expect(Math.abs(a!.atMs - STEPS_AT)).toBeLessThan(10 * S);
    expect(a!.vehicle!.boardStop).toEqual(ref(A, 1));
    expect(o.watches.filter((w) => w.tracker.phase === "riding")).toEqual([]);
  });

  it("um embarque só: as paragens por onde o ônibus passa não viram embarque novo", () => {
    const r = board(observeAll(trip(), [cand("A", A)]).guesses);
    expect(r).toHaveLength(1);
    expect(r[0]!.ambiguous).toBe(false);
    const slow = observeAll([fix(0, 200, 5, null), ...leg(200, 3000, 4, 0, 4 * M)], [cand("d", routeOf("d", [[0, 0], [6000, 0]], 200))]).guesses;
    expect(slow.map((g) => [g.transition, g.stop!.position])).toEqual([["reach_stop", 2], ["board", 2]]);
  });

  it("acordou com o ônibus já andando: sem palpite, porque a paragem de embarque é desconhecida", () => {
    expect(observeAll(leg(420, 3000, 8, 0, 0), [cand("A", A)]).guesses).toEqual([]);
  });

  it("duas linhas na mesma rua: os dois palpites saem marcados como ambíguos; quando uma se separa, a descida já não é ambígua", () => {
    const { guesses } = observeAll(trip(), [cand("A", A), cand("B", B)]);
    expect(board(guesses).map((g) => [g.routeId, g.ambiguous])).toEqual([["A", true], ["B", true]]);
    expect(guesses.filter((g) => g.transition === "alight").map((g) => [g.routeId, g.stop!.position])).toContainEqual(["A", 11]);
  });

  it("hora incompatível fecha o portão: nenhum palpite de embarque nem de descida, nem nas paragens seguintes", () => {
    const { guesses } = observeAll(trip(), [cand("A", A, { tripWindowsAt: () => [{ fromMs: 60 * M, toMs: 70 * M }] })]);
    expect(guesses.filter((g) => g.transition !== "reach_stop")).toEqual([]);
  });

  it("a observação é JSON puro: guardar e reler no meio da viagem dá os mesmos palpites, e a entrada não é alterada", () => {
    const c = [cand("A", A, { alightStop: ref(A, 10) })];
    let o: Observation = EMPTY_OBSERVATION;
    const guesses: Guess[] = [];
    for (const p of trip()) {
      const frozen = JSON.stringify(o), s = observe(o, c, p, watching);
      expect(JSON.stringify(o)).toBe(frozen);
      o = JSON.parse(JSON.stringify(s.observation)) as Observation;
      guesses.push(...s.guesses);
    }
    expect(guesses).toEqual(observeAll(trip(), c).guesses);
  });

  it("nenhum prazo grava: sem ponto por muito tempo, ou longe do ponto, a hipótese acaba sem evento e sem passagem", () => {
    const riding = feedAll(A, [fix(0, 300, 5, null), ...leg(300, 1500, 8, 0, M)]).tracker;
    expect(riding.phase).toBe("riding");
    const silent = feedTracker(A, riding, fix(riding.cursor.atMs + 31 * M, 1530, 0, 0), any);
    expect(silent).toMatchObject({ events: [], tracker: { phase: "ended", buffer: [] } });
    let t = startTracker(A, A.stops[1]!, fix(0, 300, 0, null));
    for (let k = 1; k <= 12; k++) {
      const s = feedTracker(A, t, fix(k * M, 300, 100 + k * 10, 0), any);
      expect(s.events).toEqual([]);
      t = s.tracker;
    }
    expect(t.phase).toBe("ended");
    const sparse = routeOf("s", [[0, 0], [9000, 0]], 3000);
    let w = startTracker(sparse, sparse.stops[0]!, fix(0, 0, 0, null));
    for (const p of leg(0, 1200, 1.3, 1.8, 0)) w = feedTracker(sparse, w, p, any).tracker;
    expect(w.phase).toBe("ended");
  });
});

it("o pacote exporta o que os contratos v1-e4-07 e v1-e4-08 consomem", () => {
  expect(domain).toMatchObject({ DETECTION_CONFIG, DETECTION_OFF, EMPTY_OBSERVATION, buildRoute, observe, passagesToCommit, shadowFor, stepJourney, tripWindow });
});

describe("propriedades (R-02): a pé nunca gera embarque", () => {
  // A linha vai, volta pela mesma rua e vai de novo: é onde a projeção salta de uma passagem para a outra.
  const walk = fc.record({
    length: fc.integer({ min: 300, max: 1200 }), width: fc.integer({ min: 8, max: 45 }),
    legs: fc.array(fc.record({ v: fc.double({ min: 0.6, max: 3.6, noNaN: true }), nx: fc.integer({ min: -15, max: 15 }), ny: fc.integer({ min: -15, max: 15 }), turn: fc.integer({ min: 0, max: 25 }), extra: fc.integer({ min: 0, max: 30 }) }), { minLength: 20, maxLength: 70 }),
  });
  const run = (w: { length: number; width: number; legs: { v: number; nx: number; ny: number; turn: number; extra: number }[] }, ped: boolean) => {
    const { length: L, width: W } = w;
    const route = routeOf("w", [[0, 0], [L, 0], [L, W], [0, W], [0, 2 * W], [3000, 2 * W]]);
    let x = 0, dir = 1, at = 0;
    const points = [fix(0, 0, 0, null)];
    for (const l of w.legs) {
      const dt = 30 / l.v;
      at += Math.round(dt * S);
      if (l.turn === 0) dir = -dir;
      x += dir * 30;
      points.push(fix(at, x + l.nx, l.ny, ped ? Math.ceil(dt) + l.extra : null, 15));
    }
    return observeAll(points, [cand("w", route)]).guesses.map((g) => g.transition);
  };
  it("com passos (1 por segundo ou mais), andando ou correndo", () => {
    fc.assert(fc.property(walk, (w) => { const g = run(w, true); return !g.includes("board") && !g.includes("alight"); }), { numRuns: 400 });
  });
  it("sem passos, andando ou correndo a até 3,6 m/s, com o GPS errando até 15 m", () => {
    fc.assert(fc.property(walk, (w) => { const g = run(w, false); return !g.includes("board") && !g.includes("alight"); }), { numRuns: 400 });
  });
  it("observando, nenhuma sequência de pontos faz a Jornada de verdade mudar ou gravar", () => {
    const point = fc.record({ dt: fc.integer({ min: 1, max: 120 }), dx: fc.integer({ min: -40, max: 400 }), y: fc.integer({ min: -120, max: 120 }), steps: fc.option(fc.integer({ min: 0, max: 200 })) });
    fc.assert(fc.property(fc.array(point, { minLength: 5, maxLength: 60 }), fc.boolean(), (points, tapped) => {
      const stopDist = Object.fromEntries(A.stops.map((s) => [s.patternStopId, s.distM]));
      const j: Journey = { ...newJourney("j", 0, ref(A, 0), ref(A, 5)), state: tapped ? "riding" : "planned" };
      let o: Observation = EMPTY_OBSERVATION, at = 0, x = 0;
      for (const p of points) {
        at += p.dt * S; x += p.dx;
        const s = observe(o, [cand("A", A)], fix(at, x, p.y, p.steps), watching);
        o = s.observation;
        for (const e of s.events) {
          const r = stepJourney(j, e.event, watching, stopDist);
          if (r.journey !== j || r.effects.length > 0) return false;
        }
      }
      return true;
    }), { numRuns: 300 });
  });
});
