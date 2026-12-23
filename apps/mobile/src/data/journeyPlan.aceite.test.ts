/// <reference types="node" />
/**
 * Aceite do contrato v1-e4-09 (D-564 a D-573, D-577): o "Vou neste" no banco. Dados inventados (D-091); a rede está em
 * `registroFixture.ts`. Escrito pela coordenação antes do despacho (D-456): falha na base e passa depois, sem alteração.
 * Quinta 08/10/2026 (UTC+1). L1 das 08:10: Arrabalde (posição 2) 08:12, Campus (posição 5) 08:44. A pé: 6 min até a Arrabalde, 4 do Campus à Facul.
 */
import { readFileSync } from "node:fs";
import { gotoCards, type BusCandidate } from "@notebus/domain";
import fc from "fast-check";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { selectLive } from "../db/query";
import { journey, journeyEvent, observation, place, ride, stopVisit, walkTime } from "../db/schema";
import { schedulerFixture } from "../notifications/schedulerFixture";
import { buildGotoInput } from "./gotoData";
import { arrivedAtPlace, cancelJourney, closeSummary, leaveNow, missedBus, reachedStop, startJourney } from "./journeyActions";
import { reconcileJourneys } from "./journeyFromRides";
import { parsePlan, planFromCandidate, type JourneyPlan } from "./journeyPlan";
import { loadJourney } from "./journeyStore";
import { THURSDAY, lineId, lisbon, stopId, tripIdOf } from "./registroFixture";
import { readTripAlightChoice } from "./tripAlightChoice";

const at = (hhmm: string, ss = "00") => lisbon(THURSDAY, hhmm, ss);
const NOW = at("07:50");

async function setup(taps: ("leave" | "reach")[] = []) {
  const f = await schedulerFixture();
  const places = await f.db.select().from(place);
  const casa = places.find((p) => p.id === f.casaId)!;
  const facul = places.find((p) => p.id === f.faculId)!;
  const input = (await buildGotoInput(f.routeId, NOW, f.data, f.db))!;
  const cards = gotoCards(input).filter((c): c is BusCandidate => c.kind === "bus");
  const planOf = (trip: string) => planFromCandidate(cards.find((c) => c.tripId === tripIdOf("1", trip))!, input, f.data, casa, facul)!;
  const plan = planOf("0810");
  expect(await startJourney(f.db, plan, NOW)).toBe(true);
  const id = (await loadJourney(f.db))!.id;
  if (taps.includes("leave")) expect(await leaveNow(f.db, id, at("08:03"))).toBe(true);
  if (taps.includes("reach")) expect(await reachedStop(f.db, id, plan, at("08:09"))).toBe(true);
  const sync = async (when: number) => {
    await f.registro.refreshDeductions(when);
    return reconcileJourneys(f.db, when);
  };
  const board = (when = at("08:12", "30"), line = "1") => f.registro.board({ stopId: stopId("A"), lineId: lineId(line), at: when });
  const alight = (rideId: string, when = at("08:47"), position = 5, stop: "K" | "C" = "K") =>
    f.registro.alight({ rideId, stopId: stopId(stop), patternId: plan.patternId, position, at: when });
  const rows = () => selectLive(f.db, journey);
  const open = async () => (await rows()).filter((j) => j.state !== "done");
  const now = () => loadJourney(f.db);
  const types = async (journeyId: string) => (await selectLive(f.db, journeyEvent, eq(journeyEvent.journeyId, journeyId))).map((e) => e.type);
  return { ...f, plan, planOf, id, sync, board, alight, rows, open, now, types };
}

