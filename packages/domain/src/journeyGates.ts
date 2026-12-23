/**
 * Do ponto de GPS aos eventos da Jornada (R-02, ADR-0006). Puro: o instante vem no ponto, os passos vêm no ponto, e nada aqui
 * grava, liga sensor ou muda estado. Cada `Tracker` segue UMA hipótese (um percurso, a partir de uma paragem).
 * A geocerca não entra: só acorda o app; aqui quem fala é o ponto.
 */
import { DETECTION_CONFIG, type DetectionConfig, type GateConfig } from "./detectionConfig.ts";
import type { PositionFix } from "./geo.ts";
import type { BoardGates, JourneyEvent, StopRef } from "./journey.ts";
import { advance, pointAt, type Crossing, type Route, type RouteStop, type TrackCursor, type XY } from "./trackProjection.ts";
import { feedTravelMode, initialTravelMemory, type TravelMemory } from "./travelMode.ts";

/** Um ponto do aparelho. `steps` = passos desde o ponto anterior; `null` = o aparelho não soube dizer. */
export interface TrackPointFix extends PositionFix { steps: number | null }
/** Janela em que uma viagem da linha é esperada na paragem, já com a folga (`tripWindow`). */
export interface TripWindow { fromMs: number; toMs: number }
/** Viagens esperadas numa paragem; `null` = sem tabela nem horário aprendido. */
export type TripWindowsAt = (stop: StopRef) => readonly TripWindow[] | null;

export const tripWindow = (earliestMs: number, latestMs: number, c: GateConfig = DETECTION_CONFIG.gates): TripWindow =>
  ({ fromMs: earliestMs - c.tripEarlyMs, toMs: latestMs + c.tripLateMs });

export interface GateInput {
  /** Último ponto a até `nearStopM` de uma paragem do percurso, antes do início do veículo. */
  lastNearStopAtMs: number | null;
  onsetAtMs: number;
  /** Distância lateral ao traçado nos últimos pontos (m). */
  lateralM: readonly number[];
  tripWindows: readonly TripWindow[] | null;
  /** Metros e segundos em veículo desde o início (inclui paragens e semáforos). */
  vehicleM: number; vehicleS: number;
}
/** Os quatro portões do embarque automático. `null` = não deu para avaliar; nunca conta como aberto sozinho (`journey.ts`). */
export function boardGates(i: GateInput, c: GateConfig = DETECTION_CONFIG.gates): BoardGates {
  const wasAtStop = i.lastNearStopAtMs !== null && i.onsetAtMs >= i.lastNearStopAtMs && i.onsetAtMs - i.lastNearStopAtMs <= c.nearStopMaxAgeMs;
  const last = i.lateralM.slice(-c.lateralOf);
  const onPattern = last.filter((m) => m <= c.lateralMaxM).length >= c.lateralMin;
  const timeFitsTrip = i.tripWindows === null ? null : i.tripWindows.some((w) => w.fromMs <= i.onsetAtMs && i.onsetAtMs <= w.toMs);
  // Não compara com a tabela: no caderno do Rick, 3 de 30 trechos reais levaram menos de 60% do tempo dela.
  const paceOk = i.vehicleM < c.paceMinM || i.vehicleS <= 0 ? null : i.vehicleM / i.vehicleS <= c.maxMeanSpeedMs;
  return { wasAtStop, onPattern, timeFitsTrip, paceOk };
}

