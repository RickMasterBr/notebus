/**
 * Aceite do contrato v1-e4-01 (ADR-0010, D-550): a Jornada no domínio, portada do Fable (journey.ts e shadow.ts) com
 * `patternStopId` e posição no lugar do índice solto, e com o destino que a pessoa escreveu (D-550, ajuste 2).
 * Escrito pela coordenação antes do despacho (D-456); tem de falhar na base (os arquivos ainda não existem) e passar depois.
 * Adapta os 9 testes de jornada e de sombra do Fable (`jornada.test.ts`); os 6 de sensor (projeção, classificador, portões e
 * buffer) ficam para a E4-2. As 3 propriedades (fast-check) são as do plano da E4-1 (`abertura-e4-preparacao-S-328.md` §5.2).
 */
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  JOURNEY_CONFIG,
  newJourney,
  reduce,
  type Ctx,
  type Destination,
  type Effect,
  type Journey,
  type JourneyEvent,
  type StopRef,
} from "./journey.ts";
import { readyToEnable, scoreShadow } from "./shadow.ts";

const M = 60_000;
/** Paragem do percurso: o identificador do `pattern_stop` e a posição dela no percurso. */
const S = (i: number): StopRef => ({ patternStopId: `ps-${i}`, position: i });
/** Distância (m) de cada paragem ao início do percurso, por `patternStopId`: 51 paragens, 430 m entre uma e outra. */
const STOP_DIST: Record<string, number> = Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`ps-${i}`, i * 430]));
const dist = (i: number): number => STOP_DIST[`ps-${i}`]!;
const ctx = (shadow: Ctx["shadow"] = {}): Ctx => ({ shadow, stopDist: STOP_DIST });
const fresh = (id: string, boardPos: number | null = 1, alightPos: number | null = 24, destination: Destination | null = null): Journey =>
  newJourney(id, 0, boardPos === null ? null : S(boardPos), alightPos === null ? null : S(alightPos), destination);
const run = (j: Journey, events: JourneyEvent[], c: Ctx = ctx()) => {
  const all: Effect[] = [];
  for (const e of events) {
    const s = reduce(j, e, c);
    j = s.journey;
    all.push(...s.effects);
  }
  return { j, fxs: all };
};
const gatesOk = { wasAtStop: true, onPattern: true, timeFitsTrip: true, paceOk: true };

