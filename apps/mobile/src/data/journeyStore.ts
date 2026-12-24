/**
 * A Jornada entre o banco e o domínio (ADR-0010; E4-3): ler e gravar a linha, o diário dela e o que as telas leem.
 * Quem muda estado são `journeyFromRides.ts` (pela viagem registrada e pela hora) e `journeyActions.ts` (pelo toque); os dois
 * rodam dentro de `registro.exclusive`. Os efeitos da máquina não se executam aqui: quem registra a viagem é o toque.
 */
import { and, desc, eq, ne } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { reduceJourney, reducePlan, uuidv7, walkTimes, type Journey, type JourneyCtx, type JourneyEvent, type JourneyOutcome, type JourneyPlanEvent, type JourneyPlanHours, type JourneyState, type StopRef } from "@notebus/domain";
import { selectLive } from "../db/query";
import { journey, journeyEvent, patternStop, ride, walkTime } from "../db/schema";
import { parsePlan, type JourneyPlan } from "./journeyPlan";

export type AnyDb = BaseSQLiteDatabase<"sync" | "async", any, any>;
export type JourneyRow = typeof journey.$inferSelect;

/** Só toque: nada em sombra e nenhuma paragem-alvo (o `progress` é da viagem automática). */
const CTX: JourneyCtx = { shadow: {}, stopDist: {} };

/** A paragem do percurso com a posição dela; `null` se o `pattern_stop` não existe (rede reimportada). */
export async function stopRefOf(db: AnyDb, patternStopId: string | null): Promise<StopRef | null> {
  if (!patternStopId) return null;
  const row = (await selectLive(db, patternStop, eq(patternStop.id, patternStopId)).limit(1))[0];
  return row ? { patternStopId, position: row.position } : null;
}

export async function journeyOfRow(db: AnyDb, row: JourneyRow): Promise<Journey> {
  return {
    id: row.id,
    state: row.state,
    outcome: row.outcome ?? null,
    boardStop: await stopRefOf(db, row.boardPatternStopId),
    alightStop: await stopRefOf(db, row.alightPatternStopId),
    plannedAlightStop: await stopRefOf(db, row.plannedAlightPatternStopId),
    destination: row.destinationName !== null ? { name: row.destinationName, lat: row.destinationLat, lon: row.destinationLon } : null,
    enteredAtMs: row.enteredAt,
    leftOriginAtMs: row.leftOriginAt,
    stopArrivedAtMs: row.stopArrivedAt,
    boardedAtMs: row.boardedAt,
    boardProvisional: row.boardProvisional,
    alightedAtMs: row.alightedAt,
    arrivedAtMs: row.arrivedAt,
    arrivalEstimated: row.arrivalEstimated,
    prev: row.prevJson ? (JSON.parse(row.prevJson) as Journey) : null,
  };
}

/** As colunas que vêm da máquina (sem as comuns, a viagem e o plano). */
function columnsOf(j: Journey) {
  return {
    state: j.state,
    outcome: j.outcome,
    boardPatternStopId: j.boardStop?.patternStopId ?? null,
    alightPatternStopId: j.alightStop?.patternStopId ?? null,
    plannedAlightPatternStopId: j.plannedAlightStop?.patternStopId ?? null,
    destinationName: j.destination?.name ?? null,
    destinationLat: j.destination?.lat ?? null,
    destinationLon: j.destination?.lon ?? null,
    enteredAt: j.enteredAtMs,
    leftOriginAt: j.leftOriginAtMs,
    stopArrivedAt: j.stopArrivedAtMs,
    boardedAt: j.boardedAtMs,
    boardProvisional: j.boardProvisional,
    alightedAt: j.alightedAtMs,
    arrivedAt: j.arrivedAtMs,
    arrivalEstimated: j.arrivalEstimated,
    prevJson: j.prev ? JSON.stringify(j.prev) : null,
  };
}

async function logEvent(db: AnyDb, journeyId: string, event: JourneyEvent | JourneyPlanEvent, now: number, byRideId?: string): Promise<void> {
  await db.insert(journeyEvent).values({
    id: uuidv7(now), createdAt: now, updatedAt: now, deletedAt: null, source: "user",
    journeyId, at: event.atMs, type: event.type, payloadJson: JSON.stringify(byRideId === undefined ? event : { ...event, byRideId }),
  });
}

/** Cria a Jornada, com o plano (`Vou neste`) ou com a viagem que a fez nascer. */
export async function insertJourney(db: AnyDb, j: Journey, over: { rideId?: string; patternId: string | null; plan?: JourneyPlan }, now: number): Promise<void> {
  await db.insert(journey).values({
    id: j.id, createdAt: now, updatedAt: now, deletedAt: null, source: "user", ...columnsOf(j),
    rideId: over.rideId ?? null, patternId: over.patternId,
    ...(over.plan ? { tripId: over.plan.tripId, serviceDate: over.plan.serviceDate, planJson: JSON.stringify(over.plan) } : {}),
  });
}

