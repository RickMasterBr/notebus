/**
 * O que cada momento da Jornada mostra no cartão, na tela cheia e na pílula (D-564 a D-577).
 *
 * São duas camadas: o **estado gravado** muda por toque, por registro ou por prazo; o **momento** é calculado aqui, do
 * estado, do plano e do minuto ("No ponto" pela hora, "atrasado" e "Descendo" são só momentos). Nada é gravado.
 * Puro: sem relógio (o "agora" vem de quem chama) e sem banco. Instantes em epoch ms.
 *
 * Os tipos `JourneyPlan` e `JourneyNow` são cópia dos do `v1-e4-09` (§3.4), sem importar: a forma é a mesma.
 */
import { formatServiceMinute, lisbonWallClock, type JourneyOutcome, type JourneyState } from "@notebus/domain";
import { t } from "../i18n";
import type { JourneyStopsView } from "./journeyStops";
import { journeySummary, type DoorToDoorView } from "./journeySummary";
import { timeRuler, type TimeRulerView } from "./timeRuler";

export interface JourneyPlanStop {
  patternStopId: string;
  stopId: string;
  name: string;
  position: number;
}

export interface JourneyPlan {
  version: 1;
  originPlaceId: string;
  destinationPlaceId: string;
  destinationName: string;
  destinationLat: number | null;
  destinationLon: number | null;
  optionId: string;
  lineId: string;
  lineCode: string;
  patternId: string;
  tripId: string;
  serviceDate: string;
  board: JourneyPlanStop;
  alight: JourneyPlanStop;
  walkToStopMin: number | null;
  walkToPlaceMin: number | null;
  leaveAt: number;
  beAtStop: number;
  scheduledAt: number;
  early: number;
  usual: number;
  until: number;
  arriveAt: number;
  arriveUntil: number;
  fromRecords: boolean;
}

export interface JourneyNow {
  id: string;
  state: JourneyState;
  outcome: JourneyOutcome | null;
  plan: JourneyPlan | null;
  rideId: string | null;
  boardPatternStopId: string | null;
  alightPatternStopId: string | null;
  leftOriginAt: number | null;
  stopArrivedAt: number | null;
  boardedAt: number | null;
  alightedAt: number | null;
  arrivedAt: number | null;
  arrivalEstimated: boolean;
  arriveExpectedAt: number | null;
}

export type JourneyMoment =
  | "planned" | "walking" | "at_stop" | "late" | "overdue" | "riding" | "alighting" | "to_place" | "done";

export interface JourneyViewInput {
  journey: JourneyNow | null;
  now: number;
  /** Há viagem aberta no registro: ela ganha do plano. */
  openRide: boolean;
  /** A bordo: a linha embarcada, as paragens (`journeyStops`) e o atraso de hoje em minutos. */
  ride: { lineCode: string | null; stops: JourneyStopsView; delayMin: number | null } | null;
  /** A paragem onde desceu; `null` = a do plano; `""` = não se sabe qual, e a linha "desceu em" não aparece. */
  alightName: string | null;
  /** Minutos da descida contra a tabela, para a Concluída. */
  tableDiffMin: number | null;
}

export type JourneyButtonId =
  | "leave" | "change" | "cancel" | "reach" | "board" | "miss" | "choose_alight" | "alight" | "not_boarded" | "dismiss"
  | "arrived" | "directions" | "close";

export interface JourneyButton {
  id: JourneyButtonId;
  label: string;
  a11y: string;
  primary: boolean;
}

export interface JourneyCardView {
  moment: JourneyMoment;
  title: string | null;
  /** A frase do Início, em cima do cartão. */
  phrase: string | null;
  /** O número grande do cartão. */
  big: string | null;
  lines: string[];
  buttons: JourneyButton[];
  /** Só na tela cheia a bordo. */
  fullOnly: JourneyButton[];
  ruler: TimeRulerView | null;
  summary: DoorToDoorView | null;
  /** O rótulo do VoiceOver do cartão, sem o til e sem a frase. */
  a11y: string;
}

export interface JourneyPillText {
  text: string;
  a11y: string;
}