describe("Jornada: a máquina de estados (adaptada do Fable)", () => {
  it("caminho feliz: os sete estados, o destino acompanha a Jornada, e o caderno só recebe passagens depois de consolidar", () => {
    const destino: Destination = { name: "Facul", lat: 39.7347, lon: -8.8215 };
    let j = fresh("j1", 1, 24, destino);
    const seen = [j.state];
    const types: string[] = [];
    const evs: JourneyEvent[] = [
      { type: "leave", atMs: 1 * M, source: "alarm" },
      { type: "stop_reached", atMs: 7 * M, stop: S(1), source: "geofence" },
      { type: "vehicle_confirmed", atMs: 12 * M, onsetAtMs: 10.5 * M, boardStop: S(1), gates: gatesOk },
      { type: "progress", atMs: 13 * M, progressM: 1200, etaAlightS: null },
      { type: "route_consolidated", atMs: 14 * M },
      { type: "progress", atMs: 40 * M, progressM: dist(24) - 380, etaAlightS: 70 },
      { type: "foot_confirmed", atMs: 43 * M, onsetAtMs: 42 * M, nearestStop: S(24), certain: true },
      { type: "place_reached", atMs: 47 * M, source: "geofence" },
    ];
    for (const e of evs) {
      const s = reduce(j, e, ctx());
      j = s.journey;
      seen.push(j.state);
      types.push(...s.effects.map((x) => x.type));
    }
    expect(seen).toEqual(["planned", "walking_to_stop", "at_stop", "riding", "riding", "riding", "alighting", "walking_to_place", "done"]);
    expect(j.outcome).toBe("arrived");
    expect(j.boardedAtMs).toBe(10.5 * M);
    expect(j.alightedAtMs).toBe(42 * M);
    expect(j.boardStop).toEqual(S(1));
    expect(j.alightStop).toEqual(S(24));
    expect(j.destination).toEqual(destino);
    expect(types.indexOf("commit_buffer")).toBeGreaterThan(types.indexOf("open_ride"));
  });

  it("o destino é opcional: sem ele a Jornada nasce com destino nulo (a E4-1 só cria Jornada por toque)", () => {
    expect(fresh("j1b").destination).toBeNull();
    expect(newJourney("j1c", 0, null, null).destination).toBeNull();
  });

  it("portões fechados: veículo confirmado sem ter estado no ponto e sem hora de viagem compatível só pergunta", () => {
    const j0 = fresh("j2");
    const s = reduce(j0, { type: "vehicle_confirmed", atMs: 5 * M, onsetAtMs: 4 * M, boardStop: S(1), gates: { wasAtStop: false, onPattern: true, timeFitsTrip: null, paceOk: null } }, ctx());
    expect(s.journey.state).toBe("planned");
    expect(s.effects).toEqual([{ type: "ask", textKey: "journey.askBoarded" }]);
    const s2 = reduce({ ...j0, state: "at_stop" }, { type: "vehicle_confirmed", atMs: 5 * M, onsetAtMs: 4 * M, boardStop: S(1), gates: { ...gatesOk, paceOk: false } }, ctx());
    expect(s2.journey.state).toBe("at_stop");
  });

  it("saiu do traçado antes de consolidar (era carro, bicicleta, outra linha): volta ao ponto, anula a viagem e descarta o buffer", () => {
    const { j, fxs } = run(fresh("j3"), [
      { type: "stop_reached", atMs: 7 * M, stop: S(1), source: "geofence" },
      { type: "vehicle_confirmed", atMs: 12 * M, onsetAtMs: 10 * M, boardStop: S(1), gates: gatesOk },
      { type: "left_route", atMs: 13 * M },
    ]);
    expect(j.state).toBe("at_stop");
    expect(fxs.some((f) => f.type === "void_ride")).toBe(true);
    expect(fxs.some((f) => f.type === "discard_buffer")).toBe(true);
    expect(fxs.some((f) => f.type === "commit_buffer")).toBe(false);
  });

  it("modo sombra: a transição automática não muda a Jornada e deixa o registro do que teria feito; o toque continua valendo", () => {
    const sh = ctx({ board: true, reach_stop: true, alight: true });
    const a = reduce(fresh("j4"), { type: "stop_reached", atMs: 7 * M, stop: S(1), source: "geofence" }, sh);
    expect(a.journey.state).toBe("planned");
    expect(a.effects).toEqual([{ type: "shadow", transition: "reach_stop", wouldBe: "at_stop", atMs: 7 * M }]);
    const b = reduce(a.journey, { type: "vehicle_confirmed", atMs: 12 * M, onsetAtMs: 10 * M, boardStop: S(1), gates: { ...gatesOk, wasAtStop: false } }, sh);
    expect(b.journey.state).toBe("planned");
    expect(b.effects[0]!.type).toBe("shadow");
    const c = reduce(b.journey, { type: "board_tap", atMs: 10.4 * M, stop: S(1) }, sh);
    expect(c.journey.state).toBe("riding");
    expect(c.journey.boardProvisional).toBe(false);
  });

  it("trocar a descida durante a viagem rearma a região e o aviso; passar da descida sem descer abre a descida", () => {
    const { j } = run(fresh("j5"), [{ type: "board_tap", atMs: 10 * M, stop: S(1) }]);
    let s = reduce(j, { type: "alight_changed", atMs: 20 * M, stop: S(18) }, ctx());
    expect(s.journey.alightStop).toEqual(S(18));
    expect(s.journey.plannedAlightStop).toEqual(S(24));
    expect(s.effects.filter((f) => f.type === "arm_region")).toEqual([{ type: "arm_region", target: "alight_stop", stop: S(18), radiusM: 200 }]);
    s = reduce(s.journey, { type: "progress", atMs: 21 * M, progressM: dist(18) - 300, etaAlightS: null }, ctx());
    expect(s.journey.state).toBe("alighting");
    // já "Descendo" para a 18, troca para a 24 (mais longe): volta a "A bordo"
    s = reduce(s.journey, { type: "alight_changed", atMs: 21.5 * M, stop: S(24) }, ctx());
    expect(s.journey.state).toBe("riding");
    expect(s.journey.alightStop).toEqual(S(24));
    s = reduce(s.journey, { type: "progress", atMs: 40 * M, progressM: dist(24) - 100, etaAlightS: 20 }, ctx());
    expect(s.journey.state).toBe("alighting");
    s = reduce(s.journey, { type: "progress", atMs: 42 * M, progressM: dist(24) + 200, etaAlightS: null }, ctx());
    expect(s.journey.state).toBe("riding");
    expect(s.journey.alightStop).toBeNull();
    expect(s.effects.some((f) => f.type === "ask" && f.textKey === "journey.passedAlight")).toBe(true);
    // descida em aberto: a evidência a pé fecha na paragem mais próxima
    s = reduce(s.journey, { type: "foot_confirmed", atMs: 46 * M, onsetAtMs: 45 * M, nearestStop: S(26), certain: true }, ctx());
    expect(s.journey.state).toBe("walking_to_place");
    expect(s.journey.alightStop).toEqual(S(26));
  });

  it("sem pedômetro ('a pé provável') longe da descida planejada só pergunta; na descida planejada vale", () => {
    const { j } = run(fresh("j6"), [{ type: "board_tap", atMs: 10 * M, stop: S(1) }]);
    const far = reduce(j, { type: "foot_confirmed", atMs: 20 * M, onsetAtMs: 19 * M, nearestStop: S(9), certain: false }, ctx());
    expect(far.journey.state).toBe("riding");
    expect(far.effects).toEqual([{ type: "ask", textKey: "journey.askAlighted" }]);
    const at = reduce(j, { type: "foot_confirmed", atMs: 43 * M, onsetAtMs: 42 * M, nearestStop: S(24), certain: false }, ctx());
    expect(at.journey.state).toBe("walking_to_place");
  });

  it("desfazer repõe o estado de antes da última transição automática; 'Perdi' e 'Desisti' fecham a visita com o desfecho", () => {
    const a = run(fresh("j7"), [
      { type: "stop_reached", atMs: 7 * M, stop: S(1), source: "geofence" },
      { type: "vehicle_confirmed", atMs: 12 * M, onsetAtMs: 10 * M, boardStop: S(1), gates: gatesOk },
    ]);
    const u = reduce(a.j, { type: "undo", atMs: 12.2 * M }, ctx());
    expect(u.journey.state).toBe("at_stop");
    expect(u.effects).toEqual([{ type: "void_last" }]);
    const m = reduce(u.journey, { type: "missed_tap", atMs: 13 * M }, ctx());
    expect(m.journey.state).toBe("planned");
    expect(m.effects[0]).toEqual({ type: "close_stop_visit", outcome: "missed", atMs: 13 * M });
    const g = reduce(u.journey, { type: "gave_up_tap", atMs: 13 * M }, ctx());
    expect(g.journey.state).toBe("done");
    expect(g.journey.outcome).toBe("gave_up");
  });

  it("prazos: cada estado que espera tem um fim sozinho, e nenhum deles grava nada no caderno", () => {
    const at = run(fresh("j8"), [{ type: "stop_reached", atMs: 0, stop: S(1), source: "tap" }]).j;
    expect(reduce(at, { type: "tick", atMs: 31 * M }, ctx()).effects).toEqual([{ type: "ask", textKey: "journey.stillAtStop" }]);
    const ex = reduce(at, { type: "tick", atMs: 61 * M }, ctx());
    expect(ex.journey.outcome).toBe("expired");
    expect(ex.effects.some((f) => f.type === "commit_buffer" || f.type === "open_ride")).toBe(false);
    expect(reduce(fresh("j9"), { type: "tick", atMs: 91 * M }, ctx()).journey.outcome).toBe("expired");
  });

  it("os prazos e raios do Fable vêm como valores iniciais, congelados (a ADR-0006 os calibra)", () => {
    expect(Object.isFrozen(JOURNEY_CONFIG)).toBe(true);
    expect(JOURNEY_CONFIG).toEqual({
      stopRadiusM: 100, alightRadiusM: 200, placeRadiusM: 100,
      approachM: 400, approachEtaS: 90, passedAlightM: 150,
      plannedExpiresMs: 90 * M, walkingExpiresMs: 45 * M, atStopAskMs: 30 * M, atStopExpiresMs: 60 * M, walkToPlaceExpiresMs: 45 * M,
    });
  });

  it("função pura: não altera a Jornada que recebe (o objeto congelado não pode lançar)", () => {
    const j = Object.freeze(fresh("j10"));
    expect(() => reduce(j, { type: "stop_reached", atMs: 7 * M, stop: S(1), source: "tap" }, ctx())).not.toThrow();
    expect(() => reduce(j, { type: "tick", atMs: 200 * M }, ctx())).not.toThrow();
  });
});

