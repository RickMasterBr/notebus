/// <reference types="node" />
// Aceite do contrato v1-e4-16 (D-573, D-575, D-578): com o "Vou neste", descer noutra paragem não faz o cartão sumir, e a pílula
// depois de "Ainda não sei". Escrito pela coordenação; o worker não o altera. Dados inventados (D-091): quinta 08/10/2026, L1 das
// 08:10: Arrabalde 08:12, Largo Um (posição 4) 08:33, Campus (posição 5, a descida do plano) 08:44, 4 min a pé do Campus à Facul.
import { type BusCandidate, gotoCards } from "@notebus/domain";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { selectLive } from "../db/query";
import { journey as journeyTable, observation, place, ride, stopVisit } from "../db/schema";
import { schedulerFixture } from "../notifications/schedulerFixture";
import { buildAlightList } from "./alightList";
import { alightRecordTime } from "./alightTime";
import { buildGotoInput } from "./gotoData";
import { afterRide, cardTarget, homeJourneyCard } from "./homeJourney";
import { arrivedAtPlace, closeSummary, leaveNow, reachedStop, startJourney } from "./journeyActions";
import { reconcileJourneys } from "./journeyFromRides";
import { planFromCandidate } from "./journeyPlan";
import { type JourneyPillViewInput, journeyPillView } from "./journeyPillView";
import { journeyStops } from "./journeyStops";
import { loadJourney } from "./journeyStore";
import { matchNetworkOf } from "./records";
import { THURSDAY, lineId, lisbon, stopId, tripIdOf } from "./registroFixture";
import { boardingOf, buildTripCard, serviceMinuteOn } from "./rideView";
import { tripPillView } from "./tripPillView";
import { tripSummary } from "./tripSummary";

const MIN = 60_000;
const at = (hhmm: string, ss = "00") => lisbon(THURSDAY, hhmm, ss);

/** A bordo da viagem das 08:10, com ou sem "Vou neste"; `walk` = minutos a pé cadastrados do Largo Um até a Facul. */
async function onBoard(opts: { plan?: boolean; walk?: number } = {}) {
  const f = await schedulerFixture();
  await f.db.update(place).set({ lat: 39.7341, lon: -8.8207 }).where(eq(place.id, f.faculId));
  const places = await f.db.select().from(place);
  const input = (await buildGotoInput(f.routeId, at("07:50"), f.data, f.db))!;
  const bus = gotoCards(input).find((c): c is BusCandidate => c.kind === "bus" && c.tripId === tripIdOf("1", "0810"))!;
  const plan = planFromCandidate(bus, input, f.data, places.find((p) => p.id === f.casaId)!, places.find((p) => p.id === f.faculId)!)!;
  if (opts.walk !== undefined) await f.placesRepo.setWalkTime(stopId("C"), f.faculId, { minutesMin: opts.walk, minutesMax: null }, at("07:50"));
  if (opts.plan !== false) {
    await startJourney(f.db, plan, at("07:50"));
    const id = (await loadJourney(f.db))!.id;
    await leaveNow(f.db, id, at("08:03"));
    await reachedStop(f.db, id, plan, at("08:09"));
  }
  const sync = async (when: number) => {
    await f.registro.refreshDeductions(when);
    return reconcileJourneys(f.db, when);
  };
  const { rideId } = await f.registro.board({ stopId: stopId("A"), lineId: lineId("1"), at: at("08:12", "30") });
  await sync(at("08:13"));
  /** "Desci aqui" como o app faz: a hora do toque e o modo de `alightRecordTime`. */
  const down = async (when: number, position = 4, stop: "K" | "C" = "C") => {
    const { observedAt, mode } = alightRecordTime({ expectedMinute: position === 4 ? 513 : 524, nowMinute: serviceMinuteOn(THURSDAY, when), now: when, tripOpen: true });
    const result = await f.registro.alight({ rideId, stopId: stopId(stop), patternId: plan.patternId, position, at: when, observedAt, mode });
    if (!result.ok) throw new Error("descida recusada");
    return result.token;
  };
  const seen = async (when: number) => {
    const journey = await loadJourney(f.db);
    const { rides, observations } = await f.registro.load();
    const after = afterRide(journey, rides, observations, when);
    const card = homeJourneyCard({ journey, now: when, openRide: rides.some((r) => r.status === "open"), tableDiffMin: after.tableDiffMin });
    return { journey, after, card, target: cardTarget(card, journey?.plan ?? null, after.boardingId) };
  };
  const film = async (from: string, minutes: number): Promise<string[]> => {
    const out: string[] = [];
    for (let i = 0; i <= minutes; i++) {
      const when = at(from) + i * MIN;
      await sync(when);
      const { card } = await seen(when);
      const text = card ? `${card.moment} ${card.phrase}` : "nada";
      if (out[out.length - 1]?.slice(6) !== text) out.push(`${new Date(when + 60 * MIN).toISOString().slice(11, 16)} ${text}`);
    }
    return out;
  };
  const book = async () => ({ observations: await f.db.select().from(observation), rides: await f.db.select().from(ride), visits: await f.db.select().from(stopVisit) });
  const rows = () => selectLive(f.db, journeyTable);
  const statusOf = async (id: string) => (await f.registro.load()).observations.find((o) => o.id === id)!.matchStatus;
  return { ...f, rideId, plan, sync, down, seen, film, book, rows, statusOf };
}

