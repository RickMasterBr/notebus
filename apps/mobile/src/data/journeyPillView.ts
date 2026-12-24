/**
 * A pílula nos momentos da Jornada (D-575, D-577): o que ela mostra quando há um plano do "Vou neste". Sem Jornada, ou com
 * Jornada sem plano, devolve a pílula de sempre (`tripPillView`), o mesmo objeto. Puro: sem relógio (o "agora" vem de quem
 * chama) e sem banco. O texto vem de `journeyPill`.
 */
import { presentationOf } from "../nav/screenPresentation";
import type { SheetKind } from "../sheets/stack";
import { type JourneyNow, journeyMoment, journeyPill } from "./journeyView";
import type { JourneyStopsView } from "./journeyStops";
import { type TripPillView, ringQuarters } from "./tripPillView";

/** A pílula que a tela desenha: a de sempre, ou a da Jornada. */
export type PillView = TripPillView & {
  /** O texto da Jornada é uma frase só: pode ocupar duas linhas. */
  wrap?: true;
  /** O toque leva ao Início (mapa e cartão) em vez de abrir a tela da viagem. */
  target?: "home";
};

export interface JourneyPillViewInput {
  journey: JourneyNow | null;
  /** A tela onde a pílula apareceria. */
  kind: SheetKind;
  now: number;
  /** Há viagem aberta no registro, mesmo que o cartão dela ainda não esteja pronto. */
  openRide: boolean;
  /** A bordo: a linha embarcada e as paragens (`journeyStops`); `null` enquanto não há o que mostrar. */
  ride: { lineCode: string | null; stops: JourneyStopsView } | null;
  keyboardOpen: boolean;
  sheetOpen: boolean;
  userCollapsed: boolean;
  /** A fração da viagem já feita, ou `null`. */
  progress: number | null;
  line: { code: string; color: string } | null;
}

/** Há Jornada do "Vou neste" que pode pôr a pílula na tela (serve para reservar o espaço dela nas listas). */
export function hasPlannedJourney(journey: JourneyNow | null): boolean {
  return journey !== null && journey.plan !== null && journey.state !== "done";
}

export function journeyPillView(today: TripPillView | null, input: JourneyPillViewInput): PillView | null {
  const { journey, kind, now, openRide, ride } = input;
  // Sem plano não há o que dizer além do que a pílula já dizia.
  if (!journey?.plan) return today;
  // Nunca no Início, onde fica o cartão, nem na Tela da Jornada (D-575).
  if (kind === "home" || kind === "trip" || presentationOf(kind) === "modal") return null;
  if (input.keyboardOpen) return null;

  const moment = journeyMoment(journey, now, { openRide, nextIsAlight: ride?.stops.nextIsAlight ?? false });
  const onBoard = moment === "riding" || moment === "alighting";
  // Nada "a bordo" sem viagem aberta: o estado gravado pode ter ficado a bordo depois de a viagem fechar.
  if (onBoard && !openRide) return null;
  // Fora da tabela ("Em viagem", como no Início) ou sem descida escolhida (depois de "Ainda não sei", "próxima: ..."): a
  // pílula de sempre diz mais. Sem o cartão da viagem pronto, segue o texto da Jornada, para a pílula não piscar.
  if (onBoard && !ride?.stops.alight && today !== null) return today;
  const text = journeyPill({
    journey,
    now,
    openRide,
    ride: ride ? { ...ride, delayMin: null } : null,
    alightName: null,
    tableDiffMin: null,
  });
  if (!text) return null;

  return {
    mode: input.sheetOpen || input.userCollapsed ? "collapsed" : "expanded",
    line1: text.text,
    line2: null,
    a11y: text.a11y,
    quarters: onBoard ? ringQuarters(input.progress) : 0,
    line: input.line,
    wrap: true,
    // Na "A pé" não há tela própria: a Jornada é o cartão e o mapa do Início (D-577). // provisório
    ...(moment === "to_place" ? { target: "home" as const } : {}),
  };
}