describe("Modo sombra: placar e critério de ligar", () => {
  it("10 palpites, nenhum fantasma, 8 de 10", () => {
    const facts = Array.from({ length: 10 }, (_, i) => ({ transition: "board" as const, atMs: i * 3_600_000, stop: "ps-1" }));
    const good = facts.map((f, i) => ({ ...f, atMs: f.atMs + (i < 9 ? 20_000 : 100_000) }));
    const s = scoreShadow(good, facts, "board");
    expect([s.n, s.agree, s.late, s.phantom, s.missed]).toEqual([10, 9, 1, 0, 0]);
    expect(readyToEnable(s)).toBe(true);
    const withPhantom = scoreShadow([...good, { transition: "board" as const, atMs: 99 * 3_600_000, stop: "ps-1" }], facts, "board");
    expect(withPhantom.phantom).toBe(1);
    expect(readyToEnable(withPhantom)).toBe(false);
  });

  it("paragem diferente conta como paragem errada, não como acerto", () => {
    const facts = [{ transition: "board" as const, atMs: 0, stop: "ps-1" }];
    const s = scoreShadow([{ transition: "board" as const, atMs: 5_000, stop: "ps-2" }], facts, "board");
    expect(s.wrongStop).toBe(1);
    expect(s.agree).toBe(0);
  });
});