describe("com o Vou neste, descer noutra paragem mais de 15 minutos fora da tabela", () => {
  it("mostra a Concluída na hora, só com o tempo no ônibus, e some 30 minutos depois", async () => {
    const s = await onBoard();
    const { observationId } = await s.down(at("09:05"));
    expect(await s.film("09:05", 40)).toEqual(["09:05 done Chegou às 09:05.", "09:35 nada"]);
    expect(await s.statusOf(observationId)).toBe("orphan");
    const { card, target, journey, after } = await s.seen(at("09:06"));
    expect(journey).toMatchObject({ state: "done", outcome: "arrived", alightedAt: at("09:05"), arrivedAt: at("09:05"), arrivalEstimated: false });
    expect(card).toMatchObject({ title: "Concluída", summary: { headline: "53 min no ônibus", table: null, approximate: false } });
    // Os toques de antes do ônibus existem, mas "porta a porta" pediria a chegada ao lugar, que não se sabe.
    expect(card!.summary!.legs.map((l) => l.kind)).toEqual(["bus"]);
    expect(card!.a11y).not.toMatch(/porta a porta|a pé|esperando/);
    expect(card!.buttons.map((b) => b.label)).toEqual(["Fechar"]);
    expect(target).toEqual({ kind: "record", boardingId: after.boardingId });
    expect(s.data.patternStopById.get(journey!.alightPatternStopId!)!.position).toBe(4);
    expect(await closeSummary(s.db, journey!.id, at("09:07"))).toBe(true);
    expect((await s.seen(at("09:07"))).card).toBeNull();
  });

  it("com o tempo a pé dessa paragem cadastrado, segue a pé com ele, e nunca com o da paragem do plano", async () => {
    const s = await onBoard({ walk: 9 });
    await s.down(at("09:05"));
    expect(await s.film("09:05", 45)).toEqual(["09:05 to_place Você deve chegar às 09:14.", "09:14 done Chegou por volta das 09:14.", "09:44 nada"]);
    const { card } = await s.seen(at("09:15"));
    expect(card!.summary!.legs.map((l) => [l.kind, l.minutes])).toEqual([["walk_to_stop", 6], ["wait", 3], ["bus", 53], ["walk_to_place", 9]]);
  });

  it("na paragem do plano nada muda: a pé, com o tempo do plano", async () => {
    const s = await onBoard();
    await s.down(at("09:14"), 5, "K");
    await s.sync(at("09:14", "10"));
    expect((await s.seen(at("09:14", "10"))).card).toMatchObject({ moment: "to_place", phrase: "Você deve chegar às 09:18." });
  });

  it("até 15 minutos continua como era: a pé sem hora inventada, e Cheguei mede o porta a porta", async () => {
    const s = await onBoard();
    const { observationId } = await s.down(at("08:46"));
    await s.sync(at("08:46", "10"));
    expect(await s.statusOf(observationId)).toBe("auto");
    const walking = await s.seen(at("08:46", "10"));
    expect(walking.card).toMatchObject({ moment: "to_place", phrase: "A pé até Facul." });
    expect(await arrivedAtPlace(s.db, walking.journey!.id, at("08:58"))).toBe(true);
    expect((await s.seen(at("08:58"))).card!.summary).toMatchObject({ headline: "55 min porta a porta" });
  });
});

