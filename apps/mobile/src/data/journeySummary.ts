/**
 * O porta a porta da Jornada concluída (D-573): a pé, esperando e no ônibus, com "cerca de" no que não foi medido por
 * toque. Puro: sem relógio e sem banco. Instantes em epoch ms; a conta é feita em minutos de relógio, para as partes
 * somarem o total.
 */
import { formatServiceMinute, lisbonWallClock } from "@notebus/domain";
import { t } from "../i18n";

export interface JourneySummaryInput {
  /** `null` = Jornada sem "Vou neste": só o tempo no ônibus. */
  plan: { walkToStopMin: number | null; walkToPlaceMin: number | null } | null;
  leftOriginAt: number | null;
  stopArrivedAt: number | null;
  boardedAt: number | null;
  alightedAt: number | null;
  arrivedAt: number | null;
  arrivalEstimated: boolean;
  /** Minutos da descida contra a tabela (positivo = depois); `null` sem tabela. */
  tableDiffMin: number | null;
}

export type LegKind = "walk_to_stop" | "wait" | "bus" | "walk_to_place";

export interface SummaryLeg {
  kind: LegKind;
  from: number;
  to: number;
  minutes: number;
  approximate: boolean;
  text: string;
  /** "08:00–08:05". */
  hours: string;
}

export interface SummarySegment {
  kind: "walk" | "wait" | "bus";
  minutes: number;
  approximate: boolean;
  text: string;
}

export interface DoorToDoorView {
  totalMin: number;
  approximate: boolean;
  headline: string;
  table: string | null;
  segments: SummarySegment[];
  legs: SummaryLeg[];
  a11y: string;
}

const minuteOf = (instant: number): number => Math.floor(instant / 60_000);
const hour = (instant: number): string => formatServiceMinute(lisbonWallClock(instant).minute);

const KEY = { walk: "journey.summary.walk", wait: "journey.summary.wait", bus: "journey.summary.bus" } as const;

function textOf(kind: "walk" | "wait" | "bus", minutes: number, approximate: boolean): string {
  const text = t(KEY[kind], { n: minutes });
  return approximate ? t("journey.summary.around", { text }) : text;
}

const groupOf = (kind: LegKind): "walk" | "wait" | "bus" => (kind === "wait" || kind === "bus" ? kind : "walk");

interface Raw {
  kind: LegKind;
  from: number;
  to: number;
  approximate: boolean;
}

/** As pernas antes do ônibus e se o começo delas é suposto. */
function beforeBus(input: JourneySummaryInput, boardedAt: number): { legs: Raw[]; startGuessed: boolean } {
  if (!input.plan) return { legs: [], startGuessed: false };
  const walk = input.plan.walkToStopMin === null ? null : input.plan.walkToStopMin * 60_000;
  let start = input.leftOriginAt;
  let reached = input.stopArrivedAt;
  const measured = start !== null && reached !== null;
  let startGuessed = false;
  if (walk !== null) {
    if (start === null) {
      start = (reached ?? boardedAt) - walk;
      reached = reached ?? boardedAt;
      startGuessed = true;
    } else if (reached === null) reached = start + walk;
  }
  if (start !== null && reached !== null) {
    const at = Math.min(reached, boardedAt);
    return {
      legs: [
        { kind: "walk_to_stop", from: Math.min(start, at), to: at, approximate: !measured },
        { kind: "wait", from: at, to: boardedAt, approximate: !measured && input.stopArrivedAt === null },
      ],
      startGuessed,
    };
  }
  const only = start ?? reached;
  // Sem saber quanto foi a pé, o tempo até o ônibus é espera, e suposta.
  if (only === null) return { legs: [], startGuessed: true };
  return { legs: [{ kind: "wait", from: Math.min(only, boardedAt), to: boardedAt, approximate: start !== null }], startGuessed: start === null };
}

export function journeySummary(input: JourneySummaryInput): DoorToDoorView | null {
  const { boardedAt, alightedAt, arrivedAt } = input;
  if (boardedAt === null || alightedAt === null) return null;
  const before = beforeBus(input, boardedAt);
  const raw: Raw[] = [...before.legs, { kind: "bus", from: boardedAt, to: Math.max(boardedAt, alightedAt), approximate: false }];
  const walkedAfter = input.plan !== null && arrivedAt !== null && arrivedAt > alightedAt;
  if (walkedAfter) raw.push({ kind: "walk_to_place", from: alightedAt, to: arrivedAt!, approximate: input.arrivalEstimated });

  const legs: SummaryLeg[] = raw.map((leg) => {
    const minutes = minuteOf(leg.to) - minuteOf(leg.from);
    return { ...leg, minutes, text: textOf(groupOf(leg.kind), minutes, leg.approximate), hours: `${hour(leg.from)}–${hour(leg.to)}` };
  });
  const segments: SummarySegment[] = (["walk", "wait", "bus"] as const).flatMap((kind) => {
    const own = legs.filter((leg) => groupOf(leg.kind) === kind);
    if (own.length === 0) return [];
    const minutes = own.reduce((sum, leg) => sum + leg.minutes, 0);
    const approximate = own.some((leg) => leg.approximate);
    return [{ kind, minutes, approximate, text: textOf(kind, minutes, approximate) }];
  });

  const totalMin = legs.reduce((sum, leg) => sum + leg.minutes, 0);
  const busOnly = legs.length === 1;
  const approximate = !busOnly && (before.startGuessed || (walkedAfter && input.arrivalEstimated));
  const headline = busOnly
    ? t("journey.summary.bus", { n: totalMin })
    : t(approximate ? "journey.summary.total_around" : "journey.summary.total", { n: totalMin });
  const diff = input.tableDiffMin === null ? null : Math.round(input.tableDiffMin);
  const table =
    diff === null ? null
    : diff > 0 ? t("trip.done.late", { n: diff })
    : diff < 0 ? t("trip.done.early", { n: -diff })
    : t("journey.summary.on_time");

  return {
    totalMin,
    approximate,
    headline,
    table,
    segments,
    legs,
    a11y: [headline, ...(busOnly ? [] : segments.map((s) => s.text)), table].filter((part) => part !== null).join(". "),
  };
}
