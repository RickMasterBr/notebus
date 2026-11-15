/**
 * A pílula da viagem a bordo (D-391, D-412, D-457; ideia 308): o que ela mostra e quando aparece, e o que fazer com
 * o arrasto dela. Puro: sem relógio, sem banco, sem estado do aparelho e sem texto de tela (o texto vem do catálogo).
 *
 * O desenho é o do documento da Jornada (§1.1 e §1.2): expandida, "A bordo" e a paragem com a hora; recolhida, uma
 * bolinha com o selo da linha e um anel em quartos (0 a 4 de 4) com o progresso da viagem.
 */
import { presentationOf } from "../nav/screenPresentation";
import type { SheetKind } from "../sheets/stack";
import { t } from "../i18n";
import type { TripSummary } from "./tripSummary";

/** O que a pílula mostra. `quarters` é o preenchimento do anel da bolinha (0 a 4 de 4). */
export interface TripPillView {
  mode: "expanded" | "collapsed";
  line1: string;
  line2: string | null;
  /** O rótulo do VoiceOver, sem o til da hora aproximada. */
  a11y: string;
  quarters: 0 | 1 | 2 | 3 | 4;
  line: { code: string; color: string } | null;
}

export interface TripPillInput {
  /** A tela onde a pílula apareceria (a rota `tela`). */
  kind: SheetKind;
  summary: TripSummary | null;
  /** Há viagem aberta (o `tripCard` do registro); sem ela a pílula não existe. */
  hasTrip: boolean;
  keyboardOpen: boolean;
  /** Uma folha aberta por cima (`sheetState.stack.length > 1`). */
  sheetOpen: boolean;
  /** O passageiro arrastou a pílula para o lado e a recolheu. */
  userCollapsed: boolean;
  /** A fração do percurso já feita (`tripProgress`), ou `null`. */
  progress: number | null;
  line: { code: string; color: string } | null;
}

/** Arrasto de 40 pt ou mais para o lado recolhe (à direita) ou expande (à esquerda) a pílula. */
export const PILL_DRAG_DISTANCE = 40;

/**
 * A pílula aparece em toda tela que não é a Tela de viagem nem uma tela modal (D-391), só com viagem aberta e com o
 * teclado fechado. Recolhe com uma folha aberta por cima ou quando o passageiro a recolheu; senão, expandida.
 */
export function tripPillView(input: TripPillInput): TripPillView | null {
  if (!input.hasTrip) return null;
  if (input.kind === "trip") return null;
  if (presentationOf(input.kind) === "modal") return null;
  if (input.keyboardOpen) return null;

  const mode: TripPillView["mode"] = input.sheetOpen || input.userCollapsed ? "collapsed" : "expanded";
  const summary = input.summary;
  let line1: string;
  let line2: string | null;
  let a11y: string;

  if (summary?.kind === "chosen") {
    line1 = t("trip_pill.line1");
    // A hora aproximada leva o til na frase e não leva no rótulo do VoiceOver (4.6 §4).
    const shownTime = summary.row.approximate ? `~${summary.row.time}` : summary.row.time;
    line2 = t("trip_pill.chosen", { stop_name: summary.row.name, time: shownTime });
    a11y = t("trip_pill.a11y.chosen", { stop_name: summary.row.name, time: summary.row.time });
  } else if (summary?.kind === "next") {
    line1 = t("trip_pill.line1");
    line2 = t("trip_pill.next", { stop_name: summary.row.name });
    a11y = t("trip_pill.a11y.next", { stop_name: summary.row.name });
  } else {
    line1 = t("home.trip.title_no_destination");
    line2 = null;
    a11y = t("trip_pill.a11y.none");
  }

  return { mode, line1, line2, a11y, quarters: ringQuarters(input.progress), line: input.line };
}

/** O anel em quartos: 0 sem progresso conhecido, senão o piso de quatro vezes a fração, limitado a 4. */
export function ringQuarters(progress: number | null): 0 | 1 | 2 | 3 | 4 {
  if (progress === null) return 0;
  const quarters = Math.floor(progress * 4);
  return Math.min(4, Math.max(0, quarters)) as 0 | 1 | 2 | 3 | 4;
}

/**
 * O que um arrasto horizontal faz: a pílula expandida recolhe com 40 ou mais para a direita; a bolinha expande com
 * 40 ou mais para a esquerda; abaixo disso, nada.
 */
export function pillDragOutcome(
  mode: TripPillView["mode"],
  translationX: number,
): "collapse" | "expand" | null {
  if (mode === "expanded" && translationX >= PILL_DRAG_DISTANCE) return "collapse";
  if (mode === "collapsed" && translationX <= -PILL_DRAG_DISTANCE) return "expand";
  return null;
}