describe("a Jornada nunca fica presa a bordo", () => {
  it("antes de a dedução rodar ela espera; paragem que não é do percurso encerra sem Concluída", async () => {
    for (const plan of [true, false]) {
      const s = await onBoard({ plan });
      const { observationId } = await s.down(at("09:05"));
      expect(await s.statusOf(observationId)).toBeNull();
      await reconcileJourneys(s.db, at("09:05", "05"));
      expect((await s.rows())[0]!.state).toBe("riding");
    }
    const s = await onBoard();
    const { observationId } = await s.down(at("09:05"));
    await s.db.update(observation).set({ stopId: stopId("X"), matchStatus: "orphan" }).where(eq(observation.id, observationId));
    await reconcileJourneys(s.db, at("09:05", "10"));
    expect((await s.rows())[0]).toMatchObject({ state: "done", outcome: "expired", arrivedAt: null });
  });

  it("Desfazer volta a bordo na mesma Jornada, também depois de Fechar, e descer no lugar certo segue a pé", async () => {
    for (const [walk, close] of [[undefined, false], [undefined, true], [9, false]] as const) {
      const s = await onBoard(walk === undefined ? {} : { walk });
      const token = await s.down(at("09:05"));
      await s.sync(at("09:05", "10"));
      const { journey } = await s.seen(at("09:05", "10"));
      if (close) await closeSummary(s.db, journey!.id, at("09:05", "20"));
      await s.registro.undoAlight(token, at("09:05", "30"));
      await s.sync(at("09:05", "40"));
      expect(await s.rows()).toHaveLength(1);
      expect((await s.seen(at("09:05", "40"))).journey).toMatchObject({ id: journey!.id, state: "riding", plan: s.plan, alightedAt: null, arrivedAt: null });
      await s.down(at("09:14"), 5, "K");
      await s.sync(at("09:14", "10"));
      expect((await s.seen(at("09:14", "10"))).card).toMatchObject({ moment: "to_place", phrase: "Você deve chegar às 09:18." });
    }
  });
});

describe("o caderno fica igual", () => {
  it("a Jornada não toca em registro, viagem nem visita, e o resultado é o de quem não usou o Vou neste", async () => {
    const results: unknown[] = [];
    for (const opts of [{}, { walk: 9 }, { plan: false }]) {
      const s = await onBoard(opts);
      await s.down(at("09:05"));
      await s.registro.refreshDeductions(at("09:05", "10"));
      const before = await s.book();
      await reconcileJourneys(s.db, at("09:05", "10"));
      await s.film("09:05", 45);
      const after = await s.book();
      expect(after).toEqual(before);
      // Os ids são sorteados: trocados pela ordem em que aparecem, os três cadernos têm de ser iguais campo a campo.
      const ids = [...after.observations, ...after.rides].map((r) => r.id);
      results.push(JSON.parse(ids.reduce((text, id, i) => text.split(id).join(`#${i}`), JSON.stringify(after))));
      expect(after.observations.find((o) => o.kind === "alighted")).toMatchObject({ stopId: stopId("C"), observedAt: at("09:05"), mode: "later", matchStatus: "orphan" });
    }
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
  });
});

describe("a pílula depois de Ainda não sei", () => {
  /** O que a pílula mostra em Registros às 08:20, com a descida escolhida na posição pedida (`null` = Ainda não sei). */
  async function pillAt(position: number | null) {
    const s = await onBoard();
    const now = at("08:20");
    const { rides, observations } = await s.registro.load();
    const card = buildTripCard(s.rideId, boardingOf(rides[0]!, observations)!, s.data, matchNetworkOf(s.data), [], now)!;
    const { rows } = buildAlightList(card, s.data, now, position);
    const stops = journeyStops({ rows, board: { position: card.trip!.boardPosition, name: "", time: "" }, chosenPosition: position, nowMinute: serviceMinuteOn(THURSDAY, now) });
    const common = { kind: "records" as const, keyboardOpen: false, sheetOpen: false, userCollapsed: false, progress: 0.3, line: card.line };
    const today = tripPillView({ ...common, hasTrip: true, summary: tripSummary(card, s.data, position, now) });
    const input: JourneyPillViewInput = { ...common, journey: await loadJourney(s.db), now, openRide: true, ride: { lineCode: "1", stops } };
    return { today, input, view: journeyPillView(today, input) };
  }

  it("volta a ser a pílula de antes da Jornada, com a próxima paragem", async () => {
    const { today, view, input } = await pillAt(null);
    expect(view).toBe(today);
    expect(view).toMatchObject({ line1: "A bordo", line2: "próxima: Estádio Fictício" });
    expect(journeyPillView(null, input)?.line1).toBe("A bordo"); // sem o cartão da viagem pronto, a pílula não some
    for (const over of [{ kind: "home" as const }, { kind: "trip" as const }, { keyboardOpen: true }]) expect(journeyPillView(today, { ...input, ...over })).toBeNull();
  });

  it("com a descida escolhida, continua a da Jornada", async () => {
    const { today, view } = await pillAt(5);
    expect(view).not.toBe(today);
    expect(view).toMatchObject({ line2: null, wrap: true });
    expect(view!.line1).toMatch(/^Campus Exemplo ~?08:4\d$/);
  });
});