/** Quanto antes de sair a pílula aparece em "Planejada" (ideia 474, D-575). */
export const PILL_BEFORE_LEAVE_MIN = 15;
/** Quanto a Concluída fica sem "Fechar" (D-573). */
export const DONE_VISIBLE_MIN = 30;
const AFTER_UNTIL_MIN = 30;

const minuteOf = (instant: number): number => Math.floor(instant / 60_000);
const hour = (instant: number): string => formatServiceMinute(lisbonWallClock(instant).minute);

/** "1" vira "L1"; um código que já tem letra fica como está. */
export function lineLabel(code: string): string {
  return /^\d/.test(code) ? `L${code}` : code;
}

/** A hora prevista de chegar ao ponto: a saída mais o tempo a pé; sem um dos dois, a hora de estar no ponto. */
export function arrivalAtStop(journey: JourneyNow): number {
  const plan = journey.plan!;
  if (journey.leftOriginAt === null || plan.walkToStopMin === null) return plan.beAtStop;
  return journey.leftOriginAt + plan.walkToStopMin * 60_000;
}

export function journeyMoment(journey: JourneyNow | null, now: number, ctx: { openRide: boolean; nextIsAlight: boolean }): JourneyMoment | null {
  if (ctx.openRide) return ctx.nextIsAlight ? "alighting" : "riding";
  if (!journey) return null;
  // A bordo só com viagem aberta: uma descida não identificada deixa o estado gravado preso.
  if (journey.state === "riding" || journey.state === "alighting") return null;
  if (journey.state === "walking_to_place") return "to_place";
  if (journey.state === "done") {
    const shown = journey.outcome === "arrived" && journey.arrivedAt !== null && minuteOf(now) - minuteOf(journey.arrivedAt) < DONE_VISIBLE_MIN;
    return shown ? "done" : null;
  }
  const plan = journey.plan;
  if (!plan) return null;
  const minute = minuteOf(now);
  if (journey.state === "planned") return minute > minuteOf(plan.until) ? null : "planned";
  // O prazo pode ter vencido antes de o banco fechar a Jornada: não mostra.
  if (minute >= minuteOf(plan.until) + AFTER_UNTIL_MIN) return null;
  if (journey.state === "walking_to_stop" && minute < minuteOf(arrivalAtStop(journey))) return "walking";
  if (minute > minuteOf(plan.until)) return "overdue";
  return minute > minuteOf(plan.usual) ? "late" : "at_stop";
}

const button = (id: JourneyButtonId, label: string, primary = false, a11y = label): JourneyButton => ({ id, label, a11y, primary });

const count = (n: number, one: "journey.phrase.passes_one" | "journey.phrase.late_one" | "journey.phrase.arrives_one", many: "journey.phrase.passes" | "journey.phrase.late" | "journey.phrase.arrives"): string =>
  n === 1 ? t(one) : t(many, { n });

function view(part: Omit<JourneyCardView, "a11y" | "fullOnly" | "ruler" | "summary"> & Partial<Pick<JourneyCardView, "fullOnly" | "ruler" | "summary">>): JourneyCardView {
  const full: Omit<JourneyCardView, "a11y"> = { fullOnly: [], ruler: null, summary: null, ...part };
  // Com o resumo, as linhas do cartão são o total e a tabela, que o resumo já fala.
  const spoken = [full.title, full.big, ...(full.summary ? [] : full.lines), full.summary?.a11y ?? null, full.ruler?.a11y ?? null]
    .filter((s): s is string => s !== null && s !== "")
    .map((s) => s.replace(/~/g, "").replace(/\.$/, ""));
  return { ...full, a11y: spoken.join(". ") };
}

