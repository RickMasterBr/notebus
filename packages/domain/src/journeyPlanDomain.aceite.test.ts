/**
 * Aceite do contrato v1-e4-09 (D-564 a D-573, D-577), parte do domínio: a Jornada com plano. Troca, prazos pela hora do ônibus,
 * chegada pela hora e a volta ao desfazer. Escrito pela coordenação antes do despacho (D-456): falha na base e passa depois.
 */
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { newJourney, planDeadline, reduce, reducePlan, type Journey, type JourneyEvent, type JourneyPlanEvent, type JourneyPlanHours, type StopRef } from "./journey.ts";

const M = 60_000;
const S = (i: number): StopRef => ({ patternStopId: `ps-${i}`, position: i });
const HOURS: JourneyPlanHours = { untilMs: 100 * M, arriveMs: 140 * M };
const plan = (): Journey => newJourney("j", 0, S(2), S(5), { name: "Facul", lat: null, lon: null });
const run = (j: Journey, ...events: JourneyEvent[]): Journey => events.reduce((cur, e) => reduce(cur, e, { shadow: {}, stopDist: {} }).journey, j);
const leave: JourneyEvent = { type: "leave", atMs: 10 * M, source: "tap" };
const atStop: JourneyEvent = { type: "stop_reached", atMs: 20 * M, stop: S(2), source: "tap" };
const board: JourneyEvent = { type: "board_tap", atMs: 30 * M, stop: S(3) };
const alight: JourneyEvent = { type: "alight_tap", atMs: 60 * M, stop: S(6) };
const place: JourneyEvent = { type: "place_reached", atMs: 70 * M, source: "tap" };

describe("Jornada com plano: troca", () => {
  it("fecha como trocada em qualquer momento aberto, e desfazer a troca devolve a Jornada de antes, igual", () => {
    for (const j of [plan(), run(plan(), leave), run(plan(), leave, atStop), run(plan(), board), run(plan(), board, alight)]) {
      const closed = reducePlan(j, { type: "replaced", atMs: 90 * M });
      expect(closed).toMatchObject({ state: "done", outcome: "replaced", enteredAtMs: 90 * M });
      expect(reducePlan(closed, { type: "replace_undone", atMs: 91 * M })).toEqual(j);
    }
  });
  it("Jornada encerrada não troca, e só a trocada tem troca a desfazer", () => {
    const done = run(plan(), board, alight, place);
    expect(reducePlan(done, { type: "replaced", atMs: 90 * M })).toEqual(done);
    expect(reducePlan(done, { type: "replace_undone", atMs: 90 * M })).toEqual(done);
  });
});

describe("Jornada com plano: a hora encerra", () => {
  it("Planejada vence depois do minuto do 'até'; quem já saiu, 30 minutos depois do 'até'; a bordo a hora não encerra", () => {
    expect(planDeadline(plan(), HOURS)).toEqual({ type: "plan_expired", atMs: 101 * M });
    expect(planDeadline(run(plan(), leave), HOURS)).toEqual({ type: "plan_expired", atMs: 130 * M });
    expect(planDeadline(run(plan(), leave, atStop), HOURS)).toEqual({ type: "plan_expired", atMs: 130 * M });
    expect(planDeadline(run(plan(), board), HOURS)).toBeNull();
    expect(planDeadline(run(plan(), board, alight, place), HOURS)).toBeNull();
  });
  it("a pé, chega na hora prevista e fica marcada como estimada; sem tempo a pé, vence 45 minutos depois da descida sem inventar chegada", () => {
    const j = run(plan(), board, alight);
    expect(planDeadline(j, HOURS)).toEqual({ type: "arrived_by_clock", atMs: 140 * M });
    expect(reducePlan(j, { type: "arrived_by_clock", atMs: 140 * M })).toMatchObject({ state: "done", outcome: "arrived", arrivedAtMs: 140 * M, arrivalEstimated: true });
    const late = planDeadline(j, { ...HOURS, arriveMs: null })!;
    expect(late).toEqual({ type: "plan_expired", atMs: 105 * M });
    expect(reducePlan(j, late)).toMatchObject({ state: "done", outcome: "expired", arrivedAtMs: null, arrivalEstimated: false });
  });
  it("o toque em 'Cheguei' é medido, não estimado", () => {
    expect(run(plan(), board, alight, place)).toMatchObject({ outcome: "arrived", arrivedAtMs: 70 * M, arrivalEstimated: false });
  });
});