/** O embarque confirmado e os números que o decidiram (vão para `evidence_json`). */
export interface VehicleEvidence { boardStop: StopRef; boardDistM: number; onsetAtMs: number; onsetProgressM: number; gates: BoardGates }
export interface Tracker {
  /** `waiting`: ainda não é veículo; `riding`: veículo confirmado; `ended`: esta hipótese acabou, não recebe mais ponto. */
  phase: "waiting" | "riding" | "ended";
  cursor: TrackCursor;
  travel: TravelMemory;
  /** Metros andados no percurso sem os saltos da projeção: é o que o classificador vê. */
  travelledM: number;
  /** Passos de pontos descartados, somados ao próximo que valer. */
  pendingSteps: number | null;
  /** Últimos pontos perto de uma paragem, só enquanto espera. */
  near: readonly { stop: RouteStop; atMs: number }[];
  /** Progresso ponto a ponto desde o começo da janela em curso: dá a hora em que o ônibus saiu e o lugar em que os passos começaram. */
  trail: readonly { atMs: number; progress: number }[];
  laterals: readonly number[];
  reachedStopId: string | null;
  /** Paragens cruzadas, provisórias: nada daqui é registro (`passagesToCommit`). */
  buffer: readonly Crossing[];
  vehicle: VehicleEvidence | null;
  consolidated: boolean;
  offRoute: number;
}
export interface TrackerStep { tracker: Tracker; events: JourneyEvent[] }

const ref = (s: StopRef): StopRef => ({ patternStopId: s.patternStopId, position: s.position });
const usable = (p: PositionFix, cfg: DetectionConfig): boolean => p.accuracyM !== null && p.accuracyM >= 0 && p.accuracyM <= cfg.tracker.maxAccuracyM;
/** Segundos do classificador de volta a milissegundos inteiros. */
const ms = (s: number): number => Math.round(s * 1000);
const nearestStop = (route: Route, progress: number): RouteStop | undefined =>
  [...route.stops].sort((a, b) => Math.abs(a.distM - progress) - Math.abs(b.distM - progress))[0];
const gap = (a: XY, b: XY): number => Math.hypot(a.x - b.x, a.y - b.y);

/** As paragens do percurso a até `nearStopM` do ponto, da mais perto para a mais longe: cada uma é uma hipótese de embarque. */
export function stopsNear(route: Route, fix: PositionFix, cfg: DetectionConfig = DETECTION_CONFIG): RouteStop[] {
  if (!usable(fix, cfg)) return [];
  const p = route.toXY(fix);
  return route.stops.map((stop) => ({ stop, d: gap(p, pointAt(route, stop.distM)) })).filter((x) => x.d <= cfg.gates.nearStopM)
    .sort((a, b) => a.d - b.d).map((x) => x.stop);
}

/** Começa a seguir a hipótese "embarca nesta paragem". */
export function startTracker(route: Route, stop: RouteStop, fix: PositionFix): Tracker {
  const atMs = Math.round(fix.atMs), xy = route.toXY(fix);
  return {
    phase: "waiting", cursor: { progress: stop.distM, atMs, xy },
    travel: feedTravelMode(initialTravelMemory(), { atS: atMs / 1000, progress: 0, xy, steps: null }), travelledM: 0,
    pendingSteps: 0, near: [{ stop, atMs }], trail: [{ atMs, progress: stop.distM }], laterals: [], reachedStopId: null,
    buffer: [], vehicle: null, consolidated: false, offRoute: 0,
  };
}

/**
 * A janela de veículo começa no último ponto antes dele, que pode ser de minutos antes: com um ponto a cada 30 m, quem espera
 * parado não gera ponto. A hora de saída é a do primeiro ponto em movimento menos o tempo daquele trecho, na velocidade do seguinte.
 */
function departure(trail: Tracker["trail"], anchorMs: number): number {
  const [a, b, c] = trail.filter((p) => p.atMs >= anchorMs);
  if (!a || !b || !c || c.progress <= b.progress) return anchorMs;
  const speed = (c.progress - b.progress) / (c.atMs - b.atMs);
  return Math.round(Math.max(a.atMs, b.atMs - (b.progress - a.progress) / speed));
}

/** Do buffer, tudo o que pode ir para o caderno (a lista inteira da viagem; quem grava ignora a paragem já gravada): só o que foi cruzado DEPOIS do início do veículo e ALÉM da paragem de embarque. */
export function passagesToCommit(t: Tracker, cfg: DetectionConfig = DETECTION_CONFIG): Crossing[] {
  const v = t.vehicle;
  if (v === null) return [];
  const from = Math.max(v.onsetProgressM, v.boardDistM) + cfg.tracker.boardGuardM;
  return t.buffer.filter((p) => p.atMs >= v.onsetAtMs && p.stop.distM > from);
}

