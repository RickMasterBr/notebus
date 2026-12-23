// Aceite do contrato v1-e4-12 (D-574): a Régua da tela cheia. Escrito pela coordenação; o worker não o altera. Dados inventados.
import type { PassageRecord } from "@notebus/domain";
import { describe, expect, it } from "vitest";
import { homeJourneyCard } from "./homeJourney";
import { journeyFullRuler } from "./journeyFullRuler";
import type { JourneyNow, JourneyPlan } from "./journeyView";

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
const journey = (over: Partial<JourneyNow> = {}): JourneyNow => ({
  id: "j", state: "planned", outcome: null, plan, rideId: null, boardPatternStopId: "ps3", alightPatternStopId: null,
  leftOriginAt: null, stopArrivedAt: null, boardedAt: null, alightedAt: null, arrivedAt: null, arrivalEstimated: false, arriveExpectedAt: null, ...over,
});
const record = (deviation: number, over: Partial<PassageRecord> = {}): PassageRecord => ({
  deviation, observedAt: at(-10_000), serviceDate: "2027-01-07", dayType: "weekday" as PassageRecord["dayType"], tripId: "t", patternId: "p",
  position: 3, stopId: "s3", matchStatus: "auto", mode: "live", kind: "boarded", ...over,
});

describe("a Régua da tela cheia", () => {
  it("diz o mesmo que a do cartão, em cada minuto dos momentos de antes do ônibus", () => {
    const states: Partial<JourneyNow>[] = [
      {}, { state: "walking_to_stop", leftOriginAt: at(1) }, { state: "at_stop", stopArrivedAt: at(6) },
      { plan: { ...plan, walkToStopMin: null } }, { plan: { ...plan, fromRecords: false }, state: "at_stop", stopArrivedAt: at(4) },
    ];
    let seen = 0;
    for (const over of states) {
      for (let m = -90; m < 60; m++) {
        const j = journey(over);
        const card = homeJourneyCard({ journey: j, now: at(m), openRide: false });
        if (!card) continue;
        seen++;
        const full = journeyFullRuler({ journey: j, moment: card.moment, now: at(m), records: [] })!.ruler;
        expect([full.a11y, full.note, full.outline, full.gray === null, full.barLabel]).toEqual([card.ruler!.a11y, card.ruler!.note, card.ruler!.outline, card.ruler!.gray === null, card.ruler!.barLabel]);
      }
    }
    expect(seen).toBeGreaterThan(300);
  });

  it("marca a tabela, o agora e as três horas escritas", () => {
    const full = journeyFullRuler({ journey: journey(), moment: "planned", now: at(-2), records: [] })!;
    expect(full.tableText).toBe("08:10");
    expect(full.nowText).toBe("07:58");
    expect(full.ruler.full?.hours).toBe("não antes de 08:07 · costuma 08:12 · até 08:16");
    expect(full.ruler.full!.now).toBeLessThan(full.ruler.you);
  });

  it("muito antes da hora o agora não aparece nem encolhe a barra", () => {
    const early = journeyFullRuler({ journey: journey(), moment: "planned", now: at(-120), records: [] })!;
    expect(early.nowText).toBeNull();
    expect(early.ruler.bar.to - early.ruler.bar.from).toBeGreaterThan(0.2);
  });

  it("os pontinhos são só os registros deste ônibus neste ponto, na hora em que passaram, sem os muito fora", () => {
    const records = [record(2), record(-1), record(60), record(2, { tripId: "outra" }), record(2, { position: 4 })];
    const full = journeyFullRuler({ journey: journey(), moment: "planned", now: at(-2), records })!.ruler;
    expect(full.full!.records).toHaveLength(2);
    expect(full.full!.records[0]).toBeCloseTo(full.badge, 6); // tabela 08:10 + 2 = o "costuma"
  });

  it("a bordo, sem plano ou sem Jornada não há Régua (D-570)", () => {
    expect(journeyFullRuler({ journey: journey(), moment: "riding", now: at(15), records: [] })).toBeNull();
    expect(journeyFullRuler({ journey: journey({ plan: null }), moment: "at_stop", now: at(8), records: [] })).toBeNull();
    expect(journeyFullRuler({ journey: null, moment: "planned", now: at(0), records: [] })).toBeNull();
  });
});