describe("a fotografia do plano", () => {
  it("guarda ponto, descida, viagem, dia e as horas do cartão, sem registro 'pela tabela', e volta igual do banco", async () => {
    const s = await setup();
    expect(s.plan).toMatchObject({
      version: 1, destinationName: "Facul", destinationLat: null, lineCode: "1", tripId: tripIdOf("1", "0810"), serviceDate: THURSDAY,
      walkToStopMin: 6, walkToPlaceMin: 4, scheduledAt: at("08:12"), usual: at("08:12"), arriveAt: at("08:48"), fromRecords: false,
    });
    expect(s.plan.board).toMatchObject({ position: 2, stopId: stopId("A") });
    expect(s.plan.alight).toMatchObject({ position: 5, stopId: stopId("K") });
    expect(s.plan.early).toBeLessThan(s.plan.usual);
    expect(s.plan.until - s.plan.usual).toBe(s.plan.usual - s.plan.early);
    expect(s.plan.beAtStop - s.plan.leaveAt).toBe(6 * 60_000);
    expect((await s.now())!.plan).toEqual(s.plan);
    expect((await s.rows())[0]).toMatchObject({ state: "planned", tripId: s.plan.tripId, serviceDate: THURSDAY, rideId: null, destinationName: "Facul" });
  });
  it("texto estranho ou de outra versão não derruba nada", () => {
    for (const text of [null, "", "{", "null", '{"version":2}', '{"version":1}']) expect(parsePlan(text)).toBeNull();
  });
});

describe("antes do ônibus", () => {
  it("'Saí agora' e 'Cheguei ao ponto' guardam a hora do toque; 'Perdi' e 'Cancelar' encerram; nenhum grava no caderno", async () => {
    const s = await setup(["leave", "reach"]);
    expect(await s.now()).toMatchObject({ state: "at_stop", leftOriginAt: at("08:03"), stopArrivedAt: at("08:09") });
    expect(await missedBus(s.db, s.id, at("08:20"))).toBe(true);
    expect((await s.rows())[0]).toMatchObject({ state: "done", outcome: "gave_up" });
    expect(await s.types(s.id)).toEqual(expect.arrayContaining(["missed_tap", "gave_up_tap"]));
    expect(await s.now()).toBeNull();
    expect(await cancelJourney(s.db, s.id, at("08:21"))).toBe(false);
    for (const t of [observation, ride, stopVisit]) expect(await s.db.select().from(t)).toHaveLength(0);
  });
  it("outro 'Vou neste' troca o plano e fica uma só aberta; o toque duplo no mesmo ônibus não recomeça", async () => {
    const s = await setup(["leave"]);
    expect(await startJourney(s.db, s.plan, at("08:04"))).toBe(true);
    expect(await s.rows()).toHaveLength(1);
    expect(await startJourney(s.db, s.planOf("0840"), at("08:05"))).toBe(true);
    expect((await s.rows()).find((j) => j.id === s.id)).toMatchObject({ state: "done", outcome: "replaced" });
    expect(await s.open()).toHaveLength(1);
    expect((await s.now())!.plan!.tripId).toBe(tripIdOf("1", "0840"));
  });
  it("com viagem aberta, nenhum toque da Jornada vale", async () => {
    const s = await setup();
    await s.board();
    expect(await startJourney(s.db, s.planOf("0840"), at("08:13"))).toBe(false);
    expect(await cancelJourney(s.db, s.id, at("08:13"))).toBe(false);
    expect(await s.rows()).toHaveLength(1);
  });
});

describe("a hora encerra sem gravar nada no caderno", () => {
  it("sem 'Saí agora', depois do 'até'; com ele, 30 minutos depois; sempre com a hora do prazo, mesmo com o app fechado", async () => {
    for (const [taps, extra] of [[[], 1], [["leave"], 30], [["leave", "reach"], 30]] as const) {
      const s = await setup([...taps]);
      const deadline = s.plan.until + extra * 60_000;
      expect(await s.sync(deadline - 1)).toEqual({ created: 0, closed: 0 });
      expect(await s.sync(deadline + 5 * 3_600_000)).toEqual({ created: 0, closed: 1 });
      expect((await s.rows())[0]).toMatchObject({ state: "done", outcome: "expired", enteredAt: deadline });
      expect(await s.sync(deadline + 6 * 3_600_000)).toEqual({ created: 0, closed: 0 });
      for (const t of [observation, ride, stopVisit]) expect(await s.db.select().from(t)).toHaveLength(0);
    }
  });
});

