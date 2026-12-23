/**
 * A Régua (D-565, D-568, D-569, D-577): posições de 0 a 1 e textos, para o cartão e para a tela cheia.
 * Puro: sem relógio (o "agora" e a hora do "você" vêm de quem chama) e sem banco. Instantes em epoch ms.
 */
import { formatServiceMinute, lisbonWallClock } from "@notebus/domain";
import { t } from "../i18n";

export interface TimeRulerInput {
  early: number;
  usual: number;
  until: number;
  fromRecords: boolean;
  /** A hora do "você": a chegada prevista ao ponto, ou o agora de quem já está nele. */
  you: number;
  /** Telas "No ponto" e "atrasado": a bolinha anda com o relógio. */
  atStop: boolean;
  /** Passou do "costuma" no ponto (telas "atrasado" e "já deveria ter passado"). */
  late: boolean;
  lineCode: string;
  /** Só a tela cheia: a marca da tabela, o agora e as horas dos registros (já no eixo do dia de hoje). */
  full?: { tableAt: number; now: number; records: readonly number[] };
}

export type RulerNoteKind = "slack" | "may_have_passed" | "passing" | "table_now" | "passed";

export interface Span {
  from: number;
  to: number;
}

export interface TimeRulerView {
  you: number;
  /** A barra cheia, do "cedo" ao "costuma"; sem registro, o contorno do "cedo" ao "até". */
  bar: Span;
  /** O tracejado do atraso, do "costuma" ao "até". */
  tail: Span | null;
  /** Onde fica o selo da linha: a hora do "costuma". */
  badge: number;
  outline: boolean;
  /** A parte vencida, que fica cinza no atraso. */
  gray: Span | null;
  lineCode: string;
  youLabel: string;
  barLabel: string;
  tailLabel: string | null;
  note: { kind: RulerNoteKind; text: string } | null;
  a11y: string;
  full: { table: number; now: number; records: number[]; hours: string } | null;
}

const MIN_SPAN_MS = 10 * 60_000;
const EDGE = 0.05;

const minuteOf = (instant: number): number => Math.floor(instant / 60_000);
const hour = (instant: number): string => formatServiceMinute(lisbonWallClock(instant).minute);

function noteOf(input: TimeRulerInput): TimeRulerView["note"] {
  const you = minuteOf(input.you);
  const early = minuteOf(input.early);
  if (you < early) return { kind: "slack", text: t("journey.ruler.slack", { n: early - you }) };
  if (input.late) return null; // a frase da tela já diz o atraso
  if (you > minuteOf(input.until)) return { kind: "passed", text: t("journey.ruler.passed") };
  if (!input.atStop) return { kind: "may_have_passed", text: t("journey.ruler.may_have_passed") };
  return input.fromRecords
    ? { kind: "passing", text: t("journey.ruler.passing") }
    : { kind: "table_now", text: t("journey.ruler.table_now") };
}

export function timeRuler(input: TimeRulerInput): TimeRulerView {
  const extra = input.full ? [input.full.tableAt, input.full.now, ...input.full.records] : [];
  const points = [input.you, input.early, input.until, ...extra];
  const first = Math.min(...points);
  const span = Math.max(Math.max(...points) - first, MIN_SPAN_MS);
  const at = (instant: number): number => EDGE + (1 - 2 * EDGE) * ((instant - first) / span);

  const hours = { line: input.lineCode, early: hour(input.early), usual: hour(input.usual), until: hour(input.until) };
  const range = !input.fromRecords
    ? t("journey.ruler.a11y.table", hours)
    : minuteOf(input.early) === minuteOf(input.usual)
      ? t("journey.ruler.a11y.at", hours)
      : t("journey.ruler.a11y.range", hours);
  const you = input.atStop ? t("journey.ruler.a11y.you_at_stop") : t("journey.ruler.a11y.you", { time: hour(input.you) });
  const note = noteOf(input);

  return {
    you: at(input.you),
    bar: { from: at(input.early), to: at(input.fromRecords ? input.usual : input.until) },
    tail: input.fromRecords && minuteOf(input.until) > minuteOf(input.usual) ? { from: at(input.usual), to: at(input.until) } : null,
    badge: at(input.usual),
    outline: !input.fromRecords,
    gray: input.late ? { from: at(input.early), to: at(Math.max(input.early, Math.min(input.you, input.until))) } : null,
    lineCode: input.lineCode,
    youLabel: t("journey.ruler.you"),
    barLabel: input.fromRecords ? t("journey.ruler.usual") : t("journey.ruler.table"),
    tailLabel: input.fromRecords && minuteOf(input.until) > minuteOf(input.usual) ? t("journey.ruler.late") : null,
    note,
    a11y: [range, you, note ? `${note.text}.` : null].filter((part) => part !== null).join(" "),
    full: input.full
      ? { table: at(input.full.tableAt), now: at(input.full.now), records: input.full.records.map(at), hours: t("journey.ruler.hours", hours) }
      : null,
  };
}