// ---- Propriedades (fast-check): os invariantes de contenção da ADR-0010 §2.1 -----------------------------------------
const LEAVE_SRC = ["alarm", "geofence", "pedometer", "tap"] as const;
const REACH_SRC = ["geofence", "fix", "tap"] as const;
function makeEvent(k: number, atMs: number, i: number, b1: boolean, b2: boolean, v: number): JourneyEvent {
  switch (k) {
    case 0: return { type: "leave", atMs, source: LEAVE_SRC[v]! };
    case 1: return { type: "stop_reached", atMs, stop: S(i), source: REACH_SRC[v % 3]! };
    case 2: return { type: "stop_left_on_foot", atMs };
    case 3: return { type: "vehicle_confirmed", atMs, onsetAtMs: atMs - M, boardStop: S(i), gates: { wasAtStop: b1, onPattern: true, timeFitsTrip: b2 ? true : null, paceOk: true } };
    case 4: return { type: "board_tap", atMs, stop: S(i) };
    case 5: return { type: "route_consolidated", atMs };
    case 6: return { type: "left_route", atMs };
    case 7: return { type: "progress", atMs, progressM: i * 430 + (v - 1) * 100, etaAlightS: b1 ? 60 : null };
    case 8: return { type: "foot_confirmed", atMs, onsetAtMs: atMs - M, nearestStop: S(i), certain: b1 };
    case 9: return { type: "alight_tap", atMs, stop: S(i) };
    case 10: return { type: "alight_changed", atMs, stop: b1 ? S(i) : null };
    case 11: return { type: "place_reached", atMs, source: REACH_SRC[v % 3]! };
    case 12: return b1 ? { type: "missed_tap", atMs } : { type: "gave_up_tap", atMs };
    case 13: return { type: "tick", atMs };
    default: return { type: "undo", atMs };
  }
}
const eventArb: fc.Arbitrary<JourneyEvent> = fc
  .tuple(fc.integer({ min: 0, max: 14 }), fc.integer({ min: 0, max: 300 * M }), fc.integer({ min: 0, max: 50 }), fc.boolean(), fc.boolean(), fc.integer({ min: 0, max: 3 }))
  .map(([k, atMs, i, b1, b2, v]) => makeEvent(k, atMs, i, b1, b2, v));
const seqArb = fc.array(eventArb, { minLength: 1, maxLength: 14 });
const sameJourney = (a: Journey) => ({ ...a, enteredAtMs: 0, prev: null });

describe("Jornada: propriedades de contenção (ADR-0010 §2.1)", () => {
  it("P1. desfazer repõe a Jornada anterior depois de qualquer transição automática", () => {
    fc.assert(
      fc.property(seqArb, (events) => {
        let j = fresh("p1");
        for (const e of events) {
          const before = j;
          const after = reduce(j, e, ctx()).journey;
          if (e.type !== "undo" && after.prev !== null && after.prev !== before.prev) {   // transição automática nova: `prev` é um objeto novo
            const back = reduce(after, { type: "undo", atMs: 1 }, ctx()).journey;
            expect(sameJourney(back)).toEqual(sameJourney(before));
          }
          j = after;
        }
      }),
      { numRuns: 300 },
    );
  });

  it("P2. nenhum prazo grava: o tick só pergunta, fecha visita como 'desconhecida' ou encerra a Jornada", () => {
    const allowed = new Set(["ask", "close_stop_visit", "disarm_region", "sampling"]);
    fc.assert(
      fc.property(seqArb, fc.integer({ min: 0, max: 400 * M }), (events, tickAt) => {
        const { j } = run(fresh("p2"), events);
        const s = reduce(j, { type: "tick", atMs: tickAt }, ctx());
        for (const f of s.effects) {
          expect(allowed.has(f.type)).toBe(true);
          if (f.type === "close_stop_visit") expect(f.outcome).toBe("unknown");
        }
      }),
      { numRuns: 300 },
    );
  });

  it("P3. nada vai ao caderno sem viagem: commit_buffer só sai de uma Jornada que embarcou (R-02)", () => {
    fc.assert(
      fc.property(seqArb, (events) => {
        let j = fresh("p3");
        for (const e of events) {
          const s = reduce(j, e, ctx());
          if (s.effects.some((f) => f.type === "commit_buffer")) expect(s.journey.boardedAtMs).not.toBeNull();
          j = s.journey;
        }
      }),
      { numRuns: 300 },
    );
  });
});
