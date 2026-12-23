/**
 * Jornada: máquina de estados pura (F-15, F-16). Sete estados; o fim tem um desfecho (`outcome`), em vez de um oitavo estado.
 * `reduce(journey, event, ctx)` devolve a jornada nova e a lista de efeitos que a camada do app executa (armar região, mudar a
 * amostragem, abrir ou fechar visita e viagem, gravar ou descartar o buffer de passagens, sinal ao usuário, registro de sombra).
 * Regra de ouro (R-02): nada vai para o caderno com origem automática sem passar por `commit_buffer`, e `commit_buffer` só sai
 * depois de `vehicle_confirmed` com os portões abertos E de `route_consolidated`.
 */
export type JourneyState = "planned" | "walking_to_stop" | "at_stop" | "riding" | "alighting" | "walking_to_place" | "done";
export type JourneyOutcome = "arrived" | "gave_up" | "expired" | "replaced";
/** Paragem do percurso: o `pattern_stop_id` (identidade) e a posição dela no percurso. Troca o índice solto do Fable (ADR-0010 §2.1). */
export interface StopRef { patternStopId: string; position: number }
/** O lugar para onde a pessoa quer ir, como ela escreveu (D-550, ajuste 2). Lugar sem posição no mapa guarda só o nome. */
export interface Destination { name: string; lat: number | null; lon: number | null }
export type Source = "tap" | "alarm" | "geofence" | "fix" | "track" | "pedometer" | "timeout";
export type AutoTransition = "leave" | "reach_stop" | "board" | "approach" | "alight" | "arrive";

export interface Journey {
  id: string;
  state: JourneyState;
  outcome: JourneyOutcome | null;
  boardStop: StopRef | null;
  alightStop: StopRef | null;
  plannedAlightStop: StopRef | null;
  destination: Destination | null;
  enteredAtMs: number;
  leftOriginAtMs: number | null;
  stopArrivedAtMs: number | null;
  boardedAtMs: number | null;
  boardProvisional: boolean;         // true até a viagem se consolidar no traçado
  alightedAtMs: number | null;
  arrivedAtMs: number | null;
  /** A chegada foi pela hora prevista, sem toque nem sensor (D-572). */
  arrivalEstimated: boolean;
  /** Fotografia de antes da última transição automática: é o que "Desfazer" repõe. */
  prev: Journey | null;
}
/** Portões do embarque automático. `null` = não deu para avaliar (rede sem tabela, sem traçado). */
export interface BoardGates { wasAtStop: boolean; onPattern: boolean; timeFitsTrip: boolean | null; paceOk: boolean | null }
export type JourneyEvent =
  | { type: "leave"; atMs: number; source: "alarm" | "geofence" | "pedometer" | "tap" }
  | { type: "stop_reached"; atMs: number; stop: StopRef; source: "geofence" | "fix" | "tap" }
  | { type: "stop_left_on_foot"; atMs: number }
  | { type: "vehicle_confirmed"; atMs: number; onsetAtMs: number; boardStop: StopRef; gates: BoardGates }
  | { type: "board_tap"; atMs: number; stop: StopRef }
  | { type: "route_consolidated"; atMs: number }
  | { type: "left_route"; atMs: number }
  | { type: "progress"; atMs: number; progressM: number; etaAlightS: number | null }
  | { type: "foot_confirmed"; atMs: number; onsetAtMs: number; nearestStop: StopRef; certain: boolean }
  | { type: "alight_tap"; atMs: number; stop: StopRef }
  | { type: "alight_changed"; atMs: number; stop: StopRef | null }
  | { type: "place_reached"; atMs: number; source: "geofence" | "fix" | "tap" }
  | { type: "missed_tap"; atMs: number }
  | { type: "gave_up_tap"; atMs: number }
  | { type: "ride_expired"; atMs: number }           // a viagem aberta passou do fim (rideExpired, app): só vale a bordo ou descendo
  | { type: "undo"; atMs: number }
  | { type: "tick"; atMs: number };
export type Effect =
  | { type: "arm_region"; target: "board_stop" | "alight_stop" | "destination"; stop?: StopRef; radiusM: number }
  | { type: "disarm_region"; target: "board_stop" | "alight_stop" | "destination" }
  | { type: "sampling"; mode: "off" | "walk" | "ride" | "approach" }
  | { type: "open_stop_visit"; stop: StopRef; atMs: number; source: Source }
  | { type: "close_stop_visit"; outcome: "boarded" | "missed" | "gave_up" | "unknown"; atMs: number }
  | { type: "open_ride"; stop: StopRef; atMs: number; source: Source; provisional: boolean }
  | { type: "close_ride"; stop: StopRef | null; atMs: number; source: Source }
  | { type: "commit_buffer" } | { type: "discard_buffer" } | { type: "void_ride" } | { type: "void_last" }
  | { type: "signal"; kind: "self" | "auto" | "act"; textKey: string }
  | { type: "ask"; textKey: string }
  | { type: "shadow"; transition: AutoTransition; wouldBe: JourneyState; atMs: number };
