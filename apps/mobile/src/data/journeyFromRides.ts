/**
 * A Jornada a partir das viagens registradas (ADR-0010 §2.3, D-552; E4-3). Em vez de ligar cada um dos caminhos do Registrar
 * (embarcar, descer, desfazer, editar, apagar, expirar), este conciliador olha as viagens (`ride`) e mantém **uma Jornada por
 * viagem**: viagem aberta com embarque identificado vira `riding`; a descida registrada leva a `done`/`arrived`; a viagem apagada
 * ou dispensada, a `done`/`gave_up`; a viagem que fechou sem descida, a `done`/`expired`.
 *
 * Com o "Vou neste" (`plan_json`) a Jornada já existe antes do embarque, e muda isto:
 * - o embarque na mesma linha e percurso, antes da descida planejada, entra na Jornada aberta, ainda que seja outra viagem; noutro
 *   ônibus, o plano fecha como `replaced` e a viagem ganha a Jornada dela;
 * - descer leva a pé até o lugar, e não ao fim; noutra paragem, sem casar com a tabela e sem se saber quanto se anda dela até o
 *   lugar, conclui ali mesmo;
 * - desfazer o embarque ou a descida volta ao momento de antes, na mesma Jornada; "Não embarquei" volta ao ponto (D-577);
 * - as horas do plano encerram sozinhas, com a hora do prazo, sem gravar nada no caderno.
 * Repetível: rodar duas vezes não cria nem muda nada.
 */
import { and, desc, eq, gte, isNull, ne } from "drizzle-orm";
import { newJourney, planDeadline, reducePlan, uuidv7, type JourneyEvent, type JourneyPlanEvent, type StopRef } from "@notebus/domain";
import { inTransaction } from "../db/inTransaction";
import { selectLive } from "../db/query";
import { journey, journeyEvent, observation, patternStop, ride } from "../db/schema";
import { parsePlan, type JourneyPlan } from "./journeyPlan";
import { type AnyDb, type JourneyRow, activeJourneys, applyEvents, applyPlanEvent, hasOpenRide, hoursOf, insertJourney, journeyOfRow, stopRefOf, walkToPlaceFrom } from "./journeyStore";
import { chooseTripAlightChoice, readTripAlightChoice } from "./tripAlightChoice";

type RideRow = typeof ride.$inferSelect;

export interface ReconcileResult {
  /** Jornadas criadas nesta rodada. */
  created: number;
  /** Jornadas que passaram a `done` nesta rodada. */
  closed: number;
}

/** O embarque de uma viagem, se o ponto dele já foi identificado. */
async function boardingOf(db: AnyDb, r: RideRow) {
  const row = (await selectLive(db, observation, eq(observation.id, r.boardingObservationId)).limit(1))[0];
  const at = row?.patternStopId ? (await selectLive(db, patternStop, eq(patternStop.id, row.patternStopId)).limit(1))[0] : undefined;
  if (!row || !at) return null; // ponto ainda não identificado (ou nunca será)
  const event: JourneyEvent = { type: "board_tap", atMs: row.observedAt, stop: { patternStopId: at.id, position: at.position } };
  return { event, patternId: at.patternId, position: at.position, atMs: row.observedAt };
}

/** A Jornada de uma viagem aberta que ainda não tem uma: nasce no embarque, se o ponto já foi identificado. */
async function createFor(db: AnyDb, open: RideRow, now: number): Promise<boolean> {
  const boarding = await boardingOf(db, open);
  if (!boarding) return false;
  const born = newJourney(uuidv7(boarding.atMs), boarding.atMs, null, null);
  await insertJourney(db, born, { rideId: open.id, patternId: boarding.patternId }, now);
  const row = (await selectLive(db, journey, eq(journey.id, born.id)).limit(1))[0]!;
  await applyEvents(db, row, [boarding.event], now);
  return true;
}

/** A paragem tocada, no percurso do embarque, quando a hora dela não casou com a tabela (descida tocada muito depois, D-578). */
async function tappedStop(db: AnyDb, r: RideRow, stopId: string): Promise<StopRef | null> {
  const boarding = await boardingOf(db, r);
  if (!boarding) return null;
  const ahead = (await selectLive(db, patternStop, and(eq(patternStop.patternId, boarding.patternId), eq(patternStop.stopId, stopId))))
    .filter((s) => s.position > boarding.position)
    .sort((a, b) => a.position - b.position)[0];
  return ahead ? { patternStopId: ahead.id, position: ahead.position } : null;
}