describe("o embarque entra na Jornada aberta", () => {
  it("nunca duas: a mesma Jornada fica a bordo, com o plano, os toques e a descida do atalho já escolhida", async () => {
    const s = await setup(["leave", "reach"]);
    const { rideId } = await s.board();
    expect(await s.sync(at("08:13"))).toEqual({ created: 0, closed: 0 });
    expect(await s.rows()).toHaveLength(1);
    expect(await s.now()).toMatchObject({ id: s.id, state: "riding", rideId, plan: s.plan, stopArrivedAt: at("08:09"), boardedAt: at("08:12", "30") });
    expect(await readTripAlightChoice(s.db)).toEqual({ rideId, position: 5 });
    const events = await s.types(s.id);
    expect(await s.sync(at("08:14"))).toEqual({ created: 0, closed: 0 });
    expect(await s.types(s.id)).toEqual(events);
  });
  it("vale a que ele pegou: outra viagem da mesma linha entra no mesmo plano", async () => {
    const s = await setup(["leave"]);
    await s.board(at("08:41"));
    await s.sync(at("08:42"));
    expect(await s.rows()).toHaveLength(1);
    expect(await s.now()).toMatchObject({ id: s.id, state: "riding", boardedAt: at("08:41") });
  });
  it("outra linha: o plano fecha como trocado e a viagem ganha a Jornada dela, sem destino; desfazer devolve o plano", async () => {
    const s = await setup(["leave"]);
    const token = await s.board(at("08:31"), "2");
    expect(await s.sync(at("08:32"))).toEqual({ created: 1, closed: 1 });
    expect(await s.open()).toHaveLength(1);
    expect(await s.now()).toMatchObject({ state: "riding", plan: null, rideId: token.rideId });
    await s.registro.undoBoard(token, at("08:32", "20"));
    await s.sync(at("08:32", "30"));
    expect(await s.open()).toHaveLength(1);
    expect(await s.now()).toMatchObject({ id: s.id, state: "walking_to_stop", plan: s.plan, leftOriginAt: at("08:03") });
  });
  it("mesma linha, mas já na descida planejada ou depois dela: não é este plano", async () => {
    const s = await setup();
    const { observationId } = await s.board();
    await s.db.update(observation).set({ patternStopId: s.plan.alight.patternStopId, matchStatus: "manual" }).where(eq(observation.id, observationId));
    expect(await reconcileJourneys(s.db, at("08:13"))).toEqual({ created: 1, closed: 1 });
    expect(await s.now()).toMatchObject({ state: "riding", plan: null });
  });
  it("embarque que o app não identifica espera; quando essa viagem fecha, o plano não volta para a tela", async () => {
    const s = await setup(["leave"]);
    const { rideId } = await s.board(at("08:05"), "2");
    expect(await s.sync(at("08:06"))).toEqual({ created: 0, closed: 0 });
    expect(await s.now()).toMatchObject({ id: s.id, state: "walking_to_stop" });
    expect(await s.sync(at("09:30"))).toEqual({ created: 0, closed: 0 }); // com viagem aberta, a hora do plano não encerra
    await s.registro.dismiss(rideId, at("09:31"));
    expect(await s.sync(at("09:32"))).toEqual({ created: 0, closed: 1 });
    expect(await s.now()).toBeNull();
    expect((await s.rows())[0]).toMatchObject({ outcome: "replaced" });
  });
  it("editar um registro de antes do 'Vou neste' não mexe no plano", async () => {
    const s = await setup();
    const old = await s.board(at("07:20"));
    await s.registro.dismiss(old.rideId, at("07:30"));
    await s.db.update(ride).set({ createdAt: at("08:00") }).where(eq(ride.id, old.rideId));
    await s.sync(at("08:01"));
    expect(await s.now()).toMatchObject({ id: s.id, state: "planned" });
  });
});

