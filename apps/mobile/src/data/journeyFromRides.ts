/**
 * A Jornada a partir das viagens registradas (ADR-0010 §2.3, D-552, E4-1): só o toque cria Jornada. Em vez de ligar cada um
 * dos caminhos do Registrar (embarcar, descer, desfazer, editar, apagar, expirar), este conciliador olha as viagens (`ride`)
 * e mantém **uma Jornada por viagem**: viagem aberta com embarque identificado vira `riding`; a descida registrada leva a
 * `done`/`arrived`; a viagem apagada ou dispensada, a `done`/`gave_up`; a viagem que fechou sem descida, a `done`/`expired`.
 * Repetível: rodar duas vezes não cria nem muda nada. Os efeitos que a máquina devolve (armar região, amostragem, abrir
 * viagem) **não são executados**: na E4-1 não há sensor e quem registra a viagem é o toque.
 */
import { and, eq, ne } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { newJourney, reduceJourney, uuidv7, type Journey, type JourneyEvent, type JourneyCtx, type StopRef } from "@notebus/domain";
import { inTransaction } from "../db/inTransaction";
import { selectLive } from "../db/query";
import { journey, journeyEvent, observation, patternStop, ride } from "../db/schema";

type AnyDb = BaseSQLiteDatabase<"sync" | "async", any, any>;
type JourneyRow = typeof journey.$inferSelect;
type RideRow = typeof ride.$inferSelect;

/** Só toque: nada em sombra e nenhuma paragem-alvo (o `progress` é da E4-2). */
const CTX: JourneyCtx = { shadow: {}, stopDist: {} };

export interface ReconcileResult {
  /** Jornadas criadas nesta rodada. */
  created: number;
  /** Jornadas que passaram a `done` nesta rodada. */
  closed: number;
}

/** A paragem do percurso com a posição dela; `null` se o `pattern_stop` não existe (rede reimportada). */
async function stopRefOf(db: AnyDb, patternStopId: string | null): Promise<StopRef | null> {
  if (!patternStopId) return null;
  const row = (await selectLive(db, patternStop, eq(patternStop.id, patternStopId)).limit(1))[0];
  return row ? { patternStopId, position: row.position } : null;
}

async function journeyOfRow(db: AnyDb, row: JourneyRow): Promise<Journey> {
  return {
    id: row.id,
    state: row.state,
    outcome: row.outcome ?? null,
    boardStop: await stopRefOf(db, row.boardPatternStopId),
    alightStop: await stopRefOf(db, row.alightPatternStopId),
    plannedAlightStop: await stopRefOf(db, row.plannedAlightPatternStopId),
    destination: row.destinationName !== null && row.destinationLat !== null && row.destinationLon !== null ? { name: row.destinationName, lat: row.destinationLat, lon: row.destinationLon } : null,
    enteredAtMs: row.enteredAt,
    leftOriginAtMs: row.leftOriginAt,
    stopArrivedAtMs: row.stopArrivedAt,
    boardedAtMs: row.boardedAt,
    boardProvisional: row.boardProvisional,
    alightedAtMs: row.alightedAt,
    arrivedAtMs: row.arrivedAt,
    prev: row.prevJson ? (JSON.parse(row.prevJson) as Journey) : null,
  };
}

/** As colunas da Jornada (sem as comuns). */
function columnsOf(j: Journey, rideId: string, patternId: string | null) {
  return {
    state: j.state,
    outcome: j.outcome,
    patternId,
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
    rideId,
    prevJson: j.prev ? JSON.stringify(j.prev) : null,
  };
}

async function logEvent(db: AnyDb, journeyId: string, event: JourneyEvent, now: number): Promise<void> {
  await db.insert(journeyEvent).values({
    id: uuidv7(now), createdAt: now, updatedAt: now, deletedAt: null, source: "user",
    journeyId, at: event.atMs, type: event.type, payloadJson: JSON.stringify(event),
  });
}

