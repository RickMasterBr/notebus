/// <reference types="node" />
// Aceite do contrato v1-e4-13 (D-572, D-573, D-577): do "Desci aqui" ao fim da Concluída, minuto a minuto, com banco.
// Escrito pela coordenação; o worker não o altera. Dados inventados (D-091): quinta 08/10/2026, L1, Campus às 08:44, 4 min a pé.
import { type BusCandidate, gotoCards } from "@notebus/domain";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { observation, place, ride, stopVisit } from "../db/schema";
import { schedulerFixture } from "../notifications/schedulerFixture";
import { buildGotoInput } from "./gotoData";
import { afterRide, cardTarget, homeJourneyCard } from "./homeJourney";
import { arrivedAtPlace, closeSummary, leaveNow, reachedStop, startJourney } from "./journeyActions";
import { reconcileJourneys } from "./journeyFromRides";
import { planFromCandidate } from "./journeyPlan";
import { journeyPillView } from "./journeyPillView";
import { type JourneyNow, loadJourney } from "./journeyStore";
import { THURSDAY, lineId, lisbon, stopId, tripIdOf } from "./registroFixture";
import { buttonPlaces, createTapGuard } from "./tapGuard";
import { walkPlaceOf } from "./walkRoute";

const MIN = 60_000;
const at = (hhmm: string, ss = "00") => lisbon(THURSDAY, hhmm, ss);
const HERE = { lat: 39.7341, lon: -8.8207 };

/** Uma viagem já a bordo, com ou sem "Vou neste". */
async function onBoard(opts: { plan: boolean; coords?: boolean }) {
  const f = await schedulerFixture();
  if (opts.coords !== false) await f.db.update(place).set(HERE).where(eq(place.id, f.faculId));
  const places = await f.db.select().from(place);
  const input = (await buildGotoInput(f.routeId, at("07:50"), f.data, f.db))!;
  const bus = gotoCards(input).find((c): c is BusCandidate => c.kind === "bus" && c.tripId === tripIdOf("1", "0810"))!;
  const plan = planFromCandidate(bus, input, f.data, places.find((p) => p.id === f.casaId)!, places.find((p) => p.id === f.faculId)!)!;
  if (opts.plan) {
    await startJourney(f.db, plan, at("07:50"));
    const id = (await loadJourney(f.db))!.id;
    await leaveNow(f.db, id, at("08:03"));
    await reachedStop(f.db, id, plan, at("08:09"));
  }
  const sync = async (when: number) => {
    await f.registro.refreshDeductions(when);
    await reconcileJourneys(f.db, when);
  };
  const { rideId } = await f.registro.board({ stopId: stopId("A"), lineId: lineId("1"), at: at("08:12", "30") });
  await sync(at("08:13"));
  const down = (when: number, position = 5, stop: "K" | "C" = "K") =>
    f.registro.alight({ rideId, stopId: stopId(stop), patternId: plan.patternId, position, at: when });
  /** O que o Início mostra neste minuto, com a conta que o app faz. */
  const seen = async (when: number) => {
    const journey: JourneyNow | null = await loadJourney(f.db);
    const { rides, observations } = await f.registro.load();
    const after = afterRide(journey, rides, observations, when);
    const openRide = rides.some((r) => r.status === "open");
    const card = homeJourneyCard({ journey, now: when, openRide, tableDiffMin: after.tableDiffMin });
    return { journey, after, card, target: cardTarget(card, journey?.plan ?? null, after.boardingId) };
  };
  return { ...f, rideId, plan, sync, down, seen };
}

/** A sequência de telas, minuto a minuto: "HH:MM momento frase", só quando muda. */
async function film(s: Awaited<ReturnType<typeof onBoard>>, from: string, minutes: number): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i <= minutes; i++) {
    const when = at(from) + i * MIN;
    await s.sync(when);
    const { card } = await s.seen(when);
    const text = card ? `${card.moment} ${card.phrase}` : "nada";
    if (out[out.length - 1]?.slice(6) !== text) out.push(`${new Date(when + 60 * MIN).toISOString().slice(11, 16)} ${text}`);
  }
  return out;
}

