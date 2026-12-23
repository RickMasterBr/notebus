/**
 * As três posições da detecção automática (D-561) e a única porta entre ela e a Jornada. Puro.
 * Regra desta porta: o que falta na configuração fica DESLIGADO. Em `journey.ts` é o contrário (transição ausente em
 * `ctx.shadow` vale como ligada), por isso o app não chama `reduceJourney` com evento de sensor: chama `stepJourney`.
 */
import { DETECTION_CONFIG, type DetectionConfig } from "./detectionConfig.ts";
import { distanceM, type PositionFix } from "./geo.ts";
import { newJourney, reduce, type AutoTransition, type Ctx, type Effect, type Journey, type JourneyEvent, type JourneyState, type Step, type StopRef } from "./journey.ts";
import { feedTracker, startTracker, stopsNear, type TrackPointFix, type Tracker, type TripWindowsAt, type VehicleEvidence } from "./journeyGates.ts";
import type { Route } from "./trackProjection.ts";

/** Desligado (padrão da build), observando (anota palpites, não grava no caderno) e ligado (só as transições liberadas). */
export type DetectionPosition = "off" | "watching" | "on";
export interface DetectionSetting { position: DetectionPosition; /** Transições liberadas pelo placar; só `true` libera. */ live: Partial<Record<AutoTransition, boolean>> }
export const DETECTION_OFF: Readonly<DetectionSetting> = Object.freeze({ position: "off", live: Object.freeze({}) });

/** Só está ligada a transição com a posição "ligado" E a liberação explícita dela. */
export const isTransitionLive = (s: DetectionSetting, t: AutoTransition): boolean => s.position === "on" && s.live[t] === true;

/** O `ctx.shadow` completo, com as seis chaves: nunca deixa uma ausente. */
export function shadowFor(s: DetectionSetting): Record<AutoTransition, boolean> {
  const dark = (t: AutoTransition) => !isTransitionLive(s, t);
  return { leave: dark("leave"), reach_stop: dark("reach_stop"), board: dark("board"), approach: dark("approach"), alight: dark("alight"), arrive: dark("arrive") };
}

/** De qual transição automática o evento depende; `null` = toque ou relógio, que valem sempre. */
function transitionOf(e: JourneyEvent): AutoTransition | null {
  switch (e.type) {
    case "leave": return e.source === "tap" ? null : "leave";
    case "stop_reached": return e.source === "tap" ? null : "reach_stop";
    case "place_reached": return e.source === "tap" ? null : "arrive";
    case "stop_left_on_foot": return "reach_stop";
    case "vehicle_confirmed": case "route_consolidated": case "left_route": return "board";
    case "progress": return "approach";
    case "foot_confirmed": return "alight";
    case "board_tap": case "alight_tap": case "alight_changed": case "missed_tap": case "gave_up_tap": case "ride_expired": case "undo": case "tick": return null;
  }
}

/** O toque também devolve efeitos de sensor e a gravação do buffer: sem a detecção que os justifica, eles não saem. */
function allowed(f: Effect, s: DetectionSetting): boolean {
  if (f.type === "commit_buffer") return isTransitionLive(s, "board");
  if (s.position !== "off") return true;
  return f.type !== "arm_region" && !(f.type === "sampling" && f.mode !== "off");
}

/** A porta da Jornada de verdade. Evento de sensor sem transição liberada não muda nada e não devolve efeito. */
export function stepJourney(j: Journey, e: JourneyEvent, s: DetectionSetting, stopDist: Ctx["stopDist"]): Step {
  const t = transitionOf(e);
  if (t !== null && !isTransitionLive(s, t)) return { journey: j, effects: [] };
  const step = reduce(j, e, { shadow: shadowFor(s), stopDist });
  return { journey: step.journey, effects: step.effects.filter((f) => allowed(f, s)) };
}

/** O que o automático teria feito. `atMs` é a hora do fato (início do veículo ou dos passos), não a da confirmação. */
export interface Guess {
  routeId: string;
  /** Outra linha faz o mesmo caminho e ainda não se separou: não dá para dizer qual é. */
  ambiguous: boolean;
  transition: AutoTransition; atMs: number; detectedAtMs: number; stop: StopRef | null; wouldBe: JourneyState;
  /** Os números do embarque que levou a isto (para `evidence_json`); `null` antes dele. */
  vehicle: VehicleEvidence | null;
}
/**
 * Uma hipótese sendo observada: o rastreador e uma Jornada de ensaio, só em memória. A de ensaio existe porque o toque quase
 * sempre vem antes da confirmação: na Jornada de verdade o palpite nunca sairia, e o placar ficaria vazio.
 */
export interface Watch { routeId: string; startStopId: string; tracker: Tracker; rehearsal: Journey }
/** Tudo o que a observação guarda entre dois pontos; é JSON puro. */
export interface Observation { watches: readonly Watch[]; last: PositionFix | null }
export interface ObservationStep { observation: Observation; guesses: Guess[]; /** Os mesmos eventos, para `stepJourney` quando houver transição ligada. */ events: { routeId: string; event: JourneyEvent }[] }
/** Um percurso candidato e a descida planejada nele, se houver. */
export interface Candidate { routeId: string; route: Route; alightStop?: StopRef | null; tripWindowsAt: TripWindowsAt }

export const EMPTY_OBSERVATION: Observation = Object.freeze({ watches: Object.freeze([]), last: null });