/** Aplica os eventos em ordem, grava a Jornada e o diário; devolve a Jornada final. */
async function apply(db: AnyDb, row: JourneyRow, events: JourneyEvent[], now: number): Promise<Journey> {
  let current = await journeyOfRow(db, row);
  for (const event of events) {
    current = reduceJourney(current, event, CTX).journey; // os efeitos não se executam na E4-1
    await logEvent(db, row.id, event, now);
  }
  await db.update(journey).set({ ...columnsOf(current, row.rideId ?? "", row.patternId), updatedAt: now }).where(eq(journey.id, row.id));
  return current;
}

/** A Jornada de uma viagem aberta que ainda não tem uma ativa: nasce no embarque (`board_tap`), se o ponto já foi identificado. */
async function createFor(db: AnyDb, open: RideRow, now: number): Promise<boolean> {
  const boarding = (await selectLive(db, observation, eq(observation.id, open.boardingObservationId)).limit(1))[0];
  if (!boarding || !boarding.patternStopId) return false; // ponto ainda não identificado (ou nunca será): sem Jornada na E4-1
  const stop = await stopRefOf(db, boarding.patternStopId);
  if (!stop) return false;
  const patternId = (await selectLive(db, patternStop, eq(patternStop.id, boarding.patternStopId)).limit(1))[0]?.patternId ?? null;
  const event: JourneyEvent = { type: "board_tap", atMs: boarding.observedAt, stop };
  const first = reduceJourney(newJourney(uuidv7(boarding.observedAt), boarding.observedAt, null, null), event, CTX).journey;
  await db.insert(journey).values({ id: first.id, createdAt: now, updatedAt: now, deletedAt: null, source: "user", ...columnsOf(first, open.id, patternId) });
  await logEvent(db, first.id, event, now);
  return true;
}

/** O que a viagem diz sobre a Jornada ativa dela: os eventos a aplicar (vazio = nada mudou). */
async function eventsFor(db: AnyDb, r: RideRow | undefined): Promise<JourneyEvent[]> {
  if (!r || r.deletedAt !== null) return [{ type: "gave_up_tap", atMs: r?.deletedAt ?? r?.updatedAt ?? 0 }];
  if (r.status === "dismissed") return [{ type: "gave_up_tap", atMs: r.updatedAt }];
  if (r.status === "open") return [];
  if (!r.alightingObservationId) return [{ type: "ride_expired", atMs: r.updatedAt }]; // fechou sem descida: venceu
  const alighting = (await selectLive(db, observation, eq(observation.id, r.alightingObservationId)).limit(1))[0];
  if (!alighting) return []; // descida apagada: a viagem logo reabre ou fecha de novo, a próxima rodada vê
  const stop = await stopRefOf(db, alighting.patternStopId);
  if (!stop) return []; // descida ainda sem ponto identificado: espera a dedução
  // Provisório da E4-1: descer conclui como "chegou"; com o destino real (E4-2) a chegada vira evento próprio.
  return [{ type: "alight_tap", atMs: alighting.observedAt, stop }, { type: "place_reached", atMs: alighting.observedAt, source: "tap" }];
}

/**
 * Concilia as Jornadas com as viagens. Chamar sempre dentro de `registro.exclusive` (uma rodada por vez), depois de
 * `refreshDeductions` e de `expire`.
 */
export async function reconcileJourneys(db: AnyDb, now: number): Promise<ReconcileResult> {
  const result: ReconcileResult = { created: 0, closed: 0 };
  // 1. as Jornadas ativas seguem a viagem delas (a viagem apagada some de `selectLive`: lê-se a linha crua)
  const active = await selectLive(db, journey, ne(journey.state, "done"));
  for (const row of active) {
    if (!row.rideId) continue;
    const r = (await db.select().from(ride).where(eq(ride.id, row.rideId)).limit(1))[0];
    const events = await eventsFor(db, r);
    if (events.length === 0) continue;
    await inTransaction(db, async () => {
      if ((await apply(db, row, events, now)).state === "done") result.closed++;
    });
  }
  // 2. a viagem aberta sem Jornada ativa ganha uma
  for (const open of await selectLive(db, ride, eq(ride.status, "open"))) {
    const has = (await selectLive(db, journey, and(eq(journey.rideId, open.id), ne(journey.state, "done"))).limit(1))[0];
    if (has) continue;
    await inTransaction(db, async () => {
      if (await createFor(db, open, now)) result.created++;
    });
  }
  return result;
}
