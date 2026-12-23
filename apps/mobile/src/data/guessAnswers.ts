/**
 * A resposta a um palpite (D-563) e o seu Desfazer. Chamar sempre dentro de `registro.exclusive`: é a mesma fila (uma gravação
 * por vez) do registro por toque, e quem chama roda `registro.refresh()` depois, que deduz a viagem do registro novo.
 *
 * "Foi isso" grava a resposta **e** o registro numa transação só, com a hora do palpite na linha escolhida e `origin = confirmed`. O embarque entra
 * como viagem já fechada (como em D-099): conferir depois não abre "Em viagem" nem fecha a viagem em curso.
 * Nunca duplica: se já há registro perto da hora, ou não há viagem onde a descida caiba, só a resposta é gravada.
 */
import { checkRide, modeFor, uuidv7 } from "@notebus/domain";
import { eq } from "drizzle-orm";
import type { AnyDb } from "./autoTrip";
import type { GuessRow } from "./autoTripGuesses";
import { type GuessChoice, PAIR_WINDOW_MS, type PendingGuess, apart, rideForAlight } from "./guessReview";
import { gpsColumns } from "./recordFix";
import { matchNetworkOf } from "./records";
import { type ObservationRow, type RideRow, rideMinutes } from "./registro";
import { resolveBoarding } from "./rideView";
import type { ScheduleSnapshot } from "./schedule";
import { inTransaction } from "../db/inTransaction";
import { selectLive } from "../db/query";
import { observation, ride, shadowGuess } from "../db/schema";

export interface StopChoice {
  position: number;
  stopId: string;
  name: string;
}
export type GuessAnswer =
  | { answer: "yes"; choice: GuessChoice }
  | { answer: "no" }
  /** `stop` nulo: não há viagem no caderno para mostrar as paragens dela. */
  | { answer: "other_stop"; choice: GuessChoice; stop: StopChoice | null };

export interface AnswerToken {
  guess: GuessRow;
  observationId: string | null;
  /** O `ride` criado pelo embarque confirmado. */
  createdRideId: string | null;
  /** O `ride` como estava antes de a descida entrar nele. */
  rideBefore: RideRow | null;
}
export interface AnswerResult {
  token: AnswerToken;
  /** `already`: já havia registro perto; `no_ride`: a descida não tem viagem onde caiba. */
  outcome: "recorded" | "already" | "no_ride" | "nothing_to_record";
  /** Só na descida gravada. */
  minutes: number | null;
}

/** A passagem do embarque dentro do percurso e as paragens que vêm depois dela. */
function ahead(boarding: ObservationRow, data: ScheduleSnapshot) {
  const start = resolveBoarding(boarding, matchNetworkOf(data));
  const stops = start ? (data.patterns.find((p) => p.id === start.patternId)?.stops ?? []) : [];
  return start ? { start, stops: stops.filter((s) => s.position > start.position).sort((a, b) => a.position - b.position) } : null;
}

/** "Desci em outra": as paragens depois do embarque, sem a do palpite; `null` sem viagem no caderno. */
export function otherStops(
  rides: readonly RideRow[],
  observations: readonly ObservationRow[],
  data: ScheduleSnapshot,
  choice: GuessChoice,
): StopChoice[] | null {
  const found = rideForAlight(rides, observations, choice.lineId, choice.at);
  const way = found ? ahead(found.boarding, data) : null;
  if (!way) return null;
  return way.stops.filter((s) => s.stopId !== choice.stopId).map((s) => ({ position: s.position, stopId: s.stopId, name: data.stopNames.get(s.stopId) ?? "" }));
}