describe("desfazer", () => {
  it("o embarque volta ao momento de antes, na mesma Jornada, e embarcar de novo não cria outra", async () => {
    const s = await setup(["leave", "reach"]);
    await s.registro.undoBoard(await (async () => { const t = await s.board(); await s.sync(at("08:13")); return t; })(), at("08:13", "20"));
    await s.sync(at("08:13", "30"));
    expect(await s.now()).toMatchObject({ id: s.id, state: "at_stop", rideId: null, stopArrivedAt: at("08:09"), boardedAt: null });
    const again = await s.board(at("08:14"));
    await s.sync(at("08:15"));
    expect(await s.rows()).toHaveLength(1);
    expect(await s.now()).toMatchObject({ id: s.id, state: "riding", rideId: again.rideId });
  });
  it("'Não embarquei' volta ao ponto com o mesmo ônibus; desfazer o 'Não embarquei' volta a bordo", async () => {
    const s = await setup();
    const { rideId } = await s.board();
    await s.sync(at("08:13"));
    await s.registro.notBoarded(rideId, at("08:14"));
    await s.sync(at("08:14", "10"));
    expect(await s.now()).toMatchObject({ id: s.id, state: "at_stop", stopArrivedAt: null, plan: s.plan });
    await s.registro.undoNotBoarded(rideId, at("08:14", "20"));
    await s.sync(at("08:14", "30"));
    expect(await s.rows()).toHaveLength(1);
    expect(await s.now()).toMatchObject({ id: s.id, state: "riding", rideId });
  });
  it("a descida volta a bordo na mesma Jornada, com o plano, também depois de concluída; e o 'Dispensar' desfeito também", async () => {
    const s = await setup();
    const { rideId } = await s.board();
    await s.sync(at("08:13"));
    for (const arrive of [false, true]) {
      const down = await s.alight(rideId);
      if (!down.ok) throw new Error("descida recusada");
      await s.sync(at("08:47", "10"));
      if (arrive) expect(await arrivedAtPlace(s.db, s.id, at("08:47", "20"))).toBe(true);
      await s.registro.undoAlight(down.token, at("08:47", "30"));
      await s.sync(at("08:47", "40"));
      expect(await s.rows()).toHaveLength(1);
      expect(await s.now()).toMatchObject({ id: s.id, state: "riding", plan: s.plan, alightedAt: null, arrivedAt: null });
    }
    await s.registro.dismiss(rideId, at("08:48"));
    await s.sync(at("08:48", "10"));
    expect(await s.now()).toBeNull();
    await s.registro.undoDismiss(rideId, at("08:48", "20"));
    await s.sync(at("08:48", "30"));
    expect(await s.rows()).toHaveLength(1);
    expect(await s.now()).toMatchObject({ id: s.id, state: "riding" });
  });
  it("embarque desfeito depois da hora do ônibus não ressuscita o plano", async () => {
    const s = await setup();
    const token = await s.board();
    await s.sync(at("08:13"));
    await s.registro.undoBoard(token, at("11:00"));
    await s.sync(at("11:00", "10"));
    expect(await s.now()).toBeNull();
    expect((await s.rows())[0]).toMatchObject({ outcome: "gave_up" });
  });
});

