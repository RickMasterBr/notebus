/**
 * As paragens a bordo (D-570, D-571, D-576): a linha do cartão, a versão recolhida de no máximo quatro linhas da
 * tela cheia e o "a próxima deve ser a sua". A posição é estimada pela hora; nada é gravado.
 * Puro: sem relógio (o minuto de serviço de agora vem de quem chama) e sem banco.
 */
import { t } from "../i18n";
import type { AlightRow } from "./rideView";
import { tripProgress } from "./tripProgress";

export interface JourneyStopsInput {
  /** As paragens depois do embarque, até o fim do percurso (`buildAlightList`). */
  rows: readonly AlightRow[];
  board: { position: number; name: string; time: string };
  /** A descida escolhida, ou `null`. */
  chosenPosition: number | null;
  /** Minuto de serviço de agora (`serviceMinuteOn`), ou `null`. */
  nowMinute: number | null;
}

export interface StopLineRow {
  kind: "board" | "next" | "more" | "alight";
  text: string;
  time: string | null;
  a11y: string;
}

export interface JourneyStopsView {
  /** A primeira paragem cuja hora ainda não passou; passadas todas, a última do caminho. */
  next: AlightRow | null;
  /** A descida escolhida, se está no percurso. */
  alight: AlightRow | null;
  nextIsAlight: boolean;
  /** Paragens que faltam até a descida (ou o fim), contando a próxima. */
  remaining: number;
  dots: { position: number; passed: boolean; isAlight: boolean }[];
  /** A fração do caminho já feita (`tripProgress`), para o selo da linha. */
  progress: number | null;
  collapsed: StopLineRow[];
  /** O minuto de serviço recebido, para a frase "Você chega em N minutos". */
  nowMinute: number | null;
}

const shown = (row: AlightRow): string => (row.approximate ? `~${row.time}` : row.time);

export function journeyStops(input: JourneyStopsInput): JourneyStopsView {
  const rows = input.rows.filter((r) => r.position > input.board.position).sort((a, b) => a.position - b.position);
  const alight = rows.find((r) => r.position === input.chosenPosition) ?? null;
  const path = alight ? rows.filter((r) => r.position <= alight.position) : rows;
  const now = input.nowMinute;
  const next = (now === null ? path[0] : path.find((r) => r.minute > now)) ?? path[path.length - 1] ?? null;
  const nextIsAlight = next !== null && alight !== null && next.position === alight.position;

  const collapsed: StopLineRow[] = [
    {
      kind: "board",
      text: input.board.name,
      time: input.board.time,
      a11y: t("journey.stops.a11y.board", { stop_name: input.board.name, time: input.board.time }),
    },
  ];
  const push = (kind: "next" | "alight", row: AlightRow) =>
    collapsed.push({ kind, text: row.name, time: shown(row), a11y: t(`journey.stops.a11y.${kind}`, { stop_name: row.name, time: row.time }) });
  if (next && !nextIsAlight) push("next", next);
  const between = next ? path.filter((r) => r.position > next.position && r.position !== alight?.position).length : 0;
  if (between > 0) {
    const text = between === 1 ? t("journey.stops.more_one") : t("journey.stops.more", { n: between });
    collapsed.push({ kind: "more", text, time: null, a11y: t("journey.stops.a11y.more", { more: text }) });
  }
  if (alight) push("alight", alight);

  return {
    next,
    alight,
    nextIsAlight,
    remaining: next ? path.filter((r) => r.position >= next.position).length : 0,
    dots: path.map((r) => ({ position: r.position, passed: next !== null && r.position < next.position, isAlight: r.position === alight?.position })),
    progress: tripProgress(rows, input.board.position, alight?.position ?? null, now),
    collapsed,
    nowMinute: now,
  };
}