/** Recebe um ponto e devolve a memória nova e os eventos para a Jornada. Não muta a entrada. */
export function feedTracker(route: Route, t: Tracker, fix: TrackPointFix, tripWindowsAt: TripWindowsAt, cfg: DetectionConfig = DETECTION_CONFIG): TrackerStep {
  if (t.phase === "ended") return { tracker: t, events: [] };
  const c = cfg.tracker, atMs = Math.round(fix.atMs), lastAtMs = t.trail.at(-1)!.atMs;
  const steps = t.pendingSteps === null || fix.steps === null ? null : t.pendingSteps + fix.steps;
  if (!usable(fix, cfg) || atMs <= lastAtMs) return { tracker: { ...t, pendingSteps: steps }, events: [] };
  // Prazos: encerram a hipótese sem evento nenhum; prazo não grava, não pergunta e não vira palpite.
  if (atMs - lastAtMs > c.maxSilenceMs || atMs - t.cursor.atMs > c.offRouteMaxMs + (atMs - lastAtMs)) return { tracker: { ...t, phase: "ended", near: [], buffer: [] }, events: [] };

  const xy = route.toXY(fix);
  const moved = advance(route, t.cursor, { atMs, xy }, cfg.projection);
  const onRoute = moved.lateralM <= c.leftRouteM;
  // Fora do percurso o progresso não anda: rua paralela não cruza paragem nem vira "veículo no percurso".
  const cursor = onRoute ? moved.cursor : t.cursor;
  // Onde a linha passa duas vezes pela mesma rua, a projeção pode saltar de uma passagem para a outra com a pessoa andando. Para o
  // classificador, o percurso só anda o que o corpo andou: sem isto, a pé e sem passos vira veículo (R-02).
  const travelledM = t.travelledM + Math.min(cursor.progress - t.cursor.progress, gap(xy, t.cursor.xy));
  const travel = feedTravelMode(t.travel, { atS: atMs / 1000, progress: travelledM, xy, steps }, cfg.travel);
  const crossed = onRoute && t.offRoute === 0 && atMs - lastAtMs <= c.maxGapMs ? moved.crossings : [];
  const trail = [...t.trail, { atMs, progress: cursor.progress }].filter((p) => p.atMs >= ms((t.phase === "riding" ? travel.footOnsetS : travel.vehicleOnsetS) ?? travel.anchor!.atS));
  const n: Tracker = {
    ...t, trail, cursor, travel, travelledM, pendingSteps: 0, laterals: [...t.laterals, Math.min(moved.lateralM, 1e6)].slice(-cfg.gates.lateralOf), offRoute: onRoute ? 0 : t.offRoute + 1,
    // Enquanto espera, o que foi cruzado antes da janela em curso foi a pé: sai.
    buffer: [...t.buffer, ...crossed].filter((p) => t.phase === "riding" || p.atMs >= trail[0]!.atMs),
  };
  return t.phase === "waiting" ? waiting(route, n, xy, tripWindowsAt, cfg) : riding(route, t, n, cfg);
}

