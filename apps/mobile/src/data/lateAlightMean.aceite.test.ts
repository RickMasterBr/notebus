/// <reference types="node" />
// Aceite do v1-e4-15b (D-578, D-579), com banco. Escrito pela coordenação; o worker não o altera. Dados inventados (D-091).
// Quinta 08/10/2026, L1: Arrabalde às 08:12, Campus às 08:44 pela tabela. Embarque às 08:12:30, então a descida no Campus
// é esperada às 08:44:30. A descida tocada às 08:52 fica no caderno e não ensina horário; tudo se confere na quinta seguinte.
import { createHash } from "node:crypto";
import { type BusCandidate, gotoCards, planDepartures, serializeBackup } from "@notebus/domain";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { importBackup, readBackupInput } from "../db/backup";
import { observation, place } from "../db/schema";
import { alarmPlanInput } from "../notifications/planInput";
import { schedulerFixture } from "../notifications/schedulerFixture";
import { alightRecordTime } from "./alightTime";
import { buildAhead } from "./ahead";
import { prepareImport } from "./backupFlow";
import { boardChoices } from "./boardChoices";
import { buildGotoInput, buildGotoInputFromSources } from "./gotoData";
import { afterRide, homeJourneyCard } from "./homeJourney";
import { arrivedAtPlace, closeSummary, leaveNow, reachedStop, startJourney } from "./journeyActions";
import { reconcileJourneys } from "./journeyFromRides";
import { journeyFullRuler } from "./journeyFullRuler";
import { planFromCandidate } from "./journeyPlan";
import { loadJourney } from "./journeyStore";
import { matchNetworkOf, passageRecords } from "./records";
import { buildRecordsScreen } from "./recordsScreen";
import type { ObservationRow } from "./registro";
import { THURSDAY, type Fixture, fixture, lineId, lisbon, stopId, tripIdOf } from "./registroFixture";
import { buildAlightRows, buildTripCard, serviceMinuteOn } from "./rideView";
import { buildStopCard } from "./stopCard";
import { buildStopDay } from "./stopDay";
import { buildWhy } from "./whyView";
import { option, route, walkTime } from "../db/schema";

const NEXT = "2026-10-15";
const at = (hhmm: string, ss = "00") => lisbon(THURSDAY, hhmm, ss);
const next = (hhmm: string) => lisbon(NEXT, hhmm);
const T0810 = tripIdOf("1", "0810");
const T0840 = tripIdOf("1", "0840");
const weekday = { date: NEXT, dayType: "weekday" as const };

type Sched = Awaited<ReturnType<typeof schedulerFixture>>;

/** Toca "Desci aqui" (no Campus, posição 5, se nada for dito) com a viagem aberta, pela mesma conta da tela (`useAlightHere`). */
async function tapAlight(f: Fixture, rideId: string, when: number, position = 5) {
  const { rides, observations } = await f.registro.load();
  const ride = rides.find((r) => r.id === rideId)!;
  const boarding = observations.find((o) => o.id === ride.boardingObservationId)!;
  const card = buildTripCard(rideId, boarding, f.data, matchNetworkOf(f.data), [], when)!;
  const row = buildAlightRows(card, f.data, when).find((r) => r.position === position)!;
  const time = alightRecordTime({ expectedMinute: row.minute, nowMinute: serviceMinuteOn(card.trip!.serviceDate, when), tripOpen: true, now: when });
  const result = await f.registro.alight({ rideId, stopId: row.stopId, patternId: card.trip!.patternId, position: row.position, at: when, ...time });
  if (!result.ok) throw new Error(result.problem);
  await f.registro.refreshDeductions(when);
  return result.token;
}

async function rideWithAlight(when: number) {
  const f = await schedulerFixture();
  const board = await f.registro.board({ stopId: stopId("A"), lineId: lineId("1"), at: at("08:12", "30") });
  await f.registro.refreshDeductions(at("08:13"));
  const token = await tapAlight(f, board.rideId, when);
  const { observations, rides } = await f.registro.load();
  return { f, token, observations, rides, row: observations.find((o) => o.id === token.observationId)! };
}

