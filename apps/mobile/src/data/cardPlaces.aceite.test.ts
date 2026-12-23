/// <reference types="node" />
// Aceite do contrato v1-e4-12, item 0 (parecer do v1-e4-11b): a espera do toque duplo só recomeça quando um lugar do cartão troca
// de botão, e dura 500 ms. Escrito pela coordenação; o worker não o altera. Dados inventados (D-091); rede em `registroFixture.ts`.
import { describe, expect, it } from "vitest";
import { homeJourneyCard } from "./homeJourney";
import type { JourneyCardView, JourneyNow, JourneyPlan } from "./journeyView";
import { matchNetworkOf } from "./records";
import { THURSDAY, fixture, lineId, lisbon, stopId } from "./registroFixture";
import { buildTripCard } from "./rideView";
import { TAP_GUARD_MS, buttonPlaces, createTapGuard } from "./tapGuard";
import { tripRide } from "./tripRide";

const MIN = 60_000;
const T = Date.UTC(2027, 0, 14, 8, 0);
const at = (minutes: number) => T + minutes * MIN;
const plan: JourneyPlan = {
  version: 1, originPlaceId: "casa", destinationPlaceId: "facul", destinationName: "Facul", destinationLat: 39.7, destinationLon: -8.8,
  optionId: "o", lineId: "line-1", lineCode: "1", patternId: "p", tripId: "t", serviceDate: "2027-01-14",
  board: { patternStopId: "ps3", stopId: "s3", name: "Ponto A", position: 3 },
  alight: { patternStopId: "ps9", stopId: "s9", name: "Ponto B", position: 9 },
  walkToStopMin: 5, walkToPlaceMin: 4, leaveAt: at(0), beAtStop: at(5), scheduledAt: at(10),
  early: at(7), usual: at(12), until: at(16), arriveAt: at(40), arriveUntil: at(46), fromRecords: true,
};
const before = (state: JourneyNow["state"], minute: number): JourneyCardView =>
  homeJourneyCard({
    journey: {
      id: "j", state, outcome: null, plan, rideId: null, boardPatternStopId: "ps3", alightPatternStopId: null, leftOriginAt: at(0), stopArrivedAt: null,
      boardedAt: null, alightedAt: null, arrivedAt: null, arrivalEstimated: false, arriveExpectedAt: null,
    },
    now: at(minute),
    openRide: false,
  })!;

/** O cartão na tela, com a trava como `useCardHold` a liga: segura ao entrar e quando os lugares mudam. */
function screen() {
  const guard = createTapGuard();
  let places: string | null = null;
  return {
    show: (next: string, now: number) => {
      if (next !== places) guard.hold(now);
      places = next;
    },
    tap: (now: number) => guard.take(now),
  };
}

/** Embarque às 08:12 na Arrabalde; paragens às 08:22, 08:33, 08:44, 08:54 e 09:05. */
async function onBoard() {
  const { data } = await fixture();
  const boarding = { stopId: stopId("A"), lineId: lineId("1"), observedAt: lisbon(THURSDAY, "08:12"), observedEndAt: null, kind: "boarded" as const, mode: "live" as const };
  return (chosenPosition: number | null, now: number) => {
    const card = buildTripCard("r", boarding, data, matchNetworkOf(data), [], now)!;
    const trip = tripRide({ card, data, chosenPosition, now })!;
    return { view: homeJourneyCard({ journey: null, now, openRide: true, ride: trip.view })!, rows: trip.stops.collapsed };
  };
}

describe("a espera do toque duplo", () => {
  it("dura 500 ms", () => {
    expect(TAP_GUARD_MS).toBe(500);
  });

  it("No ponto que vira atrasado, e depois já deveria ter passado, não recomeça: Registrar embarque vale na hora", () => {
    const phone = screen();
    phone.show(buttonPlaces(before("at_stop", 6), null), at(6));
    for (const [minute, moment] of [[13, "late"], [17, "overdue"]] as const) {
      const card = before("at_stop", minute);
      expect(card.moment).toBe(moment);
      expect(buttonPlaces(card, null)).toBe("board miss cancel");
      phone.show(buttonPlaces(card, null), at(minute));
      expect(phone.tap(at(minute) + 1)).toBe(true);
    }
  });

  it("Cheguei ao ponto virando Registrar embarque recomeça, mesmo com a gravação lenta", () => {
    for (const saving of [30, 300, 499, 501, 2000, 8000]) {
      const phone = screen();
      phone.show(buttonPlaces(before("walking_to_stop", 1), null), at(0));
      expect(phone.tap(at(1))).toBe(true);
      const arrived = at(1) + saving;
      expect(phone.tap(at(1) + Math.min(saving - 1, 250))).toBe(false); // o segundo toque, ainda no botão velho
      phone.show(buttonPlaces(before("at_stop", 6), null), arrived);
      expect(phone.tap(arrived + 1)).toBe(false); // e no novo, assim que ele aparece
      expect(phone.tap(arrived + 499)).toBe(false);
      expect(phone.tap(arrived + 500)).toBe(true);
    }
  });

  it("Registrar embarque virando o cartão a bordo também segura, no Início e na tela cheia", async () => {
    const { view, rows } = (await onBoard())(5, lisbon(THURSDAY, "08:13"));
    const old = buttonPlaces(before("at_stop", 6), null);
    expect(buttonPlaces(view, null)).not.toBe(old);
    expect(buttonPlaces(view, rows)).not.toBe(old);
  });
});

describe("Desci aqui a bordo nunca é engolido", () => {
  it("em cada minuto da viagem, com os números mudando, o toque na mesma hora vale", async () => {
    const show = await onBoard();
    for (const chosen of [5, 7, null]) {
      const phone = screen();
      let places: string | null = null;
      let held = 0;
      const texts = new Set<string>();
      for (let now = lisbon(THURSDAY, "08:13"); now <= lisbon(THURSDAY, "09:20"); now += MIN) {
        const { view } = show(chosen, now);
        const next = buttonPlaces(view, null);
        texts.add(JSON.stringify([view.phrase, view.lines]));
        phone.show(next, now);
        if (next === places) expect(phone.tap(now + 1)).toBe(true);
        else held++;
        places = next;
      }
      expect(texts.size).toBeGreaterThan(3);
      // Só ao entrar e, com a descida escolhida, quando "Desci aqui" vira o botão cheio e passa para a frente de "Descer em".
      expect(held).toBe(chosen === null ? 1 : 2);
    }
  });

  it("escolher ou trocar a descida não troca botão de lugar", async () => {
    const show = await onBoard();
    const now = lisbon(THURSDAY, "08:20");
    expect(new Set([null, 4, 5, 7].map((c) => buttonPlaces(show(c, now).view, null))).size).toBe(1);
  });

  it("na tela cheia, uma linha de paragens que some faz os botões subirem: a espera recomeça", async () => {
    const show = await onBoard();
    const [two, one] = ["08:20", "08:24"].map((time) => show(5, lisbon(THURSDAY, time)));
    expect(two!.rows.map((r) => r.kind)).not.toEqual(one!.rows.map((r) => r.kind));
    expect(buttonPlaces(two!.view, null)).toBe(buttonPlaces(one!.view, null));
    expect(buttonPlaces(two!.view, two!.rows)).not.toBe(buttonPlaces(one!.view, one!.rows));
  });
});