function waiting(route: Route, n: Tracker, xy: XY, tripWindowsAt: TripWindowsAt, cfg: DetectionConfig): TrackerStep {
  const { atMs, progress } = n.trail.at(-1)!, events: JourneyEvent[] = [], g = cfg.gates;
  const beside = route.stops.filter((s) => Math.abs(s.distM - progress) <= g.nearStopM)
    .map((stop) => ({ stop, d: gap(xy, pointAt(route, stop.distM)) })).filter((x) => x.d <= g.nearStopM).sort((a, b) => a.d - b.d)[0];
  const near = beside ? [...n.near, { stop: beside.stop, atMs }] : n.near;
  if (n.travel.state !== "vehicle") {
    const last = near.at(-1)!;
    const recent = near.filter((x) => atMs - x.atMs <= cfg.tracker.slowBoardMaxMs || x === last);
    if (atMs - last.atMs > (n.travel.vehicleM === 0 ? g.nearStopMaxAgeMs : cfg.tracker.slowBoardMaxMs)) return { tracker: { ...n, phase: "ended", near: [], buffer: [] }, events };
    if (beside && beside.d <= cfg.tracker.reachStopM && n.travel.vehicleM === 0 && beside.stop.patternStopId !== n.reachedStopId) {
      events.push({ type: "stop_reached", atMs, stop: ref(beside.stop), source: "fix" });
      return { tracker: { ...n, near: recent, reachedStopId: beside.stop.patternStopId }, events };
    }
    return { tracker: { ...n, near: recent }, events };
  }
  const anchorMs = ms(n.travel.vehicleOnsetS!), onsetProgressM = n.trail.find((p) => p.atMs >= anchorMs)!.progress;
  const onsetAtMs = departure(n.trail, anchorMs);
  const before = near.filter((x) => x.atMs <= anchorMs).at(-1) ?? null;
  const board = before?.stop ?? nearestStop(route, onsetProgressM);
  if (!board) return { tracker: { ...n, phase: "ended" }, events };
  const gates = boardGates({
    lastNearStopAtMs: before?.atMs ?? null, onsetAtMs, lateralM: n.laterals, tripWindows: tripWindowsAt(ref(board)),
    vehicleM: progress - onsetProgressM, vehicleS: (atMs - onsetAtMs) / 1000,
  }, g);
  events.push({ type: "vehicle_confirmed", atMs, onsetAtMs, boardStop: ref(board), gates });
  return { tracker: { ...n, phase: "riding", near: [], vehicle: { boardStop: ref(board), boardDistM: board.distM, onsetAtMs, onsetProgressM, gates } }, events };
}

function riding(route: Route, before: Tracker, n: Tracker, cfg: DetectionConfig): TrackerStep {
  const c = cfg.tracker, { atMs, progress } = n.trail.at(-1)!, v = n.vehicle!, events: JourneyEvent[] = [];
  const became = n.travel.state !== before.travel.state;
  if (became && (n.travel.state === "foot" || n.travel.state === "foot_probable")) {
    const certain = n.travel.state === "foot", onsetAtMs = ms(n.travel.footOnsetS ?? atMs / 1000);
    const from = n.trail.find((p) => p.atMs >= onsetAtMs)!.progress, nearest = nearestStop(route, from);
    if (nearest && Math.abs(nearest.distM - from) <= c.alightMaxM)
      events.push({ type: "foot_confirmed", atMs, onsetAtMs, nearestStop: ref(nearest), certain });
    // Sem passos é só indício: a viagem segue. Com passos, esta hipótese acabou, com ou sem paragem por perto.
    if (certain) return { tracker: { ...n, buffer: before.buffer.filter((p) => p.atMs <= onsetAtMs), phase: "ended" }, events };
  }
  if (n.offRoute === c.leftRoutePoints) {
    events.push({ type: "left_route", atMs });
    if (!n.consolidated) return { tracker: { ...n, buffer: [], phase: "ended" }, events };
  }
  if (n.offRoute > 0) return { tracker: n, events };
  const vehicleM = progress - v.onsetProgressM, vehicleS = (atMs - v.onsetAtMs) / 1000;
  const tooFast = vehicleM >= cfg.gates.paceMinM && vehicleS > 0 && vehicleM / vehicleS > cfg.gates.maxMeanSpeedMs;
  const enough = passagesToCommit(n, cfg).length >= c.consolidateStops || vehicleM >= c.consolidateM;
  const consolidated = n.consolidated || (enough && !tooFast);
  // Repete a cada paragem nova: na Jornada, é este evento que manda gravar o que se acumulou (`passagesToCommit`).
  if (consolidated && (!n.consolidated || passagesToCommit(n, cfg).length > passagesToCommit(before, cfg).length)) events.push({ type: "route_consolidated", atMs });
  events.push({ type: "progress", atMs, progressM: progress, etaAlightS: null });
  return { tracker: { ...n, consolidated }, events };
}