/** Tudo o que o app calcula com os registros, uma semana depois. Uma chave por lugar que mostra ou usa horário aprendido. */
async function everything(f: Sched, observations: readonly ObservationRow[]) {
  const { data, db } = f;
  const { rides } = await f.registro.load();
  const records = passageRecords(observations, data);
  const [routes, options, walkTimes, places] = [await db.select().from(route), await db.select().from(option), await db.select().from(walkTime), await db.select().from(place)];
  const input = buildGotoInputFromSources({ route: routes[0]!, options, walkTimes, observations, rides, schedule: data }, next("07:50"))!;
  const cards = gotoCards(input);
  const bus = cards.find((c): c is BusCandidate => c.kind === "bus" && c.tripId === T0840)!;
  const named = (name: string) => places.find((p) => p.name === name)!;
  // Embarque fora da janela (−7 min): o cartão usa a hora aprendida do destino, não o atraso de hoje.
  const odd = { stopId: stopId("A"), lineId: lineId("1"), observedAt: next("08:05"), observedEndAt: null, kind: "boarded" as const, mode: "live" as const };
  return {
    ponto: buildStopCard(stopId("K"), data, next("08:00"), records),
    diaDoPonto: buildStopDay(stopId("K"), data, next("08:00"), "weekday", records),
    daquiParaAFrente: buildAhead(T0810, 2, data, { learning: { records, now: next("08:00"), serviceDay: weekday } }),
    porQue: buildWhy({ tripId: T0810, position: 5, data, records, now: next("08:00"), serviceDay: weekday }),
    registrar: boardChoices(stopId("K"), data, records, next("08:40")),
    emViagem: buildTripCard("r", odd, data, matchNetworkOf(data), records, next("08:06"))!.eta,
    irPara: cards,
    duracao: input.busOptions.map((o) => o.rideMinutes),
    vouNeste: planFromCandidate(bus, input, data, named("Casa"), named("Facul")),
  };
}

/** O aviso de saída lê do banco: a viagem das 08:40, que aprende com o percurso todo. */
async function departures(f: Sched) {
  const { options, dayData } = await alarmPlanInput(f.db, f.data, next("06:00"));
  const alarm = { ...f.newAlarm({ anchorTripId: T0840, anchorBaseMinute: 522 }), id: "aviso" };
  return planDepartures({ alarms: [alarm], options, now: next("06:00"), dayData }).departures.map((d) => [d.serviceDate, d.leaveAt, d.beAtStop, d.busTime]);
}

