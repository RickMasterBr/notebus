/// <reference types="node" />
// Aceite do contrato v1-e4-12 (D-557, D-558, D-570, D-571, D-576, D-577): a viagem a bordo no cartão, na tela cheia e na gaveta.
// Escrito pela coordenação; o worker não o altera. Dados inventados (D-091); a rede está em `registroFixture.ts`: L1 das 08:10,
// embarque às 08:12 na Arrabalde (pos. 2), 3 ≈ 08:22, 4 ≈ 08:33, 5 = 08:44 (Campus), 6 ≈ 08:54, 7 = 09:05.
import { describe, expect, it } from "vitest";
import { homeJourneyCard } from "./homeJourney";
import type { JourneyNow } from "./journeyView";
import { matchNetworkOf } from "./records";
import { THURSDAY, fixture, lineId, lisbon, stopId } from "./registroFixture";
import { boardingOf, buildTripCard } from "./rideView";
import { chooseTripAlightChoice, readTripAlightChoice } from "./tripAlightChoice";
import { tripRide } from "./tripRide";

const at = (hhmm: string, ss = "00") => lisbon(THURSDAY, hhmm, ss);

/** Embarque pelo "Registrar", sem "Vou neste": `journey` nula. */
async function boarded(stop: "A" | "S" = "A", line = "1", time = "08:12") {
  const f = await fixture();
  const { rideId } = await f.registro.board({ stopId: stopId(stop), lineId: lineId(line), at: at(time) });
  const { rides, observations } = await f.registro.load();
  const boarding = boardingOf(rides.find((r) => r.id === rideId)!, observations)!;
  const show = (hhmm: string, chosenPosition: number | null, journey: JourneyNow | null = null, openRide = true) => {
    const card = buildTripCard(rideId, boarding, f.data, matchNetworkOf(f.data), [], at(hhmm))!;
    const trip = tripRide({ card, data: f.data, chosenPosition, now: at(hhmm) });
    return { card, trip, view: homeJourneyCard({ journey, now: at(hhmm), openRide, ride: trip?.view ?? null }) };
  };
  return { ...f, rideId, show };
}

describe("a bordo, com o registro manual e sem Vou neste", () => {
  it("tela 4: chegada, próxima paragem, Descer em e Desci aqui; Não embarquei e Dispensar só na tela cheia", async () => {
    const { view, trip } = (await boarded()).show("08:20", 5);
    expect(view?.moment).toBe("riding");
    expect(view?.phrase).toBe("Você chega em 24 minutos.");
    expect(view?.big).toBe("08:44");
    expect(view?.lines[0]).toBe("Próxima: Estádio Fictício");
    expect(view?.buttons.map((b) => [b.id, b.label])).toEqual([["choose_alight", "Descer em Campus Exemplo ›"], ["alight", "Desci aqui"]]);
    expect(view?.fullOnly.map((b) => b.id)).toEqual(["not_boarded", "dismiss"]);
    expect(trip?.stops.collapsed.map((r) => r.kind)).toEqual(["board", "next", "more", "alight"]);
  });

  it("tela 5: quando a próxima, pela hora, é a da descida, o aviso e Desci aqui em botão cheio", async () => {
    const s = await boarded();
    expect(s.show("08:32", 5).view?.moment).toBe("riding");
    const { view } = s.show("08:34", 5);
    expect(view?.moment).toBe("alighting");
    expect(view?.phrase).toBe("A próxima deve ser a sua.");
    expect(view?.buttons.find((b) => b.primary)?.id).toBe("alight");
  });

  it("o atraso de hoje aparece no cartão e nas horas", async () => {
    const { view } = (await boarded("A", "1", "08:16")).show("08:20", 5);
    expect(view?.lines[1]).toBe("faltam 3 paragens · 4 min de atraso");
    expect(view?.big).toBe("08:48");
  });

  it("sem descida escolhida: Escolher onde descer, sem hora, e nada a gravar em nenhum minuto (D-558)", async () => {
    const s = await boarded();
    for (const time of ["08:13", "08:34", "08:44", "09:04"]) {
      const { view, trip } = s.show(time, null);
      expect(view?.big).toBeNull();
      expect(view?.phrase).toBeNull();
      expect(view?.buttons[0]?.label).toBe("Escolher onde descer");
      expect(trip?.alightRow).toBeNull();
    }
    expect(s.show("08:20", 99).trip?.alightRow).toBeNull();
    expect(s.show("08:20", 7).trip?.alightRow?.position).toBe(7);
  });

  it("a gaveta traz todas as paragens com as horas e abre na descida atual; sem ela, na próxima", async () => {
    const s = await boarded();
    const { trip } = s.show("08:46", 7);
    expect(trip?.rows.map((r) => r.position)).toEqual([3, 4, 5, 6, 7]);
    expect(trip?.rows.every((r) => /^\d\d:\d\d$/.test(r.time))).toBe(true);
    expect(trip?.openAt).toBe(7);
    expect(s.show("08:46", null).trip?.openAt).toBe(6);
  });

  it("escolher, trocar e 'Ainda não sei' não gravam nada no caderno; só o Desci aqui grava, com a hora do toque", async () => {
    const s = await boarded();
    const before = JSON.stringify(await s.registro.load());
    for (const position of [5, 7, null, 5]) {
      await chooseTripAlightChoice(s.db, s.rideId, position, at("08:20"));
      expect((await readTripAlightChoice(s.db))?.position ?? null).toBe(position);
      expect(JSON.stringify(await s.registro.load())).toBe(before);
    }
    const row = s.show("08:45", 5).trip!.alightRow!;
    const trip = s.show("08:45", 5).card.trip!;
    const done = await s.registro.alight({ rideId: s.rideId, stopId: row.stopId, patternId: trip.patternId, position: row.position, at: at("08:45", "37") });
    expect(done.ok).toBe(true);
    const { rides, observations } = await s.registro.load();
    const ride = rides.find((r) => r.id === s.rideId)!;
    expect(ride.status).toBe("closed");
    expect(observations.find((o) => o.id === ride.alightingObservationId)?.observedAt).toBe(at("08:45", "37"));
  });
});

describe("quem continua com o cartão de sempre, ou sem nenhum", () => {
  it("viagem fora da tabela: sem cartão da Jornada, e a de sempre continua com Não embarquei e Dispensar", async () => {
    const { card, trip, view } = (await boarded("S", "2")).show("08:20", null);
    expect(card.unmatched).toBe(true);
    expect(trip).toBeNull();
    expect(view).toBeNull();
  });

  it("a bordo só com viagem aberta: a Jornada que ficou a bordo com a viagem fechada não mostra nada", async () => {
    const s = await boarded();
    const stuck = {
      id: "j", state: "riding", outcome: null, plan: null, rideId: s.rideId, boardPatternStopId: null, alightPatternStopId: null, leftOriginAt: null,
      stopArrivedAt: null, boardedAt: at("08:12"), alightedAt: null, arrivedAt: null, arrivalEstimated: false, arriveExpectedAt: null,
    } as JourneyNow;
    expect(s.show("08:20", 5, stuck, false).view).toBeNull();
    expect(s.show("08:20", 5, stuck, true).view?.moment).toBe("riding");
  });
});
