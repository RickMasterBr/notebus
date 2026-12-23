/**
 * A conferência dos palpites e o placar (D-452, D-563, D-572). Puro: sem banco, sem relógio e sem React.
 *
 * O placar é **recalculado** a cada vez, das respostas gravadas no palpite e dos registros feitos por toque; não há contador
 * guardado. Por isso apagar ou editar um registro não o estraga: sem o registro que batia, o palpite volta para conferir.
 * - Bate sozinho: registro **por toque** do mesmo tipo e da mesma linha a até 10 min, um registro por palpite, o par mais perto primeiro.
 * - Linhas de mesmo caminho: o registro diz qual foi; sem registro, só a resposta diz. Antes disso o palpite não conta.
 * - Um embarque conta uma vez: outro "Foi isso" a até 10 min, sem descida no meio, é o mesmo embarque (na descida, sem embarque no meio).
 * - A descida só é perguntada depois do embarque dela: a resposta do embarque diz a linha e cria a viagem onde a descida entra.
 */
import { type DetectionPosition, type ShadowScore, scoreShadow } from "@notebus/domain";
import { POSITION_NAME } from "./autoTrip";
import { type GuessRow, SAME_FACT_MS, evidenceOf } from "./autoTripGuesses";
import type { ObservationRow, RideRow } from "./registro";
import type { ScheduleSnapshot } from "./schedule";
import { t } from "../i18n";

/** O mesmo alcance do `scoreShadow` do domínio. */
export const PAIR_WINDOW_MS = 600_000;
/** Embarque mais velho que isto não é o desta descida (a viagem sem percurso conhecido também fecha em 3 h, Q-85). */
export const RIDE_WINDOW_MS = 3 * 3_600_000;
/** D-452: o que o embarque precisa para poder ser ligado. */
export const BOARD_GOAL = 30;

export interface GuessChoice {
  lineId: string;
  line: string;
  /** A hora na conta desta linha: é a que vai para o caderno se for ela. */
  at: number;
  patternStopId: string;
  patternId: string;
  position: number;
  stopId: string;
  stopName: string;
}
export interface PendingGuess {
  id: string;
  kind: "board" | "alight";
  at: number;
  /** Uma por linha; mais de uma = "L1 ou L9?". */
  choices: GuessChoice[];
}
export interface GuessReview {
  /** Para conferir agora, o mais novo primeiro. */
  pending: PendingGuess[];
  /** Descidas que esperam a resposta do embarque delas. */
  waiting: number;
  board: ShadowScore;
  alight: ShadowScore;
}

const KIND = { board: "boarded", alight: "alighted" } as const;
type Kind = keyof typeof KIND;
interface Item {
  row: GuessRow;
  kind: Kind;
  choices: GuessChoice[];
  /** O registro por toque que bate. */
  fact?: ObservationRow;
}

/** A hora do palpite na linha dada; sem ela, a da linha do banco. */
const atOn = (item: Item, lineId: string | null): number => item.choices.find((c) => c.lineId === lineId)?.at ?? item.row.at;

function choicesOf(row: GuessRow, data: ScheduleSnapshot): GuessChoice[] {
  const out: GuessChoice[] = [];
  for (const o of evidenceOf(row)?.options ?? []) {
    const at = data.patternStopById.get(o.patternStopId);
    const lineId = at ? data.patternLineId.get(at.patternId) : undefined;
    const line = lineId ? data.lineInfo.get(lineId)?.code : undefined;
    const stopName = at ? data.stopNames.get(at.stopId) : undefined;
    if (!at || !lineId || !line || stopName === undefined || out.some((c) => c.lineId === lineId)) continue;
    out.push({ lineId, line, at: o.atMs, patternStopId: o.patternStopId, patternId: at.patternId, position: at.position, stopId: at.stopId, stopName });
  }
  return out;
}

/** Liga cada palpite sem resposta ao registro por toque mais perto; ninguém usa o mesmo registro duas vezes. */
function pair(items: readonly Item[], observations: readonly ObservationRow[]): void {
  const open = items.filter((i) => i.row.answer === null);
  const pairs = open.flatMap((item) =>
    observations
      .filter((o) => o.deletedAt === null && o.origin === "tap" && o.kind === KIND[item.kind] && item.choices.some((c) => c.lineId === o.lineId))
      .map((o) => ({ item, o, gap: Math.abs(o.observedAt - atOn(item, o.lineId)) }))
      .filter((p) => p.gap <= PAIR_WINDOW_MS),
  );
  const used = new Set<string>();
  for (const { item, o } of pairs.sort((a, b) => a.gap - b.gap)) {
    if (item.fact || used.has(o.id)) continue;
    item.fact = o;
    used.add(o.id);
  }
}

/**
 * Entre dois embarques de verdade há uma descida, e entre duas descidas, um embarque: registro ou palpite que você não negou.
 * Sem isso no meio, dois próximos são o mesmo.
 */
export function apart(kind: "board" | "alight", a: number, b: number, rows: readonly GuessRow[], observations: readonly ObservationRow[]): boolean {
  const other = kind === "board" ? "alight" : "board";
  const between = (at: number) => Math.min(a, b) < at && at < Math.max(a, b);
  return (
    observations.some((o) => o.deletedAt === null && o.kind === KIND[other] && between(o.observedAt)) ||
    rows.some((r) => r.deletedAt === null && r.transition === other && r.answer !== "no" && between(r.at))
  );
}