/** O que a viagem diz sobre a Jornada a bordo dela: os eventos a aplicar (vazio = nada mudou). */
async function eventsFor(db: AnyDb, r: RideRow | undefined, plan: JourneyPlan | null): Promise<JourneyEvent[]> {
  if (!r || r.deletedAt !== null) return [{ type: "gave_up_tap", atMs: r?.deletedAt ?? r?.updatedAt ?? 0 }];
  if (r.status === "dismissed") return [{ type: "gave_up_tap", atMs: r.updatedAt }];
  if (r.status === "open") return [];
  if (!r.alightingObservationId) return [{ type: "ride_expired", atMs: r.updatedAt }]; // fechou sem descida: venceu
  const alighting = (await selectLive(db, observation, eq(observation.id, r.alightingObservationId)).limit(1))[0];
  if (!alighting) return []; // descida apagada: a viagem logo reabre ou fecha de novo, a próxima rodada vê
  let stop = await stopRefOf(db, alighting.patternStopId);
  // Sem plano não há lugar aonde ir a pé: descer conclui como "chegou" (D-552).
  let endsHere = plan === null;
  if (!stop && alighting.matchStatus !== null) {
    // A dedução já rodou e a hora não casou com a tabela: vale a paragem tocada, e a Jornada não pode ficar a bordo para sempre.
    if (plan && alighting.stopId === plan.alight.stopId) stop = { patternStopId: plan.alight.patternStopId, position: plan.alight.position };
    else {
      stop = await tappedStop(db, r, alighting.stopId);
      if (plan && !stop) return [{ type: "ride_expired", atMs: alighting.observedAt }]; // nem a paragem está no percurso
      // Noutra paragem, só segue a pé se o tempo dela até o lugar está cadastrado: o do plano é de outro ponto.
      if (plan && stop) endsHere = (await walkToPlaceFrom(db, stop.patternStopId, plan)) === null;
    }
  }
  if (!stop) return []; // descida ainda sem ponto identificado: espera a dedução
  const alight: JourneyEvent = { type: "alight_tap", atMs: alighting.observedAt, stop };
  return !endsHere ? [alight] : [alight, { type: "place_reached", atMs: alighting.observedAt, source: "tap" }];
}

const rideById = async (db: AnyDb, id: string): Promise<RideRow | undefined> => (await db.select().from(ride).where(eq(ride.id, id)).limit(1))[0];
const gone = (r: RideRow | undefined): boolean => !r || r.deletedAt !== null || r.status === "dismissed";

/** A Jornada com plano, já a bordo ou depois, segue a viagem dela. */
async function followPlanned(db: AnyDb, row: JourneyRow, plan: JourneyPlan, r: RideRow | undefined, now: number): Promise<boolean> {
  if (gone(r)) {
    // Embarque desfeito: volta ao momento de antes, se o ônibus ainda pode ser pego. "Não embarquei" volta ao ponto.
    const { patternStopId, position } = plan.board;
    const undo: JourneyPlanEvent = { type: "boarding_undone", atMs: now, boardStop: { patternStopId, position }, to: r && r.deletedAt === null ? "at_stop" : "before" };
    const deadline = planDeadline(reducePlan(await journeyOfRow(db, row), undo), await hoursOf(db, row, plan));
    if (deadline && now < deadline.atMs) {
      await applyPlanEvent(db, row, undo, now, { rideId: null });
      return false;
    }
    return (await applyEvents(db, row, await eventsFor(db, r, plan), now)).state === "done";
  }
  if (row.state === "walking_to_place") {
    if (r!.status === "open") await applyPlanEvent(db, row, { type: "alighting_undone", atMs: now }, now);
    return false;
  }
  const events = await eventsFor(db, r, plan);
  return events.length > 0 && (await applyEvents(db, row, events, now)).state === "done";
}

/** O embarque feito depois do "Vou neste" entra no plano, se for o ônibus dele. Devolve se a Jornada mudou para `done`. */
async function boardPlanned(db: AnyDb, row: JourneyRow, plan: JourneyPlan, now: number): Promise<boolean> {
  // O embarque tem de ser de depois do "Vou neste": editar um registro antigo também cria viagem (`registro.edit`).
  const r = (await db.select({ ride }).from(ride).innerJoin(observation, eq(observation.id, ride.boardingObservationId))
    .where(and(isNull(ride.deletedAt), ne(ride.status, "dismissed"), gte(ride.createdAt, row.createdAt), gte(observation.observedAt, row.createdAt)))
    .orderBy(desc(ride.createdAt), desc(ride.id)).limit(1))[0]?.ride;
  if (!r) return false;
  const boarding = await boardingOf(db, r);
  if (!boarding && r.status === "open") return false; // espera a dedução; até lá a tela mostra a viagem aberta
  if (boarding && boarding.patternId === plan.patternId && boarding.position < plan.alight.position) {
    // A descida do plano vale como escolhida (D-570), sem passar por cima de uma escolha já feita nesta viagem.
    if ((await readTripAlightChoice(db))?.rideId !== r.id) await chooseTripAlightChoice(db, r.id, plan.alight.position, now);
    return (await applyEvents(db, row, [boarding.event, ...(await eventsFor(db, r, plan))], now, { rideId: r.id })).state === "done";
  }
  await applyPlanEvent(db, row, { type: "replaced", atMs: boarding?.atMs ?? r.createdAt }, now, { byRideId: r.id });
  return true;
}