export interface JourneyConfig {
  stopRadiusM: number; alightRadiusM: number; placeRadiusM: number;
  approachM: number; approachEtaS: number; passedAlightM: number;
  plannedExpiresMs: number; walkingExpiresMs: number; atStopAskMs: number; atStopExpiresMs: number; walkToPlaceExpiresMs: number;
}
// a calibrar na ADR-0006
export const JOURNEY_CONFIG: Readonly<JourneyConfig> = Object.freeze({
  stopRadiusM: 100, alightRadiusM: 200, placeRadiusM: 100,
  approachM: 400, approachEtaS: 90, passedAlightM: 150,
  plannedExpiresMs: 90 * 60_000, walkingExpiresMs: 45 * 60_000, atStopAskMs: 30 * 60_000, atStopExpiresMs: 60 * 60_000, walkToPlaceExpiresMs: 45 * 60_000,
});
/** `stopDist`: distância (m) de cada paragem ao início do percurso, por `patternStopId` (vem de `pattern_stop_dist`, ADR-0009). */
export interface Ctx { shadow: Partial<Record<AutoTransition, boolean>>; stopDist: Readonly<Record<string, number>>; cfg?: JourneyConfig }
export interface Step { journey: Journey; effects: Effect[] }

export function newJourney(id: string, atMs: number, boardStop: StopRef | null, alightStop: StopRef | null, destination: Destination | null = null): Journey {
  return { id, state: "planned", outcome: null, boardStop, alightStop, plannedAlightStop: alightStop, destination, enteredAtMs: atMs, leftOriginAtMs: null,
    stopArrivedAtMs: null, boardedAtMs: null, boardProvisional: false, alightedAtMs: null, arrivedAtMs: null, arrivalEstimated: false, prev: null };
}
const stay = (j: Journey, ...effects: Effect[]): Step => ({ journey: j, effects });
function go(j: Journey, state: JourneyState, atMs: number, patch: Partial<Journey>, auto: boolean, effects: Effect[]): Step {
  return { journey: { ...j, ...patch, state, enteredAtMs: atMs, prev: auto ? { ...j, prev: null } : null }, effects };
}
const end = (j: Journey, outcome: JourneyOutcome, atMs: number, effects: Effect[]): Step =>
  go(j, "done", atMs, { outcome }, false, [{ type: "disarm_region", target: "board_stop" }, { type: "disarm_region", target: "alight_stop" }, { type: "disarm_region", target: "destination" }, { type: "sampling", mode: "off" }, ...effects]);