describe("a pé até o lugar", () => {
  it("descer não conclui: 'Cheguei' mede; sem toque, chega na hora prevista como estimada; 'Fechar' tira o resumo", async () => {
    for (const tap of [true, false]) {
      const s = await setup();
      const { rideId } = await s.board();
      await s.sync(at("08:13"));
      expect((await s.alight(rideId)).ok).toBe(true);
      expect(await s.sync(at("08:47", "10"))).toEqual({ created: 0, closed: 0 });
      expect(await s.now()).toMatchObject({ state: "walking_to_place", alightedAt: at("08:47"), arriveExpectedAt: at("08:51") });
      if (tap) expect(await arrivedAtPlace(s.db, s.id, at("08:50"))).toBe(true);
      else expect(await s.sync(at("09:30"))).toEqual({ created: 0, closed: 1 });
      expect(await s.now()).toMatchObject({ state: "done", outcome: "arrived", arrivedAt: at(tap ? "08:50" : "08:51"), arrivalEstimated: !tap, arriveExpectedAt: null });
      expect(await closeSummary(s.db, s.id, at("09:31"))).toBe(true);
      expect(await s.now()).toBeNull();
    }
  });
  it("descer noutra paragem usa o tempo a pé dela; sem tempo cadastrado, não inventa hora", async () => {
    for (const minutes of [9, null]) {
      const s = await setup();
      if (minutes !== null) await s.placesRepo.setWalkTime(stopId("C"), s.faculId, { minutesMin: minutes, minutesMax: null }, NOW);
      const { rideId } = await s.board();
      await s.sync(at("08:13"));
      expect((await s.alight(rideId, at("08:34"), 4, "C")).ok).toBe(true);
      await s.sync(at("08:34", "10"));
      expect((await s.now())!.arriveExpectedAt).toBe(minutes === null ? null : at("08:43"));
      await s.sync(at("09:30"));
      expect((await s.rows())[0]).toMatchObject(minutes === null ? { outcome: "expired", arrivedAt: null, enteredAt: at("09:19") } : { outcome: "arrived", arrivedAt: at("08:43") });
    }
  });
  it("descida que o app não identifica não deixa a Jornada a bordo para sempre", async () => {
    for (const [position, stop, state] of [[5, "K", "walking_to_place"], [4, "C", "done"]] as const) {
      const s = await setup();
      const { rideId } = await s.board();
      await s.sync(at("08:13"));
      const down = await s.alight(rideId, at("08:47"), position, stop);
      if (!down.ok) throw new Error("descida recusada");
      await s.db.update(observation).set({ patternStopId: null, tripId: null, matchStatus: "orphan" }).where(eq(observation.id, down.token.observationId));
      await reconcileJourneys(s.db, at("08:47", "30"));
      expect((await s.rows())[0]!.state).toBe(state);
    }
  });
  it("outro embarque a caminho do lugar fecha a de antes: nunca duas abertas", async () => {
    const s = await setup();
    const { rideId } = await s.board();
    await s.sync(at("08:13"));
    await s.alight(rideId);
    await s.sync(at("08:47", "10"));
    await s.board(at("08:48"));
    expect(await s.sync(at("08:49"))).toEqual({ created: 1, closed: 1 });
    expect(await s.open()).toHaveLength(1);
    expect((await s.rows()).find((j) => j.id === s.id)).toMatchObject({ state: "done", outcome: "replaced" });
  });
});

