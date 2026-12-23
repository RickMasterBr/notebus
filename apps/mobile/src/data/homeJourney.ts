/**
 * A Jornada no Início (D-564 a D-569): que momentos viram cartão aqui, o embarque de um toque e a altura do detent pequeno.
 * Puro: sem relógio (o "agora" vem de quem chama) e sem banco.
 */
import { formatServiceMinute, lisbonWallClock } from "@notebus/domain";
import type { BoardChoice } from "./boardChoices";
import { type JourneyCardView, type JourneyMoment, type JourneyNow, type JourneyPlan, type JourneyViewInput, journeyCard } from "./journeyView";

/** Os momentos com cartão novo, no Início e na tela cheia. O `v1-e4-13` acrescenta "a pé" e "concluída". */
export const HOME_MOMENTS: readonly JourneyMoment[] = ["planned", "walking", "at_stop", "late", "overdue", "riding", "alighting"];

/**
 * O cartão da Jornada, no Início e na tela cheia; `null` = nenhum. "A bordo" exige a viagem aberta no registro
 * (`journeyMoment`) e as paragens dela (`ride`, de `tripRide`).
 * Viagem aberta sem paragens conhecidas é a "fora da tabela": quem aparece é o `TripCard`.
 */
export function homeJourneyCard(input: { journey: JourneyNow | null; now: number; openRide: boolean; ride?: JourneyViewInput["ride"] }): JourneyCardView | null {
  const ride = input.ride ?? null;
  if (input.openRide && ride === null) return null;
  const card = journeyCard({ journey: input.journey, now: input.now, openRide: input.openRide, ride, alightName: null, tableDiffMin: null });
  return card !== null && HOME_MOMENTS.includes(card.moment) ? card : null;
}

/** "Registrar embarque": a escolha que a folha Registrar daria para o ônibus do plano. */
export function boardChoiceOf(plan: JourneyPlan, color: string, now: number): BoardChoice {
  return {
    key: plan.tripId,
    lineId: plan.lineId,
    code: plan.lineCode,
    color,
    patternId: plan.patternId,
    position: plan.board.position,
    destination: null,
    tripId: plan.tripId,
    time: formatServiceMinute(lisbonWallClock(plan.usual).minute),
    approximate: true,
    confidence: plan.fromRecords ? "low" : "estimated",
    minutesAhead: Math.floor(plan.usual / 60_000) - Math.floor(now / 60_000),
    highlighted: true,
  };
}

/** O maior detent pequeno com a Jornada: sempre abaixo do médio, para os encaixes nunca empatarem nem trocarem de ordem. */
export function journeySmallMax(mediumHeight: number, gap: number): number {
  return Math.max(0, mediumHeight - gap);
}