export function reduce(j: Journey, e: JourneyEvent, ctx: Ctx): Step {
  const cfg = ctx.cfg ?? JOURNEY_CONFIG;
  const shadowed = (t: AutoTransition, wouldBe: JourneyState): Step | null =>
    ctx.shadow[t] ? stay(j, { type: "shadow", transition: t, wouldBe, atMs: e.atMs }) : null;
  if (j.state === "done") return stay(j);
  switch (e.type) {
    case "leave": {
      if (j.state !== "planned") return stay(j);
      if (e.source !== "tap") { const s = shadowed("leave", "walking_to_stop"); if (s) return s; }
      const fx: Effect[] = [{ type: "sampling", mode: "walk" }];
      if (j.boardStop !== null) fx.unshift({ type: "arm_region", target: "board_stop", stop: j.boardStop, radiusM: cfg.stopRadiusM });
      return go(j, "walking_to_stop", e.atMs, { leftOriginAtMs: e.atMs }, e.source !== "tap", fx);
    }
    case "stop_reached": {
      if (j.state !== "planned" && j.state !== "walking_to_stop") return stay(j);
      if (e.source !== "tap") { const s = shadowed("reach_stop", "at_stop"); if (s) return s; }
      return go(j, "at_stop", e.atMs, { boardStop: e.stop, stopArrivedAtMs: e.atMs }, e.source !== "tap",
        [{ type: "open_stop_visit", stop: e.stop, atMs: e.atMs, source: e.source }, { type: "sampling", mode: "walk" }, { type: "signal", kind: "auto", textKey: "journey.atStop" }]);
    }
    case "stop_left_on_foot": {
      if (j.state !== "at_stop") return stay(j);
      return go(j, "walking_to_stop", e.atMs, { stopArrivedAtMs: null }, true, [{ type: "close_stop_visit", outcome: "unknown", atMs: e.atMs }, { type: "ask", textKey: "journey.leftStop" }]);
    }
    case "vehicle_confirmed": {
      if (j.state !== "at_stop" && j.state !== "walking_to_stop" && j.state !== "planned") return stay(j);
      const g = e.gates;
      const ok = g.onPattern && g.timeFitsTrip !== false && g.paceOk !== false && (g.wasAtStop || g.timeFitsTrip === true);
      if (!ok) return stay(j, { type: "ask", textKey: "journey.askBoarded" });      // não deu para saber: pergunta, não grava
      const s = shadowed("board", "riding"); if (s) return s;
      const fx: Effect[] = [{ type: "close_stop_visit", outcome: "boarded", atMs: e.onsetAtMs }, { type: "open_ride", stop: e.boardStop, atMs: e.onsetAtMs, source: "track", provisional: true },
        { type: "disarm_region", target: "board_stop" }, { type: "sampling", mode: "ride" }, { type: "signal", kind: "auto", textKey: "journey.boardedAuto" }];
      if (j.alightStop !== null) fx.push({ type: "arm_region", target: "alight_stop", stop: j.alightStop, radiusM: cfg.alightRadiusM });
      return go(j, "riding", e.atMs, { boardStop: e.boardStop, boardedAtMs: e.onsetAtMs, boardProvisional: true }, true, fx);
    }
    case "board_tap": {
      const fx: Effect[] = [{ type: "close_stop_visit", outcome: "boarded", atMs: e.atMs }, { type: "open_ride", stop: e.stop, atMs: e.atMs, source: "tap", provisional: false },
        { type: "disarm_region", target: "board_stop" }, { type: "sampling", mode: "ride" }, { type: "signal", kind: "self", textKey: "journey.boarded" }];
      if (j.alightStop !== null) fx.push({ type: "arm_region", target: "alight_stop", stop: j.alightStop, radiusM: cfg.alightRadiusM });
      return go(j, "riding", e.atMs, { boardStop: e.stop, boardedAtMs: e.atMs, boardProvisional: false }, false, fx);
    }
    case "route_consolidated":
      // Fora de viagem não há o que gravar (R-02). O Fable emitia `commit_buffer` aqui também; a E4-1 corrige (aceite P3).
      if (j.state !== "riding" && j.state !== "alighting") return stay(j);
      if (!j.boardProvisional) return stay(j, { type: "commit_buffer" });
      return { journey: { ...j, boardProvisional: false }, effects: [{ type: "commit_buffer" }] };
    case "left_route": {
      if (j.state !== "riding" && j.state !== "alighting") return stay(j);
      if (j.boardProvisional) {   // nunca chegou a se consolidar: não era o ônibus. Volta ao ponto e não grava nada.
        const back = j.prev ?? j;
        return { journey: { ...back, enteredAtMs: e.atMs, prev: null }, effects: [{ type: "void_ride" }, { type: "discard_buffer" }, { type: "sampling", mode: "walk" }, { type: "ask", textKey: "journey.notTheBus" }] };
      }
      return stay(j, { type: "ask", textKey: "journey.leftRoute" });   // viagem já firme: pode ser desvio de percurso; quem decide é a evidência a pé
    }
    case "progress": {
      if (j.alightStop === null) return stay(j);
      const target = ctx.stopDist[j.alightStop.patternStopId]!;
      if (j.state === "riding" && (e.progressM >= target - cfg.approachM || (e.etaAlightS !== null && e.etaAlightS <= cfg.approachEtaS))) {
        const s = shadowed("approach", "alighting"); if (s) return s;
        return go(j, "alighting", e.atMs, {}, true, [{ type: "sampling", mode: "approach" }, { type: "signal", kind: "act", textKey: "journey.alightNext" }]);
      }
      if (j.state === "alighting" && e.progressM >= target + cfg.passedAlightM)
        return go(j, "riding", e.atMs, { alightStop: null }, true, [{ type: "disarm_region", target: "alight_stop" }, { type: "sampling", mode: "ride" }, { type: "ask", textKey: "journey.passedAlight" }]);
      return stay(j);
    }
    case "foot_confirmed": {
      if (j.state !== "riding" && j.state !== "alighting") return stay(j);
      if (j.boardProvisional) return { journey: { ...(j.prev ?? j), enteredAtMs: e.atMs, prev: null }, effects: [{ type: "void_ride" }, { type: "discard_buffer" }, { type: "ask", textKey: "journey.notTheBus" }] };
      if (!e.certain && !(j.state === "alighting" || e.nearestStop.patternStopId === j.alightStop?.patternStopId)) return stay(j, { type: "ask", textKey: "journey.askAlighted" });
      const s = shadowed("alight", "walking_to_place"); if (s) return s;
      return go(j, "walking_to_place", e.atMs, { alightStop: e.nearestStop, alightedAtMs: e.onsetAtMs }, true,
        [{ type: "close_ride", stop: e.nearestStop, atMs: e.onsetAtMs, source: e.certain ? "pedometer" : "track" }, { type: "disarm_region", target: "alight_stop" },
         { type: "arm_region", target: "destination", radiusM: cfg.placeRadiusM }, { type: "sampling", mode: "walk" }, { type: "signal", kind: "auto", textKey: "journey.alightedAuto" }]);
    }
    case "alight_tap": {
      if (j.state !== "riding" && j.state !== "alighting") return stay(j);
      return go(j, "walking_to_place", e.atMs, { alightStop: e.stop, alightedAtMs: e.atMs, boardProvisional: false }, false,
        [{ type: "commit_buffer" }, { type: "close_ride", stop: e.stop, atMs: e.atMs, source: "tap" }, { type: "disarm_region", target: "alight_stop" },
         { type: "arm_region", target: "destination", radiusM: cfg.placeRadiusM }, { type: "sampling", mode: "walk" }, { type: "signal", kind: "self", textKey: "journey.alighted" }]);
    }
    case "alight_changed": {
      if (j.state !== "riding" && j.state !== "alighting") return stay(j);
      const fx: Effect[] = [{ type: "disarm_region", target: "alight_stop" }];
      if (e.stop !== null) fx.push({ type: "arm_region", target: "alight_stop", stop: e.stop, radiusM: cfg.alightRadiusM });
      fx.push({ type: "sampling", mode: "ride" }, { type: "signal", kind: "self", textKey: e.stop === null ? "journey.alightOpen" : "journey.alightChanged" });
      // volta a "riding": o próximo evento `progress` decide se já está na zona de aproximação da paragem nova
      return go(j, "riding", e.atMs, { alightStop: e.stop }, false, fx);
    }
    case "place_reached": {
      if (j.state !== "walking_to_place") return stay(j);
      if (e.source !== "tap") { const s = shadowed("arrive", "done"); if (s) return s; }
      return end({ ...j, arrivedAtMs: e.atMs }, "arrived", e.atMs, [{ type: "signal", kind: e.source === "tap" ? "self" : "auto", textKey: "journey.summary" }]);
    }
    case "missed_tap": {
      if (j.state !== "at_stop" && j.state !== "walking_to_stop") return stay(j);
      return go(j, "planned", e.atMs, { stopArrivedAtMs: null }, false, [{ type: "close_stop_visit", outcome: "missed", atMs: e.atMs }, { type: "ask", textKey: "journey.nextOption" }]);
    }
    case "gave_up_tap":
      return end(j, "gave_up", e.atMs, j.state === "at_stop" ? [{ type: "close_stop_visit", outcome: "gave_up", atMs: e.atMs }] : []);
    case "ride_expired":
      // A viagem aberta venceu sem descida registrada. Fora de riding e alighting a viagem já fechou ou ainda não existe.
      if (j.state !== "riding" && j.state !== "alighting") return stay(j);
      return end(j, "expired", e.atMs, []);   // o buffer de passagens é assunto da E4-2; aqui nada vai ao caderno (R-02)
    case "undo":
      return j.prev ? { journey: { ...j.prev, enteredAtMs: e.atMs }, effects: [{ type: "void_last" }] } : stay(j);
    case "tick": {
      const age = e.atMs - j.enteredAtMs;
      if (j.state === "planned" && age > cfg.plannedExpiresMs) return end(j, "expired", e.atMs, []);
      if (j.state === "walking_to_stop" && age > cfg.walkingExpiresMs) return end(j, "expired", e.atMs, []);
      if (j.state === "at_stop" && age > cfg.atStopExpiresMs) return end(j, "expired", e.atMs, [{ type: "close_stop_visit", outcome: "unknown", atMs: e.atMs }]);
      if (j.state === "at_stop" && age > cfg.atStopAskMs) return stay(j, { type: "ask", textKey: "journey.stillAtStop" });
      if (j.state === "walking_to_place" && age > cfg.walkToPlaceExpiresMs) return end(j, "expired", e.atMs, []);
      return stay(j);
    }
  }
}

