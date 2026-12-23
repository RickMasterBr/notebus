/// <reference types="node" />
// Aceite do contrato v1-e4-07, parte 2: do ponto do iPhone ao palpite, sem tocar no caderno e sem nunca lançar.
// Tudo inventado (D-091). Escrito pela coordenação; o worker não o altera.
import { buildPatternTrack } from "@notebus/domain";
import { describe, expect, it } from "vitest";
import { testDbWithSqlite } from "../db/testing/drizzleTestDb";
import { type AnyDb, writeAutoTripPosition } from "./autoTrip";
import { type NativeModules, AUTO_TRIP_TASK, createAutoTripPort, registerAutoTripTask, stepsBetween } from "./autoTripNative";
import { type GuessBatch, type WatcherDeps, candidatesOn, createAutoTripWatcher } from "./autoTripWatch";
import type { RawFix } from "./devicePosition";
import { type ScheduleSnapshot, patternStopKey } from "./schedule";

const DEG = (6_371_008.8 * Math.PI) / 180;
const DATE = "2026-03-04"; // quarta, hora de inverno: Lisboa = UTC
const at = (minute: number) => Date.parse(`${DATE}T00:00:00Z`) + minute * 60_000;
const N = 21;

/** Uma linha reta de 6 km no equador, paragem a cada 300 m; uma viagem sai da primeira às 10:00 e chega à última às 10:20. */
function snapshot(over: Partial<ScheduleSnapshot> = {}): ScheduleSnapshot {
  const positions = Array.from({ length: N }, (_, i) => i + 1);
  return {
    calendar: { overrides: [], holidays: [], includeMunicipal: true },
    schedule: {
      trips: [{ id: "t1", timetableId: "tt", dayTypes: ["weekday"], seasonId: null, deletedAt: null }],
      timetables: [{ id: "tt", validFrom: "2026-01-01", validTo: null }],
      seasons: [],
    },
    patterns: [{ id: "p1", stops: positions.map((position) => ({ position, stopId: `s${position}`, isTimepoint: true })) }],
    trips: [{
      id: "t1", patternId: "p1", firstPosition: 1, lastPosition: N,
      stopTimes: positions.map((position) => ({ position, serviceMinute: 599 + position, origin: "official" as const })),
      stopDistances: Object.fromEntries(positions.map((p) => [p, (p - 1) * 300])),
    }],
    patternLine: new Map(), patternLineId: new Map(), lineInfo: new Map(), patternStopById: new Map(), stopNames: new Map(),
    patternStopIds: new Map(positions.map((p) => [patternStopKey("p1", p), `ps${p}`])),
    patternQuadros: new Map([["p1", [{ validFrom: "2026-01-01", validTo: null }]]]),
    patternTracks: new Map([["p1", buildPatternTrack([[0, 0], [0, 6000 / DEG]])]]),
    ...over,
  };
}
const raw = (atMs: number, x: number, y = 0): RawFix => ({ latitude: y / DEG, longitude: x / DEG, accuracy: 8, timestamp: atMs });
/** Chega andando à paragem dos 300 m, espera, anda de ônibus a 8 m/s até os 3.030 m e segue a pé para longe da rua. */
function ride(): { points: RawFix[]; steps: Map<number, number> } {
  const points: RawFix[] = [], steps = new Map<number, number>();
  const add = (atMs: number, x: number, y: number, n: number) => (points.push(raw(atMs, x, y)), steps.set(atMs, n));
  add(at(597), 300, 60, 0);
  add(at(597) + 30_000, 300, 25, 45);
  for (let k = 1; k <= 91; k++) add(at(601) + k * 3750, 300 + k * 30, 0, 0);
  const off = at(601) + 91 * 3750;
  for (let k = 1; k <= 10; k++) add(off + k * 20_000, 3030, k * 30, 36);
  return { points, steps };
}
async function setup(over: Partial<WatcherDeps> = {}) {
  const { db, sqlite } = testDbWithSqlite();
  const batches: GuessBatch[] = [], logs: string[] = [], { points, steps } = ride();
  const seen = { stops: 0, loads: 0 };
  const watcher = createAutoTripWatcher({
    getDb: async () => db as AnyDb,
    loadSnapshot: async () => (seen.loads++, snapshot()),
    stepsBetween: async (_from, to) => steps.get(to) ?? null,
    sink: async (_db, batch) => void batches.push(batch),
    stop: async () => void seen.stops++,
    log: (m) => void logs.push(m),
    ...over,
  });
  const tables = () => (sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map(({ name }) => [name, sqlite.prepare(`SELECT * FROM "${name}"`).all().length] as const);
  return { db: db as AnyDb, watcher, batches, logs, points, seen, tables };
}
const said = (b: GuessBatch[]) => b.flatMap((x) => x.guesses).map((g) => `${g.transition} ${g.stop?.patternStopId}`);

describe("observar uma viagem", () => {
  it("dá os palpites de chegada, embarque e descida na paragem certa e não grava nada no banco", async () => {
    const a = await setup();
    await writeAutoTripPosition(a.db, "watching", 1);
    const before = a.tables();
    await a.watcher.feed(a.points);
    expect(a.logs).toEqual([]);
    expect(said(a.batches)).toEqual(["reach_stop ps2", "board ps2", "alight ps11"]);
    expect(a.batches.every((b) => b.watchingSinceMs === a.points[0]!.timestamp)).toBe(true);
    const board = a.batches.flatMap((b) => b.guesses).find((g) => g.transition === "board")!;
    expect(board).toMatchObject({ routeId: "p1", ambiguous: false });
    expect(Math.abs(board.atMs - at(601))).toBeLessThan(60_000);
    expect(a.tables()).toEqual(before);
    expect(a.seen.loads).toBe(1);
  });

  it("um ponto por despertar dá o mesmo que todos de uma vez, e ponto repetido ou velho não conta", async () => {
    const { steps } = ride(), asked: [number, number][] = [];
    const a = await setup({ stepsBetween: async (from, to) => (asked.push([from, to]), steps.get(to) ?? null) });
    await writeAutoTripPosition(a.db, "watching", 1);
    for (const p of a.points) await a.watcher.feed([p, p, a.points[0]!]);
    expect(said(a.batches)).toEqual(["reach_stop ps2", "board ps2", "alight ps11"]);
    // Cada passo é contado uma vez: os trechos se emendam, sem voltar atrás.
    expect(asked).toEqual(a.points.slice(1).map((p, i) => [a.points[i]!.timestamp, p.timestamp]));
  });

  it("começar a observar no meio da viagem não inventa embarque", async () => {
    for (let from = 10; from <= 60; from++) {
      const a = await setup();
      await writeAutoTripPosition(a.db, "watching", 1);
      await a.watcher.feed(a.points.slice(from));
      expect(said(a.batches).filter((g) => g.startsWith("board"))).toEqual([]);
    }
  });

  it("Desligada: não lê horário, não dá palpite e manda parar; voltar a observar começa do zero", async () => {
    const a = await setup();
    await a.watcher.feed(a.points);
    expect(a.batches).toEqual([]);
    expect(a.seen).toEqual({ stops: a.points.length, loads: 0 });

    await writeAutoTripPosition(a.db, "watching", 2);
    await a.watcher.feed(a.points.slice(0, 40));
    await writeAutoTripPosition(a.db, "off", 3);
    await a.watcher.feed([a.points[40]!]);
    await writeAutoTripPosition(a.db, "watching", 4);
    a.batches.length = 0;
    await a.watcher.feed(a.points.slice(41));
    expect(said(a.batches)).toEqual([]);
  });

  it("nenhuma falha sai daqui: banco, horário, passos, gravação e parada quebrados viram log", async () => {
    const boom = async () => { throw new Error("x"); };
    for (const over of [{ getDb: boom }, { loadSnapshot: boom }, { sink: boom }, { stop: boom }] as Partial<WatcherDeps>[]) {
      const a = await setup(over);
      if (!over.stop) await writeAutoTripPosition(a.db, "watching", 1);
      await expect(a.watcher.feed(a.points)).resolves.toBeUndefined();
      expect(a.logs.length).toBeGreaterThan(0);
    }
    const noSteps = await setup({ stepsBetween: boom });
    await writeAutoTripPosition(noSteps.db, "watching", 1);
    await noSteps.watcher.feed(noSteps.points);
    expect(noSteps.logs).toEqual([]);
    expect(said(noSteps.batches)).toContain("board ps2");
  });

  it("se a leitura do horário falhar uma vez, os passos do trecho entram no ponto seguinte", async () => {
    let fail = true;
    const asked: [number, number][] = [];
    const a = await setup({
      loadSnapshot: async () => { if (fail) { fail = false; throw new Error("x"); } return snapshot(); },
      stepsBetween: async (from, to) => (asked.push([from, to]), 0),
    });
    await writeAutoTripPosition(a.db, "watching", 1);
    await a.watcher.feed([raw(at(1), 30)]);
    await a.watcher.feed([raw(at(2), 30), raw(at(3), 30)]);
    expect(asked).toEqual([[at(2), at(3)]]);
    a.watcher.refreshSchedule();
    fail = true;
    await a.watcher.feed([raw(at(4), 30), raw(at(5), 30)]);
    expect(asked).toEqual([[at(2), at(3)], [at(3), at(5)]]);
  });
});

describe("percursos candidatos", () => {
  const stop = { patternStopId: "ps2", position: 2 };
  it("a janela da viagem é a hora da tabela com a incerteza e a folga do domínio", () => {
    const [c] = candidatesOn(snapshot(), DATE);
    expect(c?.route.stops).toHaveLength(N);
    const w = c!.tripWindowsAt(stop)!;
    expect(w).toHaveLength(2); // a de ontem e a de hoje
    expect(w[1]!.fromMs).toBeLessThan(at(601));
    expect(w[1]!.toMs).toBeGreaterThan(at(601));
    expect(w[1]!.toMs - w[1]!.fromMs).toBeLessThan(30 * 60_000);
  });

  it("dia sem viagem dá lista vazia, e a viagem depois da meia-noite vale na madrugada seguinte", () => {
    expect(candidatesOn(snapshot(), "2026-03-08")[0]!.tripWindowsAt(stop)).toEqual([]);
    const s = snapshot();
    s.trips[0]!.stopTimes = s.trips[0]!.stopTimes.map((x) => ({ ...x, serviceMinute: x.serviceMinute + 860 }));
    const night = candidatesOn(s, "2026-03-05")[0]!.tripWindowsAt(stop)!;
    expect(night.some((w) => w.fromMs < at(1461) && at(1461) < w.toMs)).toBe(true);
  });

  it("sem traçado, sem distância ou fora de vigência (antes, no fim, depois) o percurso não é candidato", () => {
    expect(candidatesOn(snapshot({ patternTracks: new Map() }), DATE)).toEqual([]);
    expect(candidatesOn(snapshot({ patternTracks: undefined }), DATE)).toEqual([]);
    const s = snapshot();
    delete s.trips[0]!.stopDistances;
    expect(candidatesOn(s, DATE)).toEqual([]);
    const until = (validTo: string) => candidatesOn(snapshot({ patternQuadros: new Map([["p1", [{ validFrom: "2026-01-01", validTo }]]]) }), DATE).length;
    expect([until("2026-03-03"), until("2026-03-04"), until("2026-03-05")]).toEqual([0, 1, 1]);
  });
});

/** Um iPhone de mentira: guarda o que foi chamado. */
function modules(over: { bg?: string; fg?: string; pedometer?: boolean; motion?: string } = {}) {
  const calls: unknown[][] = [], tasks = new Map<string, (body: unknown) => Promise<unknown>>();
  const say = (name: string, value: unknown) => async (...args: unknown[]) => (calls.push([name, ...args]), value);
  const Location = {
    Accuracy: { BestForNavigation: 6 }, ActivityType: { OtherNavigation: 4 },
    requestForegroundPermissionsAsync: say("askWhenInUse", { status: over.fg ?? "granted" }),
    requestBackgroundPermissionsAsync: say("askAlways", { status: over.bg ?? "granted" }),
    getBackgroundPermissionsAsync: say("readAlways", { status: over.bg ?? "granted" }),
    hasStartedLocationUpdatesAsync: say("running", false),
    startLocationUpdatesAsync: say("start", undefined),
    stopLocationUpdatesAsync: say("stop", undefined),
  };
  const Pedometer = {
    isAvailableAsync: async () => over.pedometer ?? true,
    requestPermissionsAsync: say("askMotion", { status: over.motion ?? "granted" }),
    getStepCountAsync: async (a: Date, b: Date) => ({ steps: (b.getTime() - a.getTime()) / 1000 }),
  };
  const m = { location: () => Location, sensors: () => ({ Pedometer }), tasks: () => ({ defineTask: (n: string, f: (b: unknown) => Promise<unknown>) => void tasks.set(n, f) }) } as unknown as NativeModules;
  return { m, calls, tasks, names: () => calls.map((c) => c[0]) };
}

describe("ligação com o iPhone", () => {
  it("pede Ao usar o app e depois Sempre; recusado o primeiro, não pede o segundo", async () => {
    const ok = modules();
    expect(await createAutoTripPort(ok.m).askLocation()).toBe(true);
    expect(ok.names()).toEqual(["askWhenInUse", "askAlways"]);
    const no = modules({ fg: "denied" });
    expect(await createAutoTripPort(no.m).askLocation()).toBe(false);
    expect(no.names()).toEqual(["askWhenInUse"]);
    expect(await createAutoTripPort(modules({ bg: "denied" }).m).askLocation()).toBe(false);
  });

  it("aparelho sem contador de passos segue sem perguntar; com contador, vale a resposta", async () => {
    const none = modules({ pedometer: false });
    expect(await createAutoTripPort(none.m).askMotion()).toBe(true);
    expect(none.names()).toEqual([]);
    expect(await createAutoTripPort(modules({ motion: "denied" }).m).askMotion()).toBe(false);
  });

  it("liga a localização contínua com um ponto a cada 30 m, como no SPK-10", async () => {
    const x = modules();
    await createAutoTripPort(x.m).start();
    expect(x.calls).toEqual([["start", AUTO_TRIP_TASK, { accuracy: 6, distanceInterval: 30, activityType: 4, pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true }]]);
  });

  it("definir a tarefa não pergunta nem liga nada; módulo que falta não derruba o app", async () => {
    const x = modules();
    registerAutoTripTask(async () => null, x.m);
    expect([...x.tasks.keys()]).toEqual([AUTO_TRIP_TASK]);
    expect(x.calls).toEqual([]);
    await expect(x.tasks.get(AUTO_TRIP_TASK)!({ error: { message: "x" } })).resolves.toBeUndefined();
    await expect(x.tasks.get(AUTO_TRIP_TASK)!({ data: null })).resolves.toBeUndefined();
    const missing = () => { throw new Error("sem módulo"); };
    expect(() => registerAutoTripTask(async () => null, { ...x.m, tasks: missing } as NativeModules)).not.toThrow();
    expect(await stepsBetween(0, 5000, x.m)).toBe(5);
    expect(await stepsBetween(0, 5000, { ...x.m, sensors: missing } as NativeModules)).toBeNull();
  });

  it("a tarefa, com a posição em Desligada no banco, para a si mesma", async () => {
    const x = modules(), { db } = testDbWithSqlite();
    registerAutoTripTask(async () => db as AnyDb, x.m);
    await x.tasks.get(AUTO_TRIP_TASK)!({ data: { locations: [{ coords: { latitude: 1, longitude: 1, accuracy: 5 }, timestamp: at(600) }] } });
    expect(x.names()).toEqual(["stop"]);
  });
});