describe("a descida tocada mais de 5 minutos depois (D-579)", () => {
  it("fica no caderno com a hora do toque, casada, visível e com a duração", async () => {
    const { f, row, rides, observations } = await rideWithAlight(at("08:52"));
    expect([row.observedAt, row.mode, row.matchStatus, row.tripId, row.gpsLat]).toEqual([at("08:52"), "later", "auto", T0810, null]);
    expect(rides[0]).toMatchObject({ status: "closed", tripId: T0810, alightingObservationId: row.id });
    const screen = JSON.stringify(buildRecordsScreen({ observations, rides, snapshot: f.data, now: at("12:00"), lineFilter: null, expandedWeeks: new Set() }));
    expect(screen).toContain("08:52");
    expect(passageRecords(observations, f.data)).toHaveLength(2); // continua ligada à passagem; só a conta a ignora
  });

  it("nenhum lugar do app muda por causa dela; a mesma descida ao vivo mudaria todos", async () => {
    const { f, row, observations } = await rideWithAlight(at("08:52"));
    const without = await everything(f, observations.filter((o) => o.id !== row.id));
    expect(await everything(f, observations)).toEqual(without);
    const live = await everything(f, observations.map((o) => (o.id === row.id ? { ...o, mode: "live" as const } : o)));
    for (const key of Object.keys(without) as (keyof typeof without)[]) expect(live[key], key).not.toEqual(without[key]);
  });

  it("os avisos de saída também não", async () => {
    const { f, row } = await rideWithAlight(at("08:52"));
    const withLate = await departures(f);
    expect(withLate.length).toBeGreaterThan(0);
    await f.db.update(observation).set({ mode: "live" }).where(eq(observation.id, row.id));
    expect(await departures(f)).not.toEqual(withLate);
    await f.db.update(observation).set({ deletedAt: at("09:00") }).where(eq(observation.id, row.id));
    expect(await departures(f)).toEqual(withLate);
  });

  it("a Régua não a desenha entre as passagens deste ônibus", async () => {
    const { f } = await rideWithAlight(at("08:52"));
    const { vouNeste: plan } = await everything(f, (await f.registro.load()).observations);
    await startJourney(f.db, plan!, next("07:50"));
    const journey = (await loadJourney(f.db))!;
    const records = passageRecords((await f.registro.load()).observations, f.data)
      .map((r) => ({ ...r, tripId: plan!.tripId, position: plan!.board.position, deviation: 1 }));
    const dots = (list: typeof records) => journeyFullRuler({ journey, moment: "planned", now: next("07:55"), records: list })!.ruler.full!.records.length;
    expect([records.length, dots(records), dots(records.map((r) => ({ ...r, lateTap: false })))]).toEqual([2, 1, 2]);
  });

  it("exportar e importar dá o mesmo resultado", async () => {
    const { f, observations } = await rideWithAlight(at("08:52"));
    const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
    const text = await serializeBackup(await readBackupInput(f.raw, { now: next("06:00"), appVersion: "1.0.0" }), sha);
    const other = await fixture();
    const preview = await prepareImport(other.raw, text, sha);
    if (!preview.ok) throw new Error(preview.problem);
    const backups = { create: async () => {}, restore: async () => {}, list: async () => [], remove: async () => {} };
    await other.registro.exclusive(() => importBackup(other.raw, preview.file, { backups, now: next("06:01") }));
    const imported = { ...f, ...other } as Sched;
    expect(await everything(imported, (await other.registro.load()).observations)).toEqual(await everything(f, observations));
    expect(passageRecords((await other.registro.load()).observations, other.data).filter((r) => r.lateTap)).toHaveLength(1);
  });
});

describe("o que continua ensinando como hoje", () => {
  it("até 5 minutos: a descida entra na média e na duração", async () => {
    const { f, row, observations } = await rideWithAlight(at("08:49"));
    expect([row.mode, row.observedAt]).toEqual(["live", at("08:49")]);
    const all = await everything(f, observations);
    expect(all.duracao).toEqual([[37]]); // 08:12:30 → 08:49 = 36,5; meio minuto sobe (D-092)
    expect(all.porQue).not.toEqual((await everything(f, observations.filter((o) => o.id !== row.id))).porQue);
  });

  it("hora corrigida à mão em Ajustar: a descida volta a ensinar", async () => {
    const { f, token } = await rideWithAlight(at("08:52"));
    await f.registro.edit(token.observationId, { observedAt: at("08:46") }, at("08:55"));
    const { observations } = await f.registro.load();
    expect(observations.find((o) => o.id === token.observationId)!.mode).toBe("later");
    expect((await everything(f, observations)).duracao).toEqual([[34]]); // 33,5 sobe
  });

  it("descida no horário com a hora mexida de qualquer jeito em Ajustar: ensina sempre", async () => {
    const edits = [
      [{ observedAt: at("08:42"), observedEndAt: at("08:52") }], // "mais ou menos", com o meio na hora do toque
      [{ observedAt: at("08:46") }, { observedAt: at("08:47") }], // mexe e volta à hora do toque
      [{ memory: true }, { memory: false }],
    ];
    for (const steps of edits) {
      const { f, token } = await rideWithAlight(at("08:47"));
      for (const step of steps) expect((await f.registro.edit(token.observationId, step, at("08:55"))).changed).toBe(true);
      expect((await everything(f, (await f.registro.load()).observations)).duracao[0]).toHaveLength(1);
    }
  });

  it("nota na descida tocada depois não mexe na hora: continua fora", async () => {
    const { f, token } = await rideWithAlight(at("08:52"));
    await f.registro.edit(token.observationId, { note: "trânsito" }, at("08:55"));
    expect((await everything(f, (await f.registro.load()).observations)).duracao).toEqual([[]]);
  });

  it("'Onde você desceu?': com a hora esperada ensina como antes; em até 5 minutos é a hora do toque, ao vivo", async () => {
    for (const [when, stored, mode] of [["10:00", at("08:44", "30"), "later"], ["08:47", at("08:47"), "live"]] as const) {
      const f = await schedulerFixture();
      const board = await f.registro.board({ stopId: stopId("A"), lineId: lineId("1"), at: at("08:12", "30") });
      await f.registro.refreshDeductions(at("08:13"));
      await f.registro.dismiss(board.rideId, at("08:35"));
      const time = alightRecordTime({ expectedMinute: 524.5, nowMinute: serviceMinuteOn(THURSDAY, at(when)), now: at(when) });
      expect(time).toEqual({ observedAt: stored, mode });
      const patternId = f.data.trips.find((t) => t.id === T0810)!.patternId;
      const result = await f.registro.alightLater({ rideId: board.rideId, stopId: stopId("K"), patternId, position: 5, at: at(when), ...time });
      expect(result.ok).toBe(true);
      await f.registro.refreshDeductions(at(when));
      const { observations } = await f.registro.load();
      expect(observations.find((o) => o.kind === "alighted")).toMatchObject({ mode, observedAt: stored, gpsLat: null });
      expect((await everything(f, observations)).duracao[0]).toHaveLength(1);
    }
  });
});