describe("Jornada com plano: desfazer", () => {
  const undo = (to: "before" | "at_stop"): JourneyPlanEvent => ({ type: "boarding_undone", atMs: 31 * M, boardStop: S(2), to });
  it("embarque desfeito volta ao momento de antes, com o ponto do plano e a hora do toque em 'Cheguei ao ponto'", () => {
    expect(reducePlan(run(plan(), board), undo("before"))).toMatchObject({ state: "planned", boardStop: S(2), boardedAtMs: null });
    expect(reducePlan(run(plan(), leave, board), undo("before"))).toMatchObject({ state: "walking_to_stop", leftOriginAtMs: 10 * M });
    expect(reducePlan(run(plan(), leave, atStop, board), undo("before"))).toMatchObject({ state: "at_stop", stopArrivedAtMs: 20 * M });
  });
  it("'Não embarquei' volta sempre ao ponto, sem inventar a hora em que chegou lá", () => {
    expect(reducePlan(run(plan(), board), undo("at_stop"))).toMatchObject({ state: "at_stop", stopArrivedAtMs: null, boardedAtMs: null });
  });
  it("descida desfeita volta a bordo com a descida do plano, também depois de concluída", () => {
    for (const j of [run(plan(), board, alight), run(plan(), board, alight, place)])
      expect(reducePlan(j, { type: "alighting_undone", atMs: 71 * M })).toMatchObject({ state: "riding", outcome: null, boardedAtMs: 30 * M, alightStop: S(5), alightedAtMs: null, arrivedAtMs: null, arrivalEstimated: false });
    expect(reducePlan(plan(), { type: "alighting_undone", atMs: 1 })).toEqual(plan());
  });
});

describe("Jornada com plano: propriedade", () => {
  it("nenhum evento de plano inventa embarque, descida ou hora de chegada ao ponto, nem altera a Jornada recebida", () => {
    const at = fc.nat(200 * M);
    const tap = fc.constantFrom(leave, atStop, board, alight, place, { type: "gave_up_tap", atMs: 80 * M } as JourneyEvent);
    const planned: fc.Arbitrary<JourneyPlanEvent> = fc.tuple(at, fc.nat(6)).map(([atMs, k]): JourneyPlanEvent => {
      if (k === 0) return { type: "boarding_undone", atMs, boardStop: S(2), to: "before" };
      if (k === 1) return { type: "boarding_undone", atMs, boardStop: S(2), to: "at_stop" };
      return { type: (["replaced", "replace_undone", "plan_expired", "arrived_by_clock", "alighting_undone"] as const)[k - 2]!, atMs };
    });
    fc.assert(
      fc.property(fc.array(tap, { maxLength: 6 }), fc.array(planned, { maxLength: 6 }), (taps, events) => {
        const start = Object.freeze(run(plan(), ...taps));
        let j: Journey = start;
        for (const e of events) {
          j = reducePlan(Object.freeze(j), e);
          expect([null, start.boardedAtMs]).toContain(j.boardedAtMs);
          expect([null, start.alightedAtMs]).toContain(j.alightedAtMs);
          expect([null, start.stopArrivedAtMs]).toContain(j.stopArrivedAtMs);
          expect(j.state === "done").toBe(j.outcome !== null);
        }
      }),
      { numRuns: 500 },
    );
  });
});
