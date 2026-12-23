/// <reference types="node" />
/**
 * Duas lacunas de teste do v1-e4-09b, achadas na revisão dele: "Perdi" antes de sair e a descida já escolhida na viagem.
 * O código já estava certo; aqui só se fixa. Dados inventados (D-091); a rede está em `registroFixture.ts`.
 */
import { gotoCards, type BusCandidate } from "@notebus/domain";
import { describe, expect, it } from "vitest";
import { place } from "../db/schema";
import { schedulerFixture } from "../notifications/schedulerFixture";
import { buildGotoInput } from "./gotoData";
import { missedBus, startJourney } from "./journeyActions";
import { reconcileJourneys } from "./journeyFromRides";
import { planFromCandidate } from "./journeyPlan";
import { loadJourney } from "./journeyStore";
import { THURSDAY, lineId, lisbon, stopId, tripIdOf } from "./registroFixture";
import { chooseTripAlightChoice, readTripAlightChoice } from "./tripAlightChoice";

const at = (hhmm: string) => lisbon(THURSDAY, hhmm, "00");

async function planned() {
  const f = await schedulerFixture();
  const places = await f.db.select().from(place);
  const input = (await buildGotoInput(f.routeId, at("07:50"), f.data, f.db))!;
  const card = gotoCards(input).find((c): c is BusCandidate => c.kind === "bus" && c.tripId === tripIdOf("1", "0810"))!;
  const plan = planFromCandidate(card, input, f.data, places.find((p) => p.id === f.casaId)!, places.find((p) => p.id === f.faculId)!)!;
  expect(await startJourney(f.db, plan, at("07:50"))).toBe(true);
  return { ...f, plan, id: (await loadJourney(f.db))!.id };
}

describe("lacunas de teste do v1-e4-09b", () => {
  it("'Perdi' não vale na Planejada: a Jornada segue como estava", async () => {
    const s = await planned();
    expect(await missedBus(s.db, s.id, at("07:55"))).toBe(false);
    expect(await loadJourney(s.db)).toMatchObject({ id: s.id, state: "planned", outcome: null });
  });

  it("a descida já escolhida na viagem não é trocada pela do plano", async () => {
    const s = await planned();
    const { rideId } = await s.registro.board({ stopId: stopId("A"), lineId: lineId("1"), at: at("08:12") });
    await s.registro.refreshDeductions(at("08:13"));
    const other = s.plan.alight.position - 1;
    await chooseTripAlightChoice(s.db, rideId, other, at("08:13"));
    await reconcileJourneys(s.db, at("08:14"));
    expect(await loadJourney(s.db)).toMatchObject({ id: s.id, state: "riding", rideId });
    expect(await readTripAlightChoice(s.db)).toEqual({ rideId, position: other });
  });
});