describe("'Desci em…' ao registrar outro embarque com a viagem aberta", () => {
  it("mais de 5 minutos depois grava later e fica fora; sem o modo, ao vivo como antes", async () => {
    for (const [mode, inside] of [["later", 0], [undefined, 1]] as const) {
      const f = await schedulerFixture();
      const board = await f.registro.board({ stopId: stopId("A"), lineId: lineId("1"), at: at("08:12", "30") });
      await f.registro.refreshDeductions(at("08:13"));
      const patternId = f.data.trips.find((t) => t.id === T0810)!.patternId;
      const previous = { rideId: board.rideId, choice: "descida" as const, stopId: stopId("K"), patternId, position: 5, ...(mode ? { mode } : {}) };
      expect((await f.registro.boardOver({ stopId: stopId("K"), lineId: lineId("1"), at: at("08:52") }, previous)).ok).toBe(true);
      await f.registro.refreshDeductions(at("08:53"));
      const { observations } = await f.registro.load();
      expect(observations.find((o) => o.kind === "alighted")).toMatchObject({ mode: mode ?? "live", observedAt: at("08:52"), matchStatus: "auto" });
      expect((await everything(f, observations)).duracao[0]).toHaveLength(inside);
    }
  });
});

describe("sem o Vou neste", () => {
  it("descida que não casa com a tabela, tocada 30 minutos depois: a Concluída aparece, e a Jornada não fica a bordo", async () => {
    // A Estação é a primeira e a última paragem da L1: vale a que vem depois do embarque (posição 7, 09:05).
    for (const [when, position, phrase, headline] of [["09:14", 5, "Chegou às 09:14.", "62 min no ônibus"], ["09:35", 7, "Chegou às 09:35.", "83 min no ônibus"]] as const) {
      const f = await schedulerFixture();
      const { rideId } = await f.registro.board({ stopId: stopId("A"), lineId: lineId("1"), at: at("08:12", "30") });
      await f.registro.refreshDeductions(at("08:13"));
      await reconcileJourneys(f.db, at("08:13"));
      const token = await tapAlight(f, rideId, at(when), position);
      await reconcileJourneys(f.db, at(when, "10"));
      const { observations, rides } = await f.registro.load();
      expect(observations.find((o) => o.id === token.observationId)!.matchStatus).toBe("orphan");
      const journey = await loadJourney(f.db);
      const { tableDiffMin } = afterRide(journey, rides, observations, at(when, "10"));
      const card = homeJourneyCard({ journey, now: at(when, "10"), openRide: false, tableDiffMin });
      expect(card).toMatchObject({ moment: "done", phrase, summary: { headline, table: null } });
      expect(f.data.patternStopById.get(journey!.alightPatternStopId!)!.position).toBe(position);
    }
  });
});

