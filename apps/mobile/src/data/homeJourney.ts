/**
 * A Jornada no Início (D-564 a D-569): que momentos viram cartão aqui, o embarque de um toque e a altura do detent pequeno.
 * Puro: sem relógio (o "agora" vem de quem chama) e sem banco.
 */
import { formatServiceMinute, lisbonWallClock } from "@notebus/domain";
import type { BoardChoice } from "./boardChoices";
import { type JourneyCardView, type JourneyMoment, type JourneyNow, type JourneyPlan, type JourneyViewInput, journeyCard } from "./journeyView";

/** Os momentos com cartão novo, no Início e na tela cheia. */
export const HOME_MOMENTS: readonly JourneyMoment[] = ["planned", "walking", "at_stop", "late", "overdue", "riding", "alighting", "to_place", "done"];

/**
 * O cartão da Jornada, no Início e na tela cheia; `null` = nenhum. "A bordo" exige a viagem aberta no registro
 * (`journeyMoment`) e as paragens dela (`ride`, de `tripRide`).
 * Viagem aberta sem paragens conhecidas é a "fora da tabela": quem aparece é o `TripCard`.
 * Sem "Vou neste" (Jornada sem plano) não há "a pé": descer leva direto à Concluída, só com o tempo no ônibus (D-573).
 */
export function homeJourneyCard(input: {
  journey: JourneyNow | null;
  now: number;
  openRide: boolean;
  ride?: JourneyViewInput["ride"];
  alightName?: string | null;
  tableDiffMin?: number | null;
}): JourneyCardView | null {
  const ride = input.ride ?? null;
  if (input.openRide && ride === null) return null;
  if (!input.openRide && !input.journey?.plan && input.journey?.state !== "done") return null;
  const card = journeyCard({
    journey: input.journey,
    now: input.now,
    openRide: input.openRide,
    ride,
    alightName: input.alightName ?? null,
    tableDiffMin: input.tableDiffMin ?? null,
  });
  return card !== null && HOME_MOMENTS.includes(card.moment) ? card : null;
}

interface RideLike {
  id: string;
  status: string;
  boardingObservationId: string;
  alightingObservationId: string | null;
}
interface ObservationLike {
  id: string;
  lineId: string;
  createdAt: number;
  matchStatus: string | null;
  deviationMin: number | null;
}

/** Quanto o cartão a bordo espera a descida ganhar a paragem; o "agora" de quem chama anda de minuto em minuto. */
const SETTLE_MAX_MS = 2 * 60_000;

/** O que a viagem registrada diz da Jornada depois da descida. */
export interface AfterRide {
  /** O embarque, para abrir a viagem em Registros; `null` se ela não existe mais. */
  boardingId: string | null;
  /** A linha registrada, para o selo de quem não tem plano. */
  lineId: string | null;
  /** Minutos da descida contra a tabela; `null` se ela não casou com a tabela. */
  tableDiffMin: number | null;
  /** A descida foi gravada e o app ainda procura a paragem dela: dura um instante, e o cartão a bordo espera no lugar. */
  settling: boolean;
}

export function afterRide(journey: JourneyNow | null, rides: readonly RideLike[], observations: readonly ObservationLike[], now: number): AfterRide {
  const ride = journey?.rideId ? rides.find((r) => r.id === journey.rideId) : undefined;
  const alighting = ride?.alightingObservationId ? observations.find((o) => o.id === ride.alightingObservationId) : undefined;
  const matched = alighting?.matchStatus === "auto" || alighting?.matchStatus === "manual";
  return {
    boardingId: ride?.boardingObservationId ?? null,
    lineId: observations.find((o) => o.id === ride?.boardingObservationId)?.lineId ?? null,
    tableDiffMin: matched ? alighting!.deviationMin : null,
    settling:
      journey?.state === "riding" && ride?.status === "closed" &&
      alighting?.matchStatus === null && Math.abs(now - alighting.createdAt) < SETTLE_MAX_MS,
  };
}

export type CardTarget = { kind: "trip" } | { kind: "map" } | { kind: "record"; boardingId: string };

/** O que tocar no cartão do Início abre: a tela cheia; na "A pé", o mapa (D-577); na Concluída, a viagem em Registros (D-573). */
export function cardTarget(card: JourneyCardView | null, plan: JourneyPlan | null, boardingId: string | null): CardTarget | null {
  if (card === null) return null;
  if (card.moment === "to_place") return plan !== null && plan.destinationLat !== null && plan.destinationLon !== null ? { kind: "map" } : null;
  if (card.moment === "done") return boardingId === null ? null : { kind: "record", boardingId };
  return { kind: "trip" };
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