/** Grava a resposta; `null` se o palpite já foi respondido ou não existe (toque repetido). */
export async function answerGuess(db: AnyDb, data: ScheduleSnapshot, asked: Pick<PendingGuess, "id" | "kind">, given: GuessAnswer, now: number): Promise<AnswerResult | null> {
  const guess = (await selectLive(db, shadowGuess, eq(shadowGuess.id, asked.id)).limit(1))[0] as GuessRow | undefined;
  if (!guess || guess.answer !== null) return null;
  const token: AnswerToken = { guess, observationId: null, createdRideId: null, rideBefore: null };
  let outcome: AnswerResult["outcome"] = "nothing_to_record";
  let minutes: number | null = null;
  let write = async (): Promise<void> => {};

  if (given.answer !== "no") {
    const { choice } = given;
    const { at } = choice;
    const guesses: GuessRow[] = await selectLive(db, shadowGuess);
    const observations: ObservationRow[] = await selectLive(db, observation);
    const kind = asked.kind === "board" ? "boarded" : "alighted";
    // No embarque vale qualquer linha: sem descida no meio é o mesmo embarque, e o do caderno foi você que gravou.
    const near = observations.some(
      (o) => o.kind === kind && (kind === "boarded" || o.lineId === choice.lineId) && Math.abs(o.observedAt - at) <= PAIR_WINDOW_MS && !apart(asked.kind, o.observedAt, at, guesses, observations),
    );
    const mode = modeFor({ memory: false, observedAt: at, recordedAt: now });
    const insert = (id: string, rideId: string, stopId: string) =>
      db.insert(observation).values({
        id, createdAt: now, updatedAt: now, source: "user",
        stopId, lineId: choice.lineId, observedAt: at, observedEndAt: null, kind, mode, rideId, recordedAt: now,
        ...gpsColumns("later", null),
        origin: "confirmed",
      });
    if (near) outcome = "already";
    else if (kind === "boarded") {
      const observationId = uuidv7(now), rideId = uuidv7(now);
      Object.assign(token, { observationId, createdRideId: rideId });
      outcome = "recorded";
      write = async () => {
        await db.insert(ride).values({ id: rideId, createdAt: now, updatedAt: now, source: "user", boardingObservationId: observationId, alightingObservationId: null, tripId: null, status: "closed" });
        await insert(observationId, rideId, choice.stopId);
      };
    } else {
      outcome = "no_ride";
      const found = rideForAlight(await selectLive(db, ride), observations, choice.lineId, at);
      const way = found ? ahead(found.boarding, data) : null;
      const stop = given.answer === "other_stop" ? given.stop : way?.stops.find((s) => s.stopId === choice.stopId);
      if (found && way && stop && checkRide({ ...way.start, observedAt: found.boarding.observedAt }, { patternId: way.start.patternId, position: stop.position, observedAt: at }) === null) {
        const observationId = uuidv7(now);
        Object.assign(token, { observationId, rideBefore: found.ride });
        outcome = "recorded";
        minutes = rideMinutes(found.boarding.observedAt, at);
        write = async () => {
          await insert(observationId, found.ride.id, stop.stopId);
          await db.update(ride).set({ alightingObservationId: observationId, status: "closed", updatedAt: now }).where(eq(ride.id, found.ride.id));
        };
      }
    }
  }

  await inTransaction(db, async () => {
    await write();
    await db
      .update(shadowGuess)
      .set({ answer: given.answer, answeredAt: now, updatedAt: now, ...(given.answer === "no" ? {} : { patternStopId: given.choice.patternStopId }) })
      .where(eq(shadowGuess.id, guess.id));
  });
  return { token, outcome, minutes };
}

/** Desfazer: o palpite volta para conferir e o registro que a resposta criou sai do caderno. */
export async function undoAnswer(db: AnyDb, { guess, observationId, createdRideId, rideBefore }: AnswerToken, now: number): Promise<void> {
  await inTransaction(db, async () => {
    if (createdRideId) {
      const created = (await selectLive(db, ride, eq(ride.id, createdRideId)).limit(1))[0] as RideRow | undefined;
      // A viagem ganhou descida no meio tempo: apagar só o embarque deixaria a descida solta.
      if (created?.alightingObservationId) throw new Error("a viagem já tem descida");
      await db.update(ride).set({ deletedAt: now, updatedAt: now }).where(eq(ride.id, createdRideId));
    }
    if (observationId) await db.update(observation).set({ deletedAt: now, updatedAt: now }).where(eq(observation.id, observationId));
    if (rideBefore) await db.update(ride).set({ alightingObservationId: null, status: rideBefore.status, updatedAt: now }).where(eq(ride.id, rideBefore.id));
    await db.update(shadowGuess).set({ answer: null, answeredAt: null, patternStopId: guess.patternStopId, updatedAt: now }).where(eq(shadowGuess.id, guess.id));
  });
}