describe("com o Vou neste, minuto a minuto", () => {
  it("sem tocar em Cheguei, conclui na hora prevista como estimada e some 30 minutos depois", async () => {
    const s = await onBoard({ plan: true });
    expect((await s.down(at("08:47"))).ok).toBe(true);
    expect(await film(s, "08:47", 60)).toEqual([
      "08:47 to_place Você deve chegar às 08:51.",
      "08:51 done Chegou por volta das 08:51.",
      "09:21 nada",
    ]);
  });

  it("Cheguei mede a hora do toque; Fechar tira o resumo na hora", async () => {
    const s = await onBoard({ plan: true });
    await s.down(at("08:47"));
    await s.sync(at("08:47", "10"));
    const walking = await s.seen(at("08:48"));
    expect(walking.card).toMatchObject({ title: "A pé até Facul", big: null, lines: ["desceu em Campus Exemplo às 08:47"] });
    expect(walking.card!.buttons.map((b) => [b.label, b.primary])).toEqual([["Cheguei", true], ["Como chegar", false]]);
    expect(walking.target).toEqual({ kind: "map" });

    expect(await arrivedAtPlace(s.db, walking.journey!.id, at("08:50"))).toBe(true);
    const done = await s.seen(at("08:50"));
    expect(done.card!.phrase).toBe("Chegou às 08:50.");
    expect(done.card!.buttons.map((b) => b.label)).toEqual(["Fechar"]);
    expect(done.card!.summary).toMatchObject({ headline: "47 min porta a porta", approximate: false });
    expect(done.card!.summary!.legs.map((l) => `${l.text} ${l.hours}`)).toEqual([
      "6 min a pé 08:03–08:09", "3 min esperando 08:09–08:12", "35 min no ônibus 08:12–08:47", "3 min a pé 08:47–08:50",
    ]);
    const { observations, rides } = await s.registro.load();
    const mine = rides.find((r) => r.id === s.rideId)!;
    expect(done.target).toEqual({ kind: "record", boardingId: mine.boardingObservationId });
    // A diferença para a tabela é a da descida que ficou no caderno.
    const alighting = observations.find((o) => o.id === mine.alightingObservationId)!;
    expect(done.after.tableDiffMin).toBe(alighting.deviationMin);
    expect(done.card!.summary!.table).toBe("3 min depois da tabela");

    expect(await closeSummary(s.db, done.journey!.id, at("08:51"))).toBe(true);
    expect((await s.seen(at("08:51"))).card).toBeNull();
  });

  it("lugar sem posição no mapa: o cartão existe, sem Como chegar e sem abrir o mapa", async () => {
    const s = await onBoard({ plan: true, coords: false });
    await s.down(at("08:47"));
    await s.sync(at("08:47", "10"));
    const { card, target } = await s.seen(at("08:48"));
    expect(card!.buttons.map((b) => b.id)).toEqual(["arrived"]);
    expect(target).toBeNull();
  });

  it("descer noutra paragem, sem tempo a pé cadastrado: sem hora inventada, com o nome certo, e some em 45 minutos", async () => {
    const s = await onBoard({ plan: true });
    await s.down(at("08:34"), 4, "C");
    expect(await film(s, "08:34", 60)).toEqual(["08:34 to_place A pé até Facul.", "09:19 nada"]);
    const again = await onBoard({ plan: true });
    await again.down(at("08:34"), 4, "C");
    await again.sync(at("08:34", "10"));
    const { journey } = await again.seen(at("08:35"));
    const lines = (alightName: string | null) => homeJourneyCard({ journey, now: at("08:35"), openRide: false, alightName })!.lines;
    expect(lines("Outra Paragem")).toEqual(["desceu em Outra Paragem às 08:34"]);
    expect(lines("")).toEqual([]); // não se sabe qual: melhor nada do que o ponto errado
  });

  it("entre o toque e a dedução, o cartão a bordo espera; se ela não vem, não fica preso", async () => {
    const s = await onBoard({ plan: true });
    await s.down(at("08:47"));
    const during = await s.seen(at("08:47", "10"));
    expect(during.card).toBeNull();
    expect(during.after.settling).toBe(true);
    expect((await s.seen(at("08:50"))).after.settling).toBe(false);
    await s.sync(at("08:47", "20"));
    expect((await s.seen(at("08:47", "30"))).after.settling).toBe(false);
  });
});

