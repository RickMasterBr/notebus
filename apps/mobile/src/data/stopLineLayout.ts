/**
 * Da linha de paragens (`journeyStops.ts`) para pontos na tela (D-570, D-571): as bolinhas igualmente espaçadas, a descida no
 * fim e o selo da linha na posição provável. A largura vem de quem chama, nunca de `onLayout` (FN-15). Tudo inteiro. Puro.
 */
import type { JourneyStopsView } from "./journeyStops";

export interface StopLineLayout {
  /** Onde a linha começa: o embarque. */
  board: number;
  end: number;
  dots: { x: number; passed: boolean; isAlight: boolean }[];
  /** O centro do selo da linha. */
  badge: number;
}

/** Meia bolinha da descida, a maior: nada sai da largura. */
export const STOP_EDGE = 8;
/** Metade do selo da linha com um ou dois algarismos. */
const BADGE_HALF = 18;
/** Menos do que isto entre duas bolinhas e elas se encostam. */
const MIN_STEP = 9;

export function stopLineLayout(stops: Pick<JourneyStopsView, "dots" | "progress">, width: number): StopLineLayout {
  const board = STOP_EDGE;
  const end = Math.max(board, width - STOP_EDGE);
  const count = stops.dots.length;
  const at = (fraction: number): number => Math.round(board + (end - board) * fraction);
  // Percurso comprido: uma bolinha a cada `every`, contadas do fim, para a descida nunca sumir.
  const every = count === 0 ? 1 : Math.max(1, Math.ceil((count * MIN_STEP) / Math.max(1, end - board)));
  const dots = stops.dots.flatMap((dot, i) =>
    (count - 1 - i) % every === 0 ? [{ x: at((i + 1) / count), passed: dot.passed, isAlight: dot.isAlight }] : [],
  );
  // O selo nunca tapa a descida escolhida, que fica no fim.
  const last = end - (dots[dots.length - 1]?.isAlight ? BADGE_HALF + STOP_EDGE + 2 : BADGE_HALF - STOP_EDGE);
  const min = board + BADGE_HALF - STOP_EDGE;
  return { board, end, dots, badge: Math.max(min, Math.min(at(stops.progress ?? 0), last)) };
}
