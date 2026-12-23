// Aceite do contrato v1-e4-12, item 0 (parecer do v1-e4-10): "a bordo" só com viagem aberta, a Concluída lida uma vez só, e as
// lacunas de teste daquele contrato. Escrito pela coordenação; o worker não o altera. Dados inventados (D-091).
import { describe, expect, it } from "vitest";
import { journeyStops } from "./journeyStops";
import { journeySummary } from "./journeySummary";
import { type JourneyNow, type JourneyPlan, type JourneyViewInput, journeyCard, journeyMoment, journeyPill } from "./journeyView";
import { timeRuler } from "./timeRuler";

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
const input = (over: Partial<JourneyViewInput>): JourneyViewInput => ({ journey: null, now: at(0), openRide: false, ride: null, alightName: null, tableDiffMin: null, ...over });
const row = (position: number, minute: number) => ({ position, stopId: `s${position}`, name: `P${position}`, time: "08:20", approximate: false, number: null, minute });

describe("a bordo só com viagem aberta", () => {
  it("a Jornada que ficou riding ou alighting com a viagem fechada não mostra cartão nem pílula, com ou sem plano", () => {
    for (const state of ["riding", "alighting"] as const) {
      for (const p of [plan, null]) {
        const j = journey({ state, plan: p, rideId: "r", boardedAt: at(12) });
        for (const minute of [8, 13, 20, 60, 180]) {
          expect(journeyMoment(j, at(minute), { openRide: false, nextIsAlight: false })).toBeNull();
          expect(journeyMoment(j, at(minute), { openRide: false, nextIsAlight: true })).toBeNull();
          expect(journeyCard(input({ journey: j, now: at(minute) }))).toBeNull();
          expect(journeyPill(input({ journey: j, now: at(minute) }))).toBeNull();
        }
        expect(journeyMoment(j, at(20), { openRide: true, nextIsAlight: false })).toBe("riding");
        expect(journeyMoment(j, at(20), { openRide: true, nextIsAlight: true })).toBe("alighting");
      }
    }
  });
});

describe("o VoiceOver da Concluída", () => {
  it("lê o total e a tabela uma vez só, e o cartão continua a mostrá-los", () => {
    const done = journey({ state: "done", outcome: "arrived", leftOriginAt: at(0), stopArrivedAt: at(5), boardedAt: at(12), alightedAt: at(40), arrivedAt: at(44) });
    const card = journeyCard(input({ journey: done, now: at(45), tableDiffMin: 2 }))!;
    expect(card.lines).toEqual(["44 min porta a porta", "2 min depois da tabela"]);
    for (const text of card.lines) expect(card.a11y.split(text)).toHaveLength(2);
  });
});

describe("lacunas de teste do v1-e4-10 (o código já estava certo)", () => {
  it("você: depois da hora de sair, a bolinha anda; na A caminho, é a saída mais o tempo a pé", () => {
    const slack = (over: Partial<JourneyNow>, minute: number) => journeyCard(input({ journey: journey(over), now: at(minute) }))!.ruler!.note?.text;
    expect(slack({}, -5)).toBe("2 min de folga");
    expect(slack({}, 1)).toBe("1 min de folga");
    expect(slack({ state: "walking_to_stop", leftOriginAt: at(-3) }, 0)).toBe("5 min de folga");
  });

  it("adiantado também aparece a bordo", () => {
    const stops = journeyStops({ rows: [row(4, 500), row(5, 510)], board: { position: 3, name: "P3", time: "08:12" }, chosenPosition: 5, nowMinute: 495 });
    expect(journeyCard(input({ openRide: true, ride: { lineCode: "1", stops, delayMin: -3 } }))!.lines[1]).toBe("faltam 2 paragens · 3 min adiantado");
  });

  it("Régua: faixa de zero minuto sem tracejado, frase própria no VoiceOver, e a janela nunca passa de 10 minutos de ampliação", () => {
    const flat = timeRuler({ early: at(12), usual: at(12), until: at(12), fromRecords: true, you: at(10), atStop: false, late: false, lineCode: "1" });
    expect(flat.tail).toBeNull();
    expect(flat.tailLabel).toBeNull();
    expect(flat.a11y).toContain("Costuma passar às 08:12;");
    expect(flat.badge - flat.you).toBeCloseTo(0.9 * 0.2, 6);
  });

  it("porta a porta: sem Cheguei ao ponto a espera é suposta; a chegada sem toque marca o trecho final", () => {
    const base = { plan: { walkToStopMin: 5, walkToPlaceMin: 4 }, leftOriginAt: at(0), stopArrivedAt: null, boardedAt: at(12), alightedAt: at(40), arrivedAt: at(44), arrivalEstimated: true, tableDiffMin: null };
    const legs = (over: object) => journeySummary({ ...base, ...over })!.legs.map((l) => [l.kind, l.approximate]);
    expect(legs({})).toEqual([["walk_to_stop", true], ["wait", true], ["bus", false], ["walk_to_place", true]]);
    expect(legs({ stopArrivedAt: at(6), arrivalEstimated: false })).toEqual([["walk_to_stop", false], ["wait", false], ["bus", false], ["walk_to_place", false]]);
    expect(legs({ leftOriginAt: null, stopArrivedAt: at(6) })[1]).toEqual(["wait", false]);
  });

  it("paragem do embarque ou de antes dele não entra na linha", () => {
    const stops = journeyStops({ rows: [row(2, 480), row(3, 492), row(4, 500)], board: { position: 3, name: "P3", time: "08:12" }, chosenPosition: null, nowMinute: 470 });
    expect(stops.dots.map((d) => d.position)).toEqual([4]);
    expect(stops.next?.position).toBe(4);
  });
});