/** O começo do movimento em veículo de uma hipótese; igual em duas hipóteses = é o mesmo embarque. */
const onsetOf = (w: Watch): number | null => w.tracker.travel.vehicleOnsetS;
/** Hipótese que andou, mas os portões não deixaram passar: segura o lugar (não nasce outra na paragem seguinte), sem palpite. */
const refused = (w: Watch): boolean => w.tracker.vehicle !== null && w.rehearsal.boardedAtMs === null;

/** O palpite que um evento produz na Jornada de ensaio, se ele a fizer mudar de estado. */
function guessOf(e: JourneyEvent, j: Journey): Pick<Guess, "transition" | "atMs" | "stop"> | null {
  switch (e.type) {
    case "stop_reached": return { transition: "reach_stop", atMs: e.atMs, stop: e.stop };
    case "vehicle_confirmed": return { transition: "board", atMs: e.onsetAtMs, stop: e.boardStop };
    case "progress": return j.state === "alighting" ? { transition: "approach", atMs: e.atMs, stop: j.alightStop } : null;
    case "foot_confirmed": return j.state === "walking_to_place" ? { transition: "alight", atMs: e.onsetAtMs, stop: e.nearestStop } : null;
    default: return null;
  }
}

/**
 * Recebe um ponto e devolve o que o automático teria feito. Desligado, não faz nada e esquece o que guardava. Nunca devolve
 * efeito: palpite não grava, não arma região e não pergunta. Regras das hipóteses:
 * - nasce uma por percurso e paragem perto do ponto, só para quem não está em movimento de veículo (passar por ela não é esperar nela);
 * - no primeiro embarque confirmado ficam só as que começaram a andar no mesmo instante, uma por percurso (outra linha na mesma rua).
 */
export function observe(o: Observation, candidates: readonly Candidate[], fix: TrackPointFix, s: DetectionSetting, cfg: DetectionConfig = DETECTION_CONFIG): ObservationStep {
  if (s.position === "off") return { observation: EMPTY_OBSERVATION, guesses: [], events: [] };
  const fed: { w: Watch; events: JourneyEvent[]; found: Omit<Guess, "routeId" | "ambiguous">[] }[] = [];
  for (const before of o.watches) {
    const c = candidates.find((x) => x.routeId === before.routeId);
    if (!c) continue;
    const { tracker, events } = feedTracker(c.route, before.tracker, fix, c.tripWindowsAt, cfg);
    const stopDist = Object.fromEntries(c.route.stops.map((x) => [x.patternStopId, x.distM]));
    const found: (typeof fed)[number]["found"] = [];
    let rehearsal = before.rehearsal;
    for (const e of events) {
      const next = reduce(rehearsal, e, { shadow: {}, stopDist }).journey;   // só o estado interessa: os efeitos são jogados fora
      const g = next.state === rehearsal.state ? null : guessOf(e, next);
      if (g) found.push({ ...g, detectedAtMs: e.atMs, wouldBe: next.state, vehicle: tracker.vehicle });
      rehearsal = next;
    }
    fed.push({ w: { ...before, tracker, rehearsal }, events, found });
  }
  const riding = fed.filter((x) => x.w.tracker.vehicle !== null).sort((a, b) => onsetOf(a.w)! - onsetOf(b.w)!);
  const first = riding[0];
  const same = first ? [...riding, ...fed.filter((x) => x.w.tracker.vehicle === null)].filter((x) => x.w.tracker.vehicle !== null || onsetOf(x.w) === onsetOf(first.w)) : fed;
  const kept = first ? same.filter((x, i) => same.findIndex((y) => y.w.routeId === x.w.routeId) === i) : fed;
  const rivals = (x: Watch) => new Set(kept.map((y) => y.w).filter((y) => !refused(y) && onsetOf(y) === onsetOf(x)).map((y) => y.routeId)).size;
  const watches = kept.map((x) => x.w).filter((w) => w.tracker.phase !== "ended");

  const usable = fix.accuracyM !== null && fix.accuracyM <= cfg.tracker.maxAccuracyM;
  const passing = o.last !== null && distanceM(o.last, fix) > cfg.travel.vFast * Math.max(0, (fix.atMs - o.last.atMs) / 1000);
  if (usable && !passing && !kept.some((x) => x.w.tracker.vehicle !== null || x.w.tracker.travel.vehicleM > 0)) {
    for (const c of candidates) for (const stop of stopsNear(c.route, fix, cfg)) {
      const board = { patternStopId: stop.patternStopId, position: stop.position };
      if (watches.some((w) => w.routeId === c.routeId && w.startStopId === board.patternStopId)) continue;
      watches.push({ routeId: c.routeId, startStopId: board.patternStopId, tracker: startTracker(c.route, stop, fix), rehearsal: newJourney("rehearsal", Math.round(fix.atMs), board, c.alightStop ?? null) });
    }
  }
  return {
    observation: { watches, last: usable ? { lat: fix.lat, lon: fix.lon, accuracyM: fix.accuracyM, atMs: fix.atMs } : o.last },
    guesses: kept.flatMap((x) => x.found.map((g) => ({ routeId: x.w.routeId, ambiguous: rivals(x.w) > 1, ...g }))),
    events: kept.flatMap((x) => x.events.map((event) => ({ routeId: x.w.routeId, event }))),
  };
}