/** Tira os palpites confirmados que repetem um fato já contado; o que bate com um registro por toque conta sempre. */
function once(items: readonly Item[], isApart: (a: number, b: number) => boolean): Item[] {
  const counted = items.filter((i) => i.fact);
  const confirmed = items.filter((i) => i.row.answer === "yes" || i.row.answer === "other_stop").sort((a, b) => a.row.at - b.row.at);
  for (const i of confirmed) {
    if (!counted.some((c) => Math.abs(c.row.at - i.row.at) <= PAIR_WINDOW_MS && !isApart(c.row.at, i.row.at))) counted.push(i);
  }
  return [...counted, ...items.filter((i) => i.row.answer === "no")];
}

/** O placar de um palpite: `null` = ainda não conta. */
function scoreOf(item: Item): ShadowScore | null {
  const { row, kind, choices, fact } = item;
  const at = fact ? atOn(item, fact.lineId) : row.at;
  const one = (stop: string, facts: { atMs: number; stop: string }[]) =>
    scoreShadow([{ transition: kind, atMs: at, stop }], facts.map((f) => ({ transition: kind, ...f })), kind);
  if (row.answer === "yes") return one("a", [{ atMs: at, stop: "a" }]);
  if (row.answer === "other_stop") return one("a", [{ atMs: at, stop: "b" }]);
  if (row.answer === "no") return one("a", []);
  if (!fact) return null;
  return one(choices.find((c) => c.lineId === fact.lineId)!.stopId, [{ atMs: fact.observedAt, stop: fact.stopId }]);
}

function total(items: readonly Item[]): ShadowScore {
  const sum: ShadowScore = { n: 0, agree: 0, wrongStop: 0, late: 0, phantom: 0, missed: 0, medianAbsErrS: null };
  for (const item of items) {
    const s = scoreOf(item);
    if (s) for (const k of ["n", "agree", "wrongStop", "late", "phantom"] as const) sum[k] += s[k];
  }
  return sum;
}

export function reviewGuesses(rows: readonly GuessRow[], observations: readonly ObservationRow[], data: ScheduleSnapshot): GuessReview {
  const of = (kind: Kind): Item[] =>
    rows.filter((r) => r.transition === kind && r.deletedAt === null).map((row) => ({ row, kind, choices: choicesOf(row, data) }));
  const boards = of("board"), alights = of("alight");
  pair(boards, observations);

  // Procura pela hora de qualquer opção: a descida pode ter vindo da conta de uma linha e o embarque, da de outra.
  const optionsOf = (i: Item) => evidenceOf(i.row)?.options ?? [];
  const parents = new Map(alights.map((a) => {
    const onsets = optionsOf(a).flatMap((o) => o.onsetAtMs ?? []);
    return [a, boards.filter((b) => optionsOf(b).some((o) => onsets.some((at) => Math.abs(at - o.atMs) <= SAME_FACT_MS)))];
  }));
  const lineOf = (b: Item) => b.fact?.lineId ?? (b.row.answer === "yes" ? b.choices.find((c) => c.patternStopId === b.row.patternStopId)?.lineId : undefined);
  for (const a of alights) {
    const lines = parents.get(a)!.map(lineOf);
    const narrowed = a.choices.filter((c) => lines.includes(c.lineId));
    if (narrowed.length > 0) a.choices = narrowed;
  }
  pair(alights, observations);

  const open = (i: Item) => i.row.answer === null && !i.fact && i.choices.length > 0;
  const held = (i: Item) => (parents.get(i) ?? []).some(open);
  const asked = [...boards, ...alights].filter(open);
  return {
    pending: asked
      .filter((i) => !held(i))
      .sort((a, b) => b.row.at - a.row.at)
      .map(({ row, kind, choices }) => ({ id: row.id, kind, at: row.at, choices })),
    waiting: asked.filter(held).length,
    board: total(once(boards, (x, y) => apart("board", x, y, rows, observations))),
    alight: total(once(alights, (x, y) => apart("alight", x, y, rows, observations))),
  };
}

/** A viagem do caderno em que a descida de um palpite entra: mesma linha, sem descida, a última que começou antes dela. */
export function rideForAlight(
  rides: readonly RideRow[],
  observations: readonly ObservationRow[],
  lineId: string,
  at: number,
): { ride: RideRow; boarding: ObservationRow } | null {
  let best: { ride: RideRow; boarding: ObservationRow } | null = null;
  for (const r of rides) {
    if (r.deletedAt !== null || r.status === "dismissed" || r.alightingObservationId !== null) continue;
    const boarding = observations.find((o) => o.id === r.boardingObservationId && o.deletedAt === null && o.kind === "boarded");
    if (!boarding || boarding.lineId !== lineId || boarding.observedAt > at || at - boarding.observedAt > RIDE_WINDOW_MS) continue;
    if (!best || boarding.observedAt > best.boarding.observedAt) best = { ride: r, boarding };
  }
  return best;
}

/** O valor da linha de Ajustes: "Observando" ou "Observando · 2 palpites". */
export function autoTripRowValue(position: DetectionPosition, review: GuessReview | null): string {
  const name = t(POSITION_NAME[position]);
  const n = review ? review.pending.length + review.waiting : 0;
  if (n === 0) return name;
  return n === 1 ? t("auto_trip.row.one_guess", { name }) : t("auto_trip.row.guesses", { name, n });
}
