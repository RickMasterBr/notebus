/**
 * Aceite do contrato v1-e4-03 (D-552, D-553; ADR-0010 §2.3): a viagem que expira leva a Jornada a `done`/`expired`.
 * O evento novo `ride_expired` só age em `riding` e `alighting` (a viagem aberta); nos outros estados a viagem já foi
 * fechada ou ainda não existe, e a Jornada não muda. Escrito pela coordenação antes do despacho (D-456); tem de falhar na
 * base (o evento não existe) e passar depois, sem alterar os 16 testes do contrato v1-e4-01.
 */
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { newJourney, reduce, type Ctx, type Effect, type Journey, type JourneyEvent, type StopRef } from "./journey.ts";

const M = 60_000;
const S = (i: number): StopRef => ({ patternStopId: `ps-${i}`, position: i });
const STOP_DIST: Record<string, number> = Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`ps-${i}`, i * 430]));
const ctx: Ctx = { shadow: {}, stopDist: STOP_DIST };
const fresh = (alightPos: number | null = 24): Journey => newJourney("j", 0, S(1), alightPos === null ? null : S(alightPos));
const run = (j: Journey, events: JourneyEvent[]): Journey => events.reduce((cur, e) => reduce(cur, e, ctx).journey, j);
const expired = (atMs: number): JourneyEvent => ({ type: "ride_expired", atMs });
const types = (fx: Effect[]): string[] => fx.map((e) => e.type);

const riding = (): Journey => run(fresh(), [{ type: "board_tap", atMs: 1 * M, stop: S(1) }]);
const alighting = (): Journey => run(riding(), [{ type: "progress", atMs: 20 * M, progressM: STOP_DIST["ps-24"]! - 100, etaAlightS: null }]);

describe("Jornada: a viagem que expira (ride_expired)", () => {
  it("a bordo: termina como expirada, mantém o embarque e desarma tudo, sem gravar no caderno", () => {
    const before = riding();
    expect(before.state).toBe("riding");
    const step = reduce(before, expired(200 * M), ctx);
    expect(step.journey.state).toBe("done");
    expect(step.journey.outcome).toBe("expired");
    expect(step.journey.boardStop).toEqual(before.boardStop);
    expect(step.journey.boardedAtMs).toBe(before.boardedAtMs);
    expect(step.journey.enteredAtMs).toBe(200 * M);
    expect(step.journey.prev).toBeNull();
    expect(types(step.effects)).toEqual(expect.arrayContaining(["disarm_region", "sampling"]));
    expect(step.effects.filter((e) => e.type === "disarm_region")).toHaveLength(3);
    expect(step.effects).toContainEqual({ type: "sampling", mode: "off" });
    expect(types(step.effects)).not.toContain("commit_buffer");
  });

  it("descendo: também termina como expirada", () => {
    const before = alighting();
    expect(before.state).toBe("alighting");
    const step = reduce(before, expired(200 * M), ctx);
    expect(step.journey.state).toBe("done");
    expect(step.journey.outcome).toBe("expired");
    expect(types(step.effects)).not.toContain("commit_buffer");
  });

  it("nos outros estados a Jornada não muda e não há efeito", () => {
    const planned = fresh();
    const walking = run(planned, [{ type: "leave", atMs: 1 * M, source: "tap" }]);
    const atStop = run(planned, [{ type: "stop_reached", atMs: 2 * M, stop: S(1), source: "tap" }]);
    const toPlace = run(riding(), [{ type: "alight_tap", atMs: 30 * M, stop: S(24) }]);
    const done = run(toPlace, [{ type: "place_reached", atMs: 31 * M, source: "tap" }]);
    for (const [name, j] of Object.entries({ planned, walking, atStop, toPlace, done })) {
      const step = reduce(j, expired(500 * M), ctx);
      expect(step.journey, name).toEqual(j);
      expect(step.effects, name).toEqual([]);
    }
    expect(walking.state).toBe("walking_to_stop");
    expect(atStop.state).toBe("at_stop");
    expect(toPlace.state).toBe("walking_to_place");
    expect(done.state).toBe("done");
    expect(done.outcome).toBe("arrived");
  });

  it("repetir o evento depois de concluída não muda nada", () => {
    const first = reduce(riding(), expired(200 * M), ctx).journey;
    const again = reduce(first, expired(300 * M), ctx);
    expect(again.journey).toEqual(first);
    expect(again.effects).toEqual([]);
  });

  it("propriedade: depois de qualquer sequência, ride_expired nunca grava no caderno e só deixa a Jornada igual ou expirada", () => {
    const stop = fc.integer({ min: 1, max: 30 }).map(S);
    const event: fc.Arbitrary<JourneyEvent> = fc.oneof(
      fc.record({ type: fc.constant("leave" as const), atMs: fc.nat(100 * M), source: fc.constant("tap" as const) }),
      fc.record({ type: fc.constant("stop_reached" as const), atMs: fc.nat(100 * M), stop, source: fc.constant("tap" as const) }),
      fc.record({ type: fc.constant("board_tap" as const), atMs: fc.nat(100 * M), stop }),
      fc.record({ type: fc.constant("alight_tap" as const), atMs: fc.nat(100 * M), stop }),
      fc.record({ type: fc.constant("progress" as const), atMs: fc.nat(100 * M), progressM: fc.nat(13_000), etaAlightS: fc.constant(null) }),
      fc.record({ type: fc.constant("place_reached" as const), atMs: fc.nat(100 * M), source: fc.constant("tap" as const) }),
      fc.record({ type: fc.constant("gave_up_tap" as const), atMs: fc.nat(100 * M) }),
    );
    fc.assert(
      fc.property(fc.array(event, { maxLength: 12 }), (events) => {
        const j = run(fresh(), events);
        const step = reduce(j, expired(1_000 * M), ctx);
        expect(types(step.effects)).not.toContain("commit_buffer");
        const unchanged = JSON.stringify(step.journey) === JSON.stringify(j);
        const closed = step.journey.state === "done" && step.journey.outcome === "expired";
        expect(unchanged || closed).toBe(true);
        if (closed && !unchanged) expect(j.state === "riding" || j.state === "alighting").toBe(true);
      }),
      { numRuns: 300 },
    );
  });
});