/** Aplica os eventos do toque ou da viagem, em ordem; grava a Jornada e o diário; devolve a Jornada final. */
export async function applyEvents(db: AnyDb, row: JourneyRow, events: readonly JourneyEvent[], now: number, over: { rideId?: string } = {}): Promise<Journey> {
  let current = await journeyOfRow(db, row);
  for (const event of events) {
    current = reduceJourney(current, event, CTX).journey;
    await logEvent(db, row.id, event, now);
  }
  await db.update(journey).set({ ...columnsOf(current), ...over, updatedAt: now }).where(eq(journey.id, row.id));
  return current;
}

/** O mesmo para um evento de plano; `byRideId` anota no diário a viagem que tomou o lugar do plano. */
export async function applyPlanEvent(db: AnyDb, row: JourneyRow, event: JourneyPlanEvent, now: number, over: { rideId?: string | null; byRideId?: string } = {}): Promise<Journey> {
  const next = reducePlan(await journeyOfRow(db, row), event);
  await logEvent(db, row.id, event, now, over.byRideId);
  await db.update(journey).set({ ...columnsOf(next), ...("rideId" in over ? { rideId: over.rideId } : {}), ...(event.type === "alighting_undone" ? { closedAt: null } : {}), updatedAt: now }).where(eq(journey.id, row.id));
  return next;
}

export const activeJourneys = (db: AnyDb): Promise<JourneyRow[]> => Promise.resolve(selectLive(db, journey, ne(journey.state, "done")));

export async function hasOpenRide(db: AnyDb): Promise<boolean> {
  return (await selectLive(db, ride, eq(ride.status, "open")).limit(1)).length > 0;
}

/** Minutos a pé de uma paragem do percurso até o lugar do plano; `null` sem tempo cadastrado para ela. */
export async function walkToPlaceFrom(db: AnyDb, patternStopId: string | null, plan: JourneyPlan): Promise<number | null> {
  const stop = patternStopId === null ? undefined : (await selectLive(db, patternStop, eq(patternStop.id, patternStopId)).limit(1))[0];
  const known = stop && (await selectLive(db, walkTime, and(eq(walkTime.stopId, stop.stopId), eq(walkTime.placeId, plan.destinationPlaceId))).limit(1))[0];
  return known ? walkTimes({ min: known.minutesMin, max: known.minutesMax }).mid || null : null;
}

/** As horas que encerram a Jornada. Descer noutra paragem usa o tempo a pé dela até o lugar, se houver (senão, sem hora). */
export async function hoursOf(db: AnyDb, row: JourneyRow, plan: JourneyPlan): Promise<JourneyPlanHours> {
  const elsewhere = row.alightedAt !== null && row.alightPatternStopId !== plan.alight.patternStopId;
  const walk = elsewhere ? await walkToPlaceFrom(db, row.alightPatternStopId, plan) : plan.walkToPlaceMin;
  return { untilMs: plan.until, arriveMs: row.alightedAt === null || walk === null ? null : row.alightedAt + walk * 60_000 };
}

/** A Jornada como as telas a leem. Instantes em epoch ms. */
export interface JourneyNow {
  id: string;
  state: JourneyState;
  outcome: JourneyOutcome | null;
  /** `null` = nasceu do embarque, sem "Vou neste". */
  plan: JourneyPlan | null;
  rideId: string | null;
  boardPatternStopId: string | null;
  alightPatternStopId: string | null;
  leftOriginAt: number | null;
  /** Só com o toque em "Cheguei ao ponto" (D-568). */
  stopArrivedAt: number | null;
  boardedAt: number | null;
  alightedAt: number | null;
  arrivedAt: number | null;
  /** A chegada veio da hora prevista: a tela escreve "cerca de". */
  arrivalEstimated: boolean;
  /** A pé até o lugar: a hora prevista; `null` fora desse estado ou sem tempo a pé cadastrado. */
  arriveExpectedAt: number | null;
}

/**
 * A Jornada que as telas mostram: a aberta; sem aberta, a última, se chegou e não foi fechada. A tela é que esconde a concluída
 * 30 minutos depois do fim. Desistência, troca e vencida não aparecem.
 */
export async function loadJourney(db: AnyDb): Promise<JourneyNow | null> {
  const row = (await activeJourneys(db)).sort((a, b) => b.createdAt - a.createdAt)[0]
    ?? (await selectLive(db, journey).orderBy(desc(journey.createdAt), desc(journey.id)).limit(1))[0];
  if (!row || (row.state === "done" && (row.outcome !== "arrived" || row.closedAt !== null))) return null;
  const plan = parsePlan(row.planJson);
  return {
    id: row.id, state: row.state, outcome: row.outcome ?? null, plan, rideId: row.rideId,
    boardPatternStopId: row.boardPatternStopId, alightPatternStopId: row.alightPatternStopId,
    leftOriginAt: row.leftOriginAt, stopArrivedAt: row.stopArrivedAt, boardedAt: row.boardedAt, alightedAt: row.alightedAt, arrivedAt: row.arrivedAt,
    arrivalEstimated: row.arrivalEstimated,
    arriveExpectedAt: plan && row.state === "walking_to_place" ? (await hoursOf(db, row, plan)).arriveMs : null,
  };
}