// ─── O plano do "Vou neste" (E4-3, D-564 a D-573) ───────────────────────────

/** As horas do plano que encerram a Jornada, em instantes. */
export interface JourneyPlanHours {
  /** O "até" do ônibus no ponto. */
  untilMs: number;
  /** A chegada prevista ao lugar, contada da descida; `null` sem tempo a pé cadastrado. */
  arriveMs: number | null;
}
/** Folga depois do "até" para quem já saiu de casa (D-569). */
export const AFTER_UNTIL_MS = 30 * 60_000;

/**
 * O que só acontece com plano, por toque, por hora ou porque o registro foi desfeito. Fica fora de `JourneyEvent` de propósito: nada
 * aqui vem de sensor, então não passa pela porta da detecção (`detection.ts`) nem pelo modo sombra.
 */
export type JourneyPlanEvent =
  | { type: "replaced"; atMs: number }                  // outro "Vou neste", ou embarque noutro ônibus
  | { type: "replace_undone"; atMs: number }            // o embarque que trocou o plano foi desfeito
  | { type: "plan_expired"; atMs: number }
  | { type: "arrived_by_clock"; atMs: number }
  | { type: "boarding_undone"; atMs: number; boardStop: StopRef; to: "before" | "at_stop" }  // desfazer; "Não embarquei"
  | { type: "alighting_undone"; atMs: number };