function beforeBusCard(journey: JourneyNow, plan: JourneyPlan, moment: "planned" | "walking" | "at_stop" | "late" | "overdue", now: number): JourneyCardView {
  const line = lineLabel(plan.lineCode);
  const atStop = moment === "at_stop" || moment === "late" || moment === "overdue";
  const late = moment === "late" || moment === "overdue";
  const you = atStop ? now : moment === "walking" ? arrivalAtStop(journey) : Math.max(plan.leaveAt, now) + (plan.walkToStopMin ?? 0) * 60_000;
  const ruler = timeRuler({ early: plan.early, usual: plan.usual, until: plan.until, fromRecords: plan.fromRecords, you, atStop, late, lineCode: plan.lineCode });
  const usual = `~${hour(plan.usual)}`;
  const cancel = button("cancel", t("common.cancel"), false, t("journey.action.cancel.a11y"));

  if (moment === "planned") {
    const key = minuteOf(now) >= minuteOf(plan.leaveAt) ? "journey.phrase.leave_now" : "journey.phrase.leave_at";
    return view({
      moment,
      title: t("journey.title.planned"),
      phrase: t(key, { time: hour(plan.leaveAt), line, bus: hour(plan.scheduledAt) }),
      big: usual,
      lines: [
        plan.walkToStopMin === null
          ? t("journey.line.at_stop", { stop_name: plan.board.name })
          : t("journey.line.at_stop_walk", { stop_name: plan.board.name, n: plan.walkToStopMin }),
      ],
      buttons: [button("leave", t("journey.action.leave"), true), button("change", t("journey.action.change"), false, t("journey.action.change.a11y")), cancel],
      ruler,
    });
  }
  if (moment === "walking") {
    return view({
      moment,
      title: t("journey.title.walking"),
      phrase: t("journey.phrase.walking", { time: hour(arrivalAtStop(journey)) }),
      big: usual,
      lines: [t("journey.line.at_stop", { stop_name: plan.board.name })],
      buttons: [button("reach", t("journey.action.reach"), true), cancel],
      ruler,
    });
  }
  const left = minuteOf(plan.usual) - minuteOf(now);
  const phrase =
    moment === "overdue" ? t("journey.phrase.overdue")
    : moment === "late" ? count(-left, "journey.phrase.late_one", "journey.phrase.late")
    : left === 0 ? t("journey.phrase.passes_now")
    : count(left, "journey.phrase.passes_one", "journey.phrase.passes");
  return view({
    moment,
    title: journey.stopArrivedAt === null ? t("journey.title.at_stop") : t("journey.title.at_stop_since", { time: hour(journey.stopArrivedAt) }),
    phrase,
    big: late ? t("journey.big.until", { time: hour(plan.until) }) : usual,
    lines: [t("journey.line.bus", { line, time: hour(plan.scheduledAt) })],
    buttons: [button("board", t("journey.action.board"), true), button("miss", t("journey.action.miss"), false, t("journey.action.miss.a11y")), cancel],
    ruler,
  });
}

function ridingCard(input: JourneyViewInput, moment: "riding" | "alighting"): JourneyCardView {
  const stops = input.ride?.stops ?? null;
  const alight = stops?.alight ?? null;
  const nowMinute = stops?.nowMinute ?? null;
  const left = alight && nowMinute !== null ? Math.round(alight.minute) - Math.floor(nowMinute) : null;

  const lines: string[] = [];
  if (stops?.next) {
    lines.push(t("trip.next_stop", { stop_name: stops.next.name }));
    let remaining = stops.remaining === 1 ? t("journey.line.remaining_one") : t("journey.line.remaining", { n: stops.remaining });
    const delay = Math.round(input.ride?.delayMin ?? 0);
    if (delay > 0) remaining = t("journey.line.remaining_late", { remaining, n: delay });
    if (delay < 0) remaining = t("journey.line.remaining_early", { remaining, n: -delay });
    lines.push(remaining);
  }

  const phrase =
    moment === "alighting" ? t("journey.phrase.next_is_yours")
    : left === null ? null
    : left <= 0 ? t("journey.phrase.arrives_now")
    : count(left, "journey.phrase.arrives_one", "journey.phrase.arrives");

  const choose = alight
    ? button("choose_alight", t("journey.action.alight_choice", { stop_name: alight.name }), false, t("journey.action.alight_choice.a11y", { stop_name: alight.name }))
    : button("choose_alight", t("trip.choose_alight"));

  return view({
    moment,
    title: t("journey.title.riding"),
    phrase,
    big: alight ? (alight.approximate ? `~${alight.time}` : alight.time) : null,
    lines,
    buttons: [choose, button("alight", t("trip.alight_here"), moment === "alighting")],
    fullOnly: [button("not_boarded", t("home.trip.not_boarded_button")), button("dismiss", t("home.trip.dismiss_button"))],
  });
}