describe("propriedades", () => {
  it("sem embarque nem descida por toque, nenhuma sequência cria ou muda registro, viagem ou visita ao ponto; e nunca há duas abertas", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.tuple(fc.nat(7), fc.integer({ min: 0, max: 40 })), { maxLength: 10 }), async (steps) => {
        const s = await setup();
        // um registro que já existia
        const old = await s.registro.board({ stopId: stopId("A"), lineId: lineId("1"), at: at("06:00") });
        await s.registro.dismiss(old.rideId, at("06:30"));
        await s.registro.refreshDeductions(NOW);
        const book = async () => JSON.stringify([await s.db.select().from(observation), await s.db.select().from(ride), await s.db.select().from(stopVisit), await s.db.select().from(walkTime)]);
        const before = await book();
        let when = NOW;
        for (const [k, minutes] of steps) {
          when += minutes * 60_000;
          const id = (await s.now())?.id ?? s.id;
          if (k === 0) await startJourney(s.db, s.plan, when);
          else if (k === 1) await startJourney(s.db, s.planOf("0840"), when);
          else if (k === 2) await leaveNow(s.db, id, when);
          else if (k === 3) await reachedStop(s.db, id, s.plan, when);
          else if (k === 4) await missedBus(s.db, id, when);
          else if (k === 5) await cancelJourney(s.db, id, when);
          else if (k === 6) await arrivedAtPlace(s.db, id, when);
          else await reconcileJourneys(s.db, when);
          expect((await s.open()).length).toBeLessThanOrEqual(1);
        }
        expect(await book()).toBe(before);
      }),
      { numRuns: 25 },
    );
  });
  it("com embarques, descidas e desfazer em qualquer ordem, nunca há duas Jornadas abertas nem dois planos na mesma viagem", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.nat(8), { minLength: 1, maxLength: 12 }), async (steps) => {
        const s = await setup();
        let when = at("08:10");
        let last: Awaited<ReturnType<typeof s.board>> | null = null;
        let down: Awaited<ReturnType<typeof s.alight>> | null = null;
        for (const k of steps) {
          when += 60_000;
          if (k === 0) last = await s.board(when);
          else if (k === 1) last = await s.board(when, "2");
          else if (k === 2 && last) { await s.registro.undoBoard(last, when); last = null; }
          else if (k === 3 && last) down = await s.alight(last.rideId, when).catch(() => null);
          else if (k === 4 && down?.ok) { await s.registro.undoAlight(down.token, when); down = null; }
          else if (k === 5 && last) await s.registro.notBoarded(last.rideId, when).catch(() => undefined);
          else if (k === 6) await startJourney(s.db, s.planOf("0840"), when);
          else if (k === 7 && last) await s.registro.dismiss(last.rideId, when).catch(() => undefined);
          await s.sync(when);
          expect((await s.open()).length).toBeLessThanOrEqual(1);
          const rides = (await s.rows()).filter((j) => j.planJson !== null).map((j) => j.rideId).filter((x) => x !== null);
          expect(new Set(rides).size).toBe(rides.length);
        }
      }),
      { numRuns: 40 },
    );
  });
});

describe("a ligação (guarda de ligação)", () => {
  const provider = readFileSync(new URL("./RegistroProvider.tsx", import.meta.url), "utf8");
  const between = (from: string, to: string) => provider.slice(provider.indexOf(from), provider.indexOf(to, provider.indexOf(from)));
  it("todo Desfazer concilia, e também 'Não embarquei' e 'Dispensar'", () => {
    expect(between("const undone = useCallback", "[toast, reconcile]")).toContain("void reconcile();");
    expect(between("registro.notBoarded(card.rideId", "catch")).toContain("await reconcile();");
    expect(between("registro.dismiss(card.rideId", "catch")).toContain("void reconcile();");
    expect(provider.match(/undone\(t\(/g)!.length).toBe(provider.match(/t\("toast\.undo_[a-z_]+\.body"/g)!.length);
  });
  it("os toques rodam na fila do registro, com a hora do toque, e pedem o reagendamento do aviso", () => {
    const taps = between("const journeyTaps = useMemo", "}, [registro, db, showJourney, failed]);");
    expect(taps.indexOf("const at = nowRef.current()")).toBeLessThan(taps.indexOf("registro.exclusive(() => run(at))"));
    expect(taps).toContain("requestReschedule();");
    for (const name of ["startJourney(", "leaveNow(", "reachedStop(", "missedBus(", "cancelJourney(", "arrivedAtPlace(", "closeSummary("]) expect(taps).toContain(name);
  });
  it("o minuto só concilia com plano aberto: quem não usa o 'Vou neste' não ganha trabalho novo", () => {
    expect(provider).toContain('const hasOpenPlan = journey !== null && journey.plan !== null && journey.state !== "done";');
    expect(provider).toContain("if (scheduleReady && hasOpenPlan) void reconcile();");
  });
});

// O tipo é contrato com o v1-e4-10 e os seguintes: um campo a menos quebra a compilação deste arquivo.
export type PlanFields = Pick<JourneyPlan, "originPlaceId" | "destinationPlaceId" | "destinationLat" | "destinationLon" | "optionId" | "lineId" | "leaveAt" | "beAtStop" | "early" | "usual" | "until" | "arriveUntil" | "fromRecords">;
