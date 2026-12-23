/**
 * Os toques da Jornada que não são registro (E4-3, D-564 a D-573): "Vou neste", "Saí agora", "Cheguei ao ponto", "Perdi",
 * "Cancelar", "Cheguei" e "Fechar". Nenhum grava no caderno (`observation`, `ride`, `stop_visit`): "Registrar embarque" e "Desci
 * aqui" continuam sendo o `board` e o `alight` do registro, e quem liga a viagem à Jornada é o conciliador.
 * Chamar sempre dentro de `registro.exclusive`. Toque atrasado, numa Jornada que já mudou, devolve `false` e não faz nada.
 */
import { eq } from "drizzle-orm";
import { newJourney, uuidv7, type JourneyEvent, type JourneyState } from "@notebus/domain";
import { inTransaction } from "../db/inTransaction";
import { selectLive } from "../db/query";
import { journey } from "../db/schema";
import type { JourneyPlan } from "./journeyPlan";
import { type AnyDb, activeJourneys, applyEvents, applyPlanEvent, hasOpenRide, insertJourney, stopRefOf } from "./journeyStore";

const BEFORE_BUS: readonly JourneyState[] = ["planned", "walking_to_stop", "at_stop"];

/** "Vou neste": começa a Jornada com a fotografia do plano; a que estiver aberta fecha como trocada. Com viagem aberta, não começa. */
export function startJourney(db: AnyDb, plan: JourneyPlan, now: number): Promise<boolean> {
  return inTransaction(db, async () => {
    if (await hasOpenRide(db)) return false;
    const active = await activeJourneys(db);
    // O segundo toque no mesmo ônibus não recomeça nada (toque duplo).
    if (active.some((r) => BEFORE_BUS.includes(r.state) && r.tripId === plan.tripId && r.serviceDate === plan.serviceDate && r.boardPatternStopId === plan.board.patternStopId && r.plannedAlightPatternStopId === plan.alight.patternStopId && r.destinationName === plan.destinationName)) return true;
    for (const row of active) await applyPlanEvent(db, row, { type: "replaced", atMs: now }, now);
    const { destinationName: name, destinationLat: lat, destinationLon: lon } = plan;
    const ref = async (s: JourneyPlan["board"]) => (await stopRefOf(db, s.patternStopId)) ?? { patternStopId: s.patternStopId, position: s.position };
    await insertJourney(db, newJourney(uuidv7(now), now, await ref(plan.board), await ref(plan.alight), { name, lat, lon }), { patternId: plan.patternId, plan }, now);
    return true;
  });
}

function act(db: AnyDb, id: string, from: readonly JourneyState[], events: readonly JourneyEvent[], now: number): Promise<boolean> {
  return inTransaction(db, async () => {
    const row = (await selectLive(db, journey, eq(journey.id, id)).limit(1))[0];
    // Com viagem aberta, quem manda é o registro, mesmo que a dedução ainda não a tenha ligado à Jornada.
    if (!row || !from.includes(row.state) || (await hasOpenRide(db))) return false;
    await applyEvents(db, row, events, now);
    return true;
  });
}

/** "Saí agora". */
export const leaveNow = (db: AnyDb, id: string, now: number) => act(db, id, ["planned"], [{ type: "leave", atMs: now, source: "tap" }], now);

/** "Cheguei ao ponto": a hora fica só na Jornada; `stop_visit` não é gravada por enquanto (D-568, D-573). */
export const reachedStop = (db: AnyDb, id: string, plan: JourneyPlan, now: number) =>
  act(db, id, ["planned", "walking_to_stop"], [{ type: "stop_reached", atMs: now, stop: { patternStopId: plan.board.patternStopId, position: plan.board.position }, source: "tap" }], now);

/** "Perdi": anota no diário e encerra; a tela abre os Atalhos do mesmo destino. */
export const missedBus = (db: AnyDb, id: string, now: number) =>
  act(db, id, ["walking_to_stop", "at_stop"], [{ type: "missed_tap", atMs: now }, { type: "gave_up_tap", atMs: now }], now);

/** "Cancelar". */
export const cancelJourney = (db: AnyDb, id: string, now: number) => act(db, id, BEFORE_BUS, [{ type: "gave_up_tap", atMs: now }], now);

/** "Cheguei", a pé até o lugar: a hora é medida. */
export const arrivedAtPlace = (db: AnyDb, id: string, now: number) => act(db, id, ["walking_to_place"], [{ type: "place_reached", atMs: now, source: "tap" }], now);

/** "Fechar" da Concluída. */
export async function closeSummary(db: AnyDb, id: string, now: number): Promise<boolean> {
  const row = (await selectLive(db, journey, eq(journey.id, id)).limit(1))[0];
  if (!row || row.state !== "done" || row.closedAt !== null) return false;
  await db.update(journey).set({ closedAt: now, updatedAt: now }).where(eq(journey.id, id));
  return true;
}