describe("o segundo toque não cai no botão seguinte", () => {
  it("Desci aqui, Cheguei e Fechar trocam de lugar no cartão, e a espera recomeça mesmo com a gravação lenta", async () => {
    const s = await onBoard({ plan: true });
    const places = ["alight choose_alight"]; // o cartão a bordo perto do fim (v1-e4-12)
    await s.down(at("08:47"));
    await s.sync(at("08:47", "10"));
    const walking = await s.seen(at("08:47", "10"));
    places.push(buttonPlaces(walking.card!, null));
    await arrivedAtPlace(s.db, walking.journey!.id, at("08:50"));
    places.push(buttonPlaces((await s.seen(at("08:50"))).card!, null));
    expect(places).toEqual(["alight choose_alight", "arrived directions", "close"]);

    for (const saving of [30, 300, 499, 501, 2_000, 8_000]) {
      const guard = createTapGuard();
      let now = 0;
      let shown: string | null = null;
      for (const next of places) {
        if (next !== shown) guard.hold(now); // `useCardHold`
        shown = next;
        expect(guard.take(now + 100), `gravação de ${saving} ms`).toBe(false); // o segundo toque do anterior
        expect(guard.take(now + 600)).toBe(true);
        now += 600 + saving;
      }
    }
  });
});

describe("descida sem o Vou neste, em viagem da tabela (D-573)", () => {
  it("vai direto à Concluída, só com o tempo no ônibus, some em 30 minutos, e o caderno fica como sempre", async () => {
    const s = await onBoard({ plan: false });
    await s.down(at("08:47"));
    await s.sync(at("08:47", "10"));
    const notebook = async () => JSON.stringify([await s.db.select().from(observation), await s.db.select().from(ride), await s.db.select().from(stopVisit)]);
    const before = await notebook();
    expect(await film(s, "08:47", 60)).toEqual(["08:47 done Chegou às 08:47.", "09:17 nada"]);
    const { card, target, after, journey } = await s.seen(at("08:48"));
    expect(journey).toMatchObject({ state: "done", outcome: "arrived", plan: null });
    expect(card!.title).toBe("Concluída");
    expect(card!.summary).toMatchObject({ headline: "35 min no ônibus", table: "3 min depois da tabela", approximate: false });
    expect(card!.summary!.legs.map((l) => l.kind)).toEqual(["bus"]);
    expect(card!.a11y).not.toMatch(/porta a porta|a pé|esperando/);
    expect(card!.buttons.map((b) => b.id)).toEqual(["close"]);
    expect(target).toMatchObject({ kind: "record" });
    expect(after.lineId).toBe(lineId("1"));
    expect(walkPlaceOf(journey, false, () => undefined)).toBeNull(); // o mapa não muda
    expect(await closeSummary(s.db, journey!.id, at("08:49"))).toBe(true);
    expect((await s.seen(at("08:49"))).card).toBeNull();
    expect(await notebook()).toBe(before);
  });

  it("entre o toque e a dedução o cartão a bordo também espera", async () => {
    const s = await onBoard({ plan: false });
    await s.down(at("08:47"));
    const during = await s.seen(at("08:47", "10"));
    expect(during.card).toBeNull();
    expect(during.after.settling).toBe(true);
  });

  it("viagem fora da tabela: nenhum cartão da Jornada, a bordo e depois, como sempre", async () => {
    const f = await schedulerFixture();
    // 23:30: nenhuma viagem da L1 perto dessa hora.
    await f.registro.board({ stopId: stopId("A"), lineId: lineId("1"), at: at("23:30") });
    for (const [when, dismissed] of [[at("23:31"), false], [at("23:40"), true]] as const) {
      if (dismissed) await f.registro.dismiss((await f.registro.load()).rides[0]!.id, when);
      await f.registro.refreshDeductions(when);
      await reconcileJourneys(f.db, when);
      const journey = await loadJourney(f.db);
      const { rides, observations } = await f.registro.load();
      expect(homeJourneyCard({ journey, now: when, openRide: rides.some((r) => r.status === "open") })).toBeNull();
      expect(afterRide(journey, rides, observations, when).settling).toBe(false);
    }
  });
});

describe("item 0: a pílula da viagem fora da tabela, com o Vou neste", () => {
  it("diz o mesmo que o Início (Em viagem); sem o cartão da viagem pronto, a pílula não some", async () => {
    const s = await onBoard({ plan: true });
    const { journey } = await s.seen(at("08:20"));
    const base = { journey, kind: "records" as const, now: at("08:20"), openRide: true, ride: null, keyboardOpen: false, sheetOpen: false, userCollapsed: false, progress: null, line: null };
    const today = { mode: "expanded" as const, line1: "Em viagem", line2: null, a11y: "Jornada. Em viagem", quarters: 0 as const, line: null };
    expect(journeyPillView(today, base)).toBe(today);
    expect(journeyPillView(null, base)?.line1).toBe("A bordo");
  });
});
