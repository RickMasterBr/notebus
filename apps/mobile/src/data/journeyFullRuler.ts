/**
 * A Régua da tela cheia (D-574): a mesma do cartão, com a marca da tabela, a hora de agora, os registros deste ônibus neste
 * ponto e as horas escritas. Puro: sem relógio (o "agora" vem de quem chama) e sem banco. Instantes em epoch ms.
 */
import { formatServiceMinute, lisbonWallClock, type PassageRecord } from "@notebus/domain";
import { type JourneyMoment, type JourneyNow, arrivalAtStop } from "./journeyView";
import { type TimeRulerView, timeRuler } from "./timeRuler";

export interface FullRuler {
  ruler: TimeRulerView;
  tableText: string;
  /** `null` = ainda falta muito: a marca do agora encolheria a barra até sumir. */
  nowText: string | null;
}

const MIN = 60_000;
/** Quanto a marca do agora e um registro podem sair da Régua antes de deixarem de ser desenhados. */
const REACH = 15 * MIN; // provisório

const hour = (instant: number): string => formatServiceMinute(lisbonWallClock(instant).minute);

/** A hora do "você", igual à do cartão (`journeyCard`); o aceite compara as duas. */
function youAt(journey: JourneyNow, moment: JourneyMoment, now: number): number {
  const plan = journey.plan!;
  if (moment === "planned") return Math.max(plan.leaveAt, now) + (plan.walkToStopMin ?? 0) * MIN;
  return moment === "walking" ? arrivalAtStop(journey) : now;
}

/** `null` sem plano ou fora dos momentos de antes do ônibus. */
export function journeyFullRuler(input: { journey: JourneyNow | null; moment: JourneyMoment; now: number; records: readonly PassageRecord[] }): FullRuler | null {
  const { journey, moment, now } = input;
  const plan = journey?.plan;
  if (!journey || !plan) return null;
  if (!["planned", "walking", "at_stop", "late", "overdue"].includes(moment)) return null;
  const you = youAt(journey, moment, now);
  const late = moment === "late" || moment === "overdue";
  const from = Math.min(you, plan.early) - REACH;
  const showNow = now >= from;
  const records = input.records
    .filter((r) => r.tripId === plan.tripId && r.position === plan.board.position && !r.lateTap)
    .map((r) => plan.scheduledAt + r.deviation * MIN)
    .filter((at) => at >= plan.early - REACH && at <= plan.until + REACH);
  return {
    ruler: timeRuler({
      early: plan.early,
      usual: plan.usual,
      until: plan.until,
      fromRecords: plan.fromRecords,
      you,
      atStop: moment === "at_stop" || late,
      late,
      lineCode: plan.lineCode,
      full: { tableAt: plan.scheduledAt, now: showNow ? now : you, records },
    }),
    tableText: hour(plan.scheduledAt),
    nowText: showNow ? hour(now) : null,
  };
}