/** O embarque que trocou o plano foi desfeito: o plano volta, se nada mais está aberto e a hora dele não passou. */
async function reviveReplaced(db: AnyDb, now: number): Promise<void> {
  if ((await activeJourneys(db)).length > 0 || (await hasOpenRide(db))) return;
  const row = (await selectLive(db, journey, eq(journey.outcome, "replaced")).orderBy(desc(journey.updatedAt), desc(journey.id)).limit(1))[0];
  const plan = parsePlan(row?.planJson ?? null);
  if (!row || !plan || !row.prevJson) return;
  const last = (await selectLive(db, journeyEvent, and(eq(journeyEvent.journeyId, row.id), eq(journeyEvent.type, "replaced"))).orderBy(desc(journeyEvent.createdAt), desc(journeyEvent.id)).limit(1))[0];
  const byRideId = last?.payloadJson ? (JSON.parse(last.payloadJson) as { byRideId?: string }).byRideId : undefined;
  if (!byRideId || !gone(await rideById(db, byRideId))) return;
  const before = (await journeyOfRow(db, row)).prev!;
  const deadline = planDeadline(before, await hoursOf(db, row, plan));
  if (deadline && now >= deadline.atMs) return;
  await inTransaction(db, async () => void (await applyPlanEvent(db, row, { type: "replace_undone", atMs: now }, now)));
}

/** As horas do plano. Com viagem aberta não encerram nada: quem manda é o registro. */
async function applyDeadlines(db: AnyDb, now: number): Promise<number> {
  if (await hasOpenRide(db)) return 0;
  let closed = 0;
  for (const row of await activeJourneys(db)) {
    const plan = parsePlan(row.planJson);
    if (!plan) continue;
    const event = planDeadline(await journeyOfRow(db, row), await hoursOf(db, row, plan));
    if (!event || now < event.atMs) continue;
    await inTransaction(db, async () => void (await applyPlanEvent(db, row, event, now))); // com a hora do prazo, não a de agora
    closed++;
  }
  return closed;
}

/**
 * Concilia as Jornadas com as viagens e com a hora. Chamar sempre dentro de `registro.exclusive` (uma rodada por vez), depois de
 * `refreshDeductions` e de `expire`.
 */
export async function reconcileJourneys(db: AnyDb, now: number): Promise<ReconcileResult> {
  const result: ReconcileResult = { created: 0, closed: 0 };
  // 1. as Jornadas ativas seguem a viagem delas (a viagem apagada some de `selectLive`: lê-se a linha crua)
  for (const row of await activeJourneys(db)) {
    const plan = parsePlan(row.planJson);
    await inTransaction(db, async () => {
      if (!row.rideId) {
        if (plan && (await boardPlanned(db, row, plan, now))) result.closed++;
        return;
      }
      const r = await rideById(db, row.rideId);
      if (plan) {
        if (await followPlanned(db, row, plan, r, now)) result.closed++;
        return;
      }
      const events = await eventsFor(db, r, null);
      if (events.length > 0 && (await applyEvents(db, row, events, now)).state === "done") result.closed++;
    });
  }
  await reviveReplaced(db, now);
  // 2. a viagem aberta (havendo duas, a mais nova, como no cartão) volta para a Jornada do plano dela ou ganha uma
  const open = (await selectLive(db, ride, eq(ride.status, "open")).orderBy(desc(ride.createdAt), desc(ride.id)).limit(1))[0];
  const own = open ? await selectLive(db, journey, eq(journey.rideId, open.id)).orderBy(desc(journey.createdAt)) : [];
  if (open && own.every((j) => j.state === "done")) {
    const planned = own.find((j) => j.planJson !== null); // descida ou "Dispensar" desfeitos
    await inTransaction(db, async () => {
      if (planned) await applyPlanEvent(db, planned, { type: "alighting_undone", atMs: now }, now);
      else if (await createFor(db, open, now)) result.created++;
    });
  }
  // 3. nunca duas abertas: com uma a bordo, qualquer outra (a pé, esperando outro ônibus, descida sem paragem) fecha como trocada
  const active = await activeJourneys(db);
  if (open && active.some((j) => j.rideId === open.id)) {
    for (const row of active.filter((j) => j.rideId !== open.id)) {
      await inTransaction(db, async () => void (await applyPlanEvent(db, row, { type: "replaced", atMs: now }, now, { byRideId: open.id })));
      result.closed++;
    }
  }
  result.closed += await applyDeadlines(db, now);
  return result;
}