export function journeyCard(input: JourneyViewInput): JourneyCardView | null {
  const { journey, now } = input;
  const moment = journeyMoment(journey, now, { openRide: input.openRide, nextIsAlight: input.ride?.stops.nextIsAlight ?? false });
  if (moment === null) return null;
  if (moment === "riding" || moment === "alighting") return ridingCard(input, moment);
  const j = journey!;
  const plan = j.plan;

  if (moment === "to_place") {
    const place = plan?.destinationName ?? "";
    const expected = j.arriveExpectedAt;
    const stop = input.alightName ?? plan?.alight.name ?? null;
    const buttons = [button("arrived", t("journey.action.arrived"), true)];
    if (plan && plan.destinationLat !== null && plan.destinationLon !== null) {
      buttons.push(button("directions", t("journey.action.directions"), false, t("journey.action.directions.a11y")));
    }
    return view({
      moment,
      title: expected === null ? null : t("journey.title.to_place", { place }),
      phrase: expected === null ? t("journey.phrase.walk_to", { place }) : t("journey.phrase.arrive_place", { time: hour(expected) }),
      big: null,
      lines: stop && j.alightedAt !== null ? [t("journey.line.alighted", { stop_name: stop, time: hour(j.alightedAt) })] : [],
      buttons,
    });
  }
  if (moment === "done") {
    // Concluída na própria descida, noutra paragem: não se sabe quando chegou ao lugar, e "porta a porta" seria mentira (D-573).
    const endedAtStop = plan !== null && j.alightPatternStopId !== plan.alight.patternStopId && j.arrivedAt === j.alightedAt;
    const summary = journeySummary({ ...j, plan: endedAtStop ? null : plan, tableDiffMin: input.tableDiffMin });
    const key = j.arrivalEstimated ? "journey.phrase.arrived_around" : "journey.phrase.arrived";
    return view({
      moment,
      title: t("journey.title.done"),
      phrase: t(key, { time: hour(j.arrivedAt!) }),
      big: null,
      lines: summary ? [summary.headline, ...(summary.table ? [summary.table] : [])] : [],
      buttons: [button("close", t("common.close"))],
      summary,
    });
  }
  return beforeBusCard(j, plan!, moment, now);
}

const pill = (text: string): JourneyPillText => ({ text, a11y: t("journey.pill.a11y", { text: text.replace(/~/g, "") }) });

/** O texto da pílula (D-575). Onde ela aparece (nunca no Início nem na Tela da Jornada) é de quem a desenha. */
export function journeyPill(input: JourneyViewInput): JourneyPillText | null {
  const { journey, now } = input;
  const stops = input.ride?.stops ?? null;
  const moment = journeyMoment(journey, now, { openRide: input.openRide, nextIsAlight: stops?.nextIsAlight ?? false });
  if (moment === null || moment === "done") return null;
  if (moment === "alighting") return pill(t("journey.pill.next_is_yours"));
  if (moment === "riding") {
    const alight = stops?.alight;
    if (!alight) return pill(t("journey.title.riding"));
    return pill(t("trip_pill.chosen", { stop_name: alight.name, time: alight.approximate ? `~${alight.time}` : alight.time }));
  }
  const j = journey!;
  const plan = j.plan;
  if (moment === "to_place") {
    const place = plan?.destinationName ?? "";
    return pill(j.arriveExpectedAt === null ? t("journey.pill.place_no_time", { place }) : t("journey.pill.place", { place, time: hour(j.arriveExpectedAt) }));
  }
  const minute = minuteOf(now);
  if (moment === "planned") {
    const n = minuteOf(plan!.leaveAt) - minute;
    if (n > PILL_BEFORE_LEAVE_MIN) return null;
    return pill(n <= 0 ? t("journey.pill.leave_now") : t("journey.pill.leave_in", { time: hour(plan!.leaveAt), n }));
  }
  if (moment === "walking") return pill(t("journey.pill.walking", { time: hour(arrivalAtStop(j)) }));
  if (moment === "overdue") return pill(t("journey.pill.overdue"));
  const left = minuteOf(plan!.usual) - minute;
  if (moment === "late") return pill(t("journey.pill.late", { n: -left, time: hour(plan!.until) }));
  return pill(left === 0 ? t("journey.pill.passes_now") : t("journey.pill.passes", { n: left }));
}