describe("com o Vou neste, ônibus mais de 5 minutos atrasado", () => {
  /** A bordo da viagem das 08:10, com o plano de "Ir para" Facul (4 min a pé depois do Campus). */
  async function onBoard() {
    const f = await schedulerFixture();
    const places = await f.db.select().from(place);
    const input = (await buildGotoInput(f.routeId, at("07:50"), f.data, f.db))!;
    const bus = gotoCards(input).find((c): c is BusCandidate => c.kind === "bus" && c.tripId === T0810)!;
    const plan = planFromCandidate(bus, input, f.data, places.find((p) => p.id === f.casaId)!, places.find((p) => p.id === f.faculId)!)!;
    await startJourney(f.db, plan, at("07:50"));
    const id = (await loadJourney(f.db))!.id;
    await leaveNow(f.db, id, at("08:03"));
    await reachedStop(f.db, id, plan, at("08:09"));
    const { rideId } = await f.registro.board({ stopId: stopId("A"), lineId: lineId("1"), at: at("08:12", "30") });
    const sync = async (when: number) => {
      await f.registro.refreshDeductions(when);
      await reconcileJourneys(f.db, when);
    };
    await sync(at("08:13"));
    const card = async (when: number) => {
      const journey = await loadJourney(f.db);
      const { rides, observations } = await f.registro.load();
      const { tableDiffMin } = afterRide(journey, rides, observations, when);
      return homeJourneyCard({ journey, now: when, openRide: rides.some((r) => r.status === "open"), tableDiffMin });
    };
    return { ...f, rideId, sync, card };
  }

  it("Desci aqui grava a hora do toque e a 'A pé' aparece, com a chegada contada dela", async () => {
    const s = await onBoard();
    const token = await tapAlight(s, s.rideId, at("08:52"));
    await s.sync(at("08:52", "10"));
    const row = (await s.registro.load()).observations.find((o) => o.id === token.observationId)!;
    expect([row.observedAt, row.mode]).toEqual([at("08:52"), "later"]);
    const walking = await s.card(at("08:52", "10"));
    expect(walking).toMatchObject({ moment: "to_place", title: "A pé até Facul", phrase: "Você deve chegar às 08:56.", lines: ["desceu em Campus Exemplo às 08:52"] });
    await s.sync(at("08:56"));
    const done = await s.card(at("08:56"));
    expect([done!.phrase, done!.summary!.table]).toEqual(["Chegou por volta das 08:56.", "8 min depois da tabela"]);
  });

  it("descida tocada 30 minutos depois não casa com a tabela, e a viagem e a 'A pé' continuam certas", async () => {
    const s = await onBoard();
    const token = await tapAlight(s, s.rideId, at("09:14"));
    await s.sync(at("09:14", "10"));
    const { observations, rides } = await s.registro.load();
    expect(observations.find((o) => o.id === token.observationId)).toMatchObject({ matchStatus: "orphan", observedAt: at("09:14") });
    expect(rides[0]).toMatchObject({ status: "closed", tripId: T0810 });
    expect(await s.card(at("09:14", "10"))).toMatchObject({ moment: "to_place", phrase: "Você deve chegar às 09:18." });
  });

  it("Fechar, Desfazer a descida e descer de novo: a Concluída volta a aparecer", async () => {
    const s = await onBoard();
    const token = await tapAlight(s, s.rideId, at("08:47"));
    await s.sync(at("08:47", "10"));
    const id = (await loadJourney(s.db))!.id;
    await arrivedAtPlace(s.db, id, at("08:48"));
    expect(await closeSummary(s.db, id, at("08:48", "10"))).toBe(true);
    expect(await s.card(at("08:48", "20"))).toBeNull();
    await s.registro.undoAlight(token, at("08:48", "30"));
    await s.sync(at("08:48", "40"));
    await tapAlight(s, s.rideId, at("08:49"));
    await s.sync(at("08:49", "10"));
    await arrivedAtPlace(s.db, id, at("08:52"));
    expect(await s.card(at("08:52", "10"))).toMatchObject({ moment: "done", phrase: "Chegou às 08:52." });
  });
});
