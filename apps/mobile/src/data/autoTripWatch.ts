/**
 * O que a tarefa de fundo faz com cada ponto (D-561, ADR-0006): junta os passos, pergunta ao domínio (`observe`) e entrega os
 * palpites. Sem módulo nativo. Regras: nunca lança, não grava nada no caderno e, fora de "Observando", esquece tudo e para.
 */
import {
  BASE_UNCERTAINTY,
  type Candidate,
  EMPTY_OBSERVATION,
  type Guess,
  type Observation,
  type RouteStop,
  type TripWindow,
  addDays,
  baseTimeAt,
  buildRoute,
  dayTypeOf,
  lisbonInstants,
  lisbonWallClock,
  observe,
  tripWindow,
  tripsRunningOn,
} from "@notebus/domain";
import { type AnyDb, detectionSettingOf, readAutoTripPosition } from "./autoTrip";
import { type RawFix, normalizeFix } from "./devicePosition";
import { type ScheduleSnapshot, patternStopKey } from "./schedule";

/** Os palpites de um ponto. `watchingSinceMs` = primeiro ponto desde que a observação (re)começou: a memória não sobrevive ao app. */
export interface GuessBatch {
  guesses: readonly Guess[];
  watchingSinceMs: number;
}
export type GuessSink = (db: AnyDb, batch: GuessBatch) => Promise<void>;

/** Os percursos em vigor na data que têm traçado, paragens medidas e viagens; `routeId` é o id do percurso (`pattern.id`). */
export function candidatesOn(snapshot: ScheduleSnapshot, date: string): Candidate[] {
  const days = [addDays(date, -1), date]; // ontem: as viagens depois da meia-noite
  const running = days.map((d) => ({ date: d, ids: new Set(tripsRunningOn(d, dayTypeOf(d, snapshot.calendar).dayType, snapshot.schedule).map((t) => t.id)) }));
  return snapshot.patterns.flatMap((p): Candidate[] => {
    const track = snapshot.patternTracks?.get(p.id);
    const trips = snapshot.trips.filter((t) => t.patternId === p.id);
    const dists = trips.find((t) => t.stopDistances)?.stopDistances;
    const inForce = (snapshot.patternQuadros?.get(p.id) ?? []).some((q) => q.validFrom <= date && (q.validTo === null || q.validTo >= date));
    if (!track || !dists || !inForce) return [];
    const stops = p.stops.flatMap((s): RouteStop[] => {
      const patternStopId = snapshot.patternStopIds.get(patternStopKey(p.id, s.position));
      const distM = dists[s.position];
      return patternStopId === undefined || distM === undefined ? [] : [{ patternStopId, position: s.position, distM }];
    });
    const windows = new Map<number, TripWindow[]>();
    const windowsAt = (position: number): TripWindow[] => {
      const known = windows.get(position);
      if (known) return known;
      const list = running.flatMap((day) =>
        trips.flatMap((t): TripWindow[] => {
          const base = day.ids.has(t.id) ? baseTimeAt(t, position) : null;
          if (!base) return [];
          const [from] = lisbonInstants(day.date, base.minute - BASE_UNCERTAINTY[base.kind]);
          const [to] = lisbonInstants(day.date, base.minute + BASE_UNCERTAINTY[base.kind]);
          return from === undefined || to === undefined ? [] : [tripWindow(from, to)];
        }),
      );
      windows.set(position, list);
      return list;
    };
    return [{ routeId: p.id, route: buildRoute(track, stops), tripWindowsAt: (stop) => windowsAt(stop.position) }];
  });
}

export interface WatcherDeps {
  getDb: () => Promise<AnyDb | null>;
  loadSnapshot: (db: AnyDb) => Promise<ScheduleSnapshot>;
  /** Passos entre dois instantes; `null` = o aparelho não soube dizer. */
  stepsBetween: (fromMs: number, toMs: number) => Promise<number | null>;
  sink: GuessSink;
  /** Chamado quando chega ponto e a posição não é "Observando". */
  stop: () => Promise<void>;
  log?: (message: string, error: unknown) => void;
}

export function createAutoTripWatcher(deps: WatcherDeps) {
  const log = deps.log ?? (() => {});
  let observation: Observation = EMPTY_OBSERVATION;
  let since: number | null = null;
  let lastAtMs: number | null = null;
  let cache: { date: string; candidates: Candidate[] } | null = null;
  const forget = () => {
    observation = EMPTY_OBSERVATION;
    since = lastAtMs = cache = null;
  };

  async function one(raw: RawFix): Promise<void> {
    const db = await deps.getDb();
    const setting = detectionSettingOf(db ? await readAutoTripPosition(db) : "off");
    if (!db || setting.position === "off") {
      forget();
      if (db) await deps.stop();
      return;
    }
    const fix = normalizeFix(raw);
    if (!fix || (lastAtMs !== null && fix.atMs <= lastAtMs)) return;
    const date = lisbonWallClock(fix.atMs).date;
    if (cache?.date !== date) cache = { date, candidates: candidatesOn(await deps.loadSnapshot(db), date) };
    const steps = lastAtMs === null ? null : await deps.stepsBetween(lastAtMs, fix.atMs).catch(() => null);
    // Só depois da leitura: se ela falhar, os passos deste trecho entram no próximo ponto e não somem.
    lastAtMs = fix.atMs;
    since ??= fix.atMs;
    // O primeiro ponto só serve de referência: sem o anterior não dá para saber se a pessoa espera na paragem ou passa por ela.
    const next = observe(observation, observation.last === null ? [] : cache.candidates, { ...fix, steps }, setting);
    observation = next.observation;
    if (next.guesses.length > 0) await deps.sink(db, { guesses: next.guesses, watchingSinceMs: since });
  }

  let queue: Promise<void> = Promise.resolve();
  return {
    /** Recebe os pontos de um despertar, na ordem. Nunca lança: a falha de um ponto vira log e o próximo segue. */
    feed(points: readonly RawFix[]): Promise<void> {
      queue = queue.then(async () => {
        for (const p of [...points].sort((a, b) => a.timestamp - b.timestamp)) {
          try {
            await one(p);
          } catch (error) {
            log("ponto descartado", error);
          }
        }
      });
      return queue;
    },
    /** Os horários ou a rede podem ter mudado: o próximo ponto lê de novo. */
    refreshSchedule(): void {
      cache = null;
    },
  };
}
