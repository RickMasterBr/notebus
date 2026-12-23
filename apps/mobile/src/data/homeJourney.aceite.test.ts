// Aceite do contrato v1-e4-11b (D-564 a D-569, D-577): que Jornada vira cartão no Início, o embarque de um toque e a gaveta.
// Escrito pela coordenação; o worker não o altera. Dados inventados (D-091).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { containerHeightOf, snapHeight } from "../sheets/scrollInset";
import { HOME_MOMENTS, boardChoiceOf, homeJourneyCard, journeySmallMax } from "./homeJourney";
import { cardPending, homeSmallDetent } from "./homeSmallDetent";
import type { JourneyNow, JourneyPlan } from "./journeyView";

const MIN = 60_000;
/** 14/01/2027, 08:00 em Lisboa. */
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
  leftOriginAt: null, stopArrivedAt: null, boardedAt: null, alightedAt: null, arrivedAt: null, arrivalEstimated: false, arriveExpectedAt: null,
  ...over,
});
const show = (over: Partial<JourneyNow>, minute: number, openRide = false) => homeJourneyCard({ journey: journey(over), now: at(minute), openRide });
const ids = (card: ReturnType<typeof show>) => card?.buttons.map((b) => b.id);

describe("o cartão da Jornada no Início", () => {
  it("telas 1, 2, 3 e 3b: momento, frase e botões aprovados", () => {
    const planned = show({}, -5);
    expect(planned?.moment).toBe("planned");
    expect(planned?.phrase).toBe("Saia às 08:00 para pegar a L1 das 08:10.");
    expect(ids(planned)).toEqual(["leave", "change", "cancel"]);

    const walking = show({ state: "walking_to_stop", leftOriginAt: at(0) }, 2);
    expect(walking?.moment).toBe("walking");
    expect(ids(walking)).toEqual(["reach", "cancel"]);

    const byClock = show({ state: "walking_to_stop", leftOriginAt: at(0) }, 5);
    expect(byClock?.moment).toBe("at_stop");
    expect(byClock?.title).toBe("No ponto");
    expect(ids(byClock)).toEqual(["board", "miss", "cancel"]);

    const late = show({ state: "at_stop", stopArrivedAt: at(6) }, 14);
    expect(late?.moment).toBe("late");
    expect(late?.phrase).toBe("Seu ônibus está 2 minutos atrasado.");
    expect(late?.big).toBe("até 08:16");
    expect(show({ state: "at_stop", stopArrivedAt: at(6) }, 17)?.moment).toBe("overdue");
  });

  it("sem Jornada, com viagem aberta fora da tabela, a bordo sem viagem aberta ou vencida, o Início fica como sempre; a pé e concluída têm cartão (v1-e4-13)", () => {
    expect(homeJourneyCard({ journey: null, now: T, openRide: false })).toBeNull();
    expect(show({ state: "at_stop", stopArrivedAt: at(6) }, 8, true)).toBeNull();
    expect(show({ state: "riding", boardedAt: at(12) }, 15)).toBeNull();
    expect(show({ state: "walking_to_place", alightedAt: at(40), arriveExpectedAt: at(44) }, 41)?.moment).toBe("to_place");
    expect(show({ state: "done", outcome: "arrived", arrivedAt: at(44) }, 45)?.moment).toBe("done");
    expect(show({}, 17)).toBeNull();
    expect(show({ state: "at_stop", stopArrivedAt: at(6) }, 46)).toBeNull();
    expect(HOME_MOMENTS).toEqual(["planned", "walking", "at_stop", "late", "overdue", "riding", "alighting", "to_place", "done"]);
  });

  it("Jornada que ficou a bordo com a viagem já fechada (descida não identificada, sem plano) não prende cartão nenhum", () => {
    const stuck = { state: "riding" as const, plan: null, rideId: "r", boardedAt: at(12) };
    for (const minute of [13, 60, 24 * 60]) expect(show(stuck, minute)).toBeNull();
    expect(show({ state: "alighting", rideId: "r", boardedAt: at(12) }, 40)).toBeNull();
  });

  it("Registrar embarque leva a linha, o ponto e a viagem do plano", () => {
    expect(boardChoiceOf(plan, "#7CB342", at(9))).toMatchObject({
      lineId: "line-1", code: "1", color: "#7CB342", patternId: "p", position: 3, tripId: "t", time: "08:12", minutesAhead: 3, confidence: "low",
    });
    expect(boardChoiceOf({ ...plan, fromRecords: false }, "#7CB342", at(9)).confidence).toBe("estimated");
  });
});

describe("o detent pequeno com a Jornada (D-577, FN-15, FN-20)", () => {
  const base = { handleHeight: 24, cardHeight: 0, pillHeight: 44, insetBottom: 34, margin: 16, fallback: 120 };
  const height = fc.double({ min: 1, max: 1200, noNaN: true });

  it("sem Jornada a conta é a de sempre", () => {
    fc.assert(
      fc.property(height, height, height, (handleHeight, cardHeight, pillHeight) => {
        const input = { ...base, handleHeight, cardHeight, pillHeight };
        const today = handleHeight + cardHeight + pillHeight + base.insetBottom + base.margin;
        return homeSmallDetent(input) === today && homeSmallDetent({ ...input, journeyMax: null }) === today;
      }),
    );
  });

  it("cabe a frase e o cartão, sem a busca, e a altura da busca não mexe no encaixe", () => {
    const input = { ...base, cardHeight: 300, journeyMax: 380 };
    expect(homeSmallDetent(input)).toBe(24 + 300 + 34);
    expect(homeSmallDetent({ ...input, pillHeight: 44.33 })).toBe(homeSmallDetent(input));
  });

  it("nunca encosta no médio, em qualquer tela, com qualquer altura de cartão", () => {
    fc.assert(
      fc.property(fc.integer({ min: 568, max: 1100 }), fc.integer({ min: 0, max: 62 }), height, (windowHeight, insetTop, cardHeight) => {
        const medium = snapHeight("50%", containerHeightOf(windowHeight, insetTop));
        return homeSmallDetent({ ...base, cardHeight, journeyMax: journeySmallMax(medium, 16) }) <= medium - 16;
      }),
    );
  });

  it("a altura espera a medida quando o conteúdo do bloco troca; sem Jornada nunca espera", () => {
    expect(cardPending(true, "journey", "other")).toBe(true);
    expect(cardPending(true, "other", "journey")).toBe(true);
    expect(cardPending(true, "journey", null)).toBe(true);
    expect(cardPending(true, "journey", "journey")).toBe(false);
    expect(cardPending(true, "other", "other")).toBe(false);
    for (const measured of ["journey", "other", null] as const) expect(cardPending(false, "other", measured)).toBe(false);
  });

  it("antes da primeira medida do cartão vale a reserva, não uma gaveta sem cartão", () => {
    expect(homeSmallDetent({ ...base, journeyMax: 380 })).toBe(120);
    expect(homeSmallDetent({ ...base, handleHeight: 0, cardHeight: 300, journeyMax: 380 })).toBe(120);
  });
});