const beforeBus = (s: JourneyState): boolean => s === "planned" || s === "walking_to_stop" || s === "at_stop";

/**
 * A segunda entrada da máquina, só para Jornada com plano. Não devolve efeitos: nenhum destes eventos grava no caderno, arma região
 * ou pergunta. Evento fora de hora devolve a mesma Jornada.
 */
export function reducePlan(j: Journey, e: JourneyPlanEvent): Journey {
  const close = (outcome: JourneyOutcome, patch: Partial<Journey> = {}): Journey => ({ ...j, ...patch, state: "done", outcome, enteredAtMs: e.atMs, prev: null });
  switch (e.type) {
    case "replaced":
      return j.state === "done" ? j : { ...close("replaced"), prev: { ...j, prev: null } };
    case "replace_undone":
      return j.state === "done" && j.outcome === "replaced" && j.prev ? { ...j.prev, prev: null } : j;
    case "plan_expired":
      return beforeBus(j.state) || j.state === "walking_to_place" ? close("expired") : j;
    case "arrived_by_clock":
      return j.state === "walking_to_place" ? close("arrived", { arrivedAtMs: e.atMs, arrivalEstimated: true }) : j;
    case "boarding_undone": {
      if (j.state !== "riding" && j.state !== "alighting" && j.state !== "walking_to_place") return j;
      const state: JourneyState = e.to === "at_stop" || j.stopArrivedAtMs !== null ? "at_stop" : j.leftOriginAtMs !== null ? "walking_to_stop" : "planned";
      return { ...j, state, enteredAtMs: e.atMs, boardStop: e.boardStop, alightStop: j.plannedAlightStop, boardedAtMs: null, boardProvisional: false, alightedAtMs: null, prev: null };
    }
    case "alighting_undone":
      if (j.boardedAtMs === null || (j.state !== "walking_to_place" && j.state !== "done")) return j;
      return { ...j, state: "riding", outcome: null, enteredAtMs: e.atMs, alightStop: j.plannedAlightStop, alightedAtMs: null, arrivedAtMs: null, arrivalEstimated: false, prev: null };
  }
}

/** Quando a Jornada com plano encerra sozinha, e como. `null` = não encerra por hora (a bordo quem manda é a viagem registrada). */
export function planDeadline(j: Journey, h: JourneyPlanHours, cfg: JourneyConfig = JOURNEY_CONFIG): JourneyPlanEvent | null {
  switch (j.state) {
    case "planned": return { type: "plan_expired", atMs: h.untilMs + 60_000 };   // o minuto do "até" ainda vale inteiro
    case "walking_to_stop": case "at_stop": return { type: "plan_expired", atMs: h.untilMs + AFTER_UNTIL_MS };
    case "walking_to_place":
      return h.arriveMs !== null ? { type: "arrived_by_clock", atMs: h.arriveMs } : { type: "plan_expired", atMs: (j.alightedAtMs ?? j.enteredAtMs) + cfg.walkToPlaceExpiresMs };
    case "riding": case "alighting": case "done": return null;
  }
}
