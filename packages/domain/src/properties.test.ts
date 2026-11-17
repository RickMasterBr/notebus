// Testes por propriedade (ideia 312, F-41): o fast-check sorteia milhares de entradas e confere regras que valem para
// todas. Origem: v1/estrategia/fable-2026-11-13/14-infraestrutura.md §3 (propriedades 1 a 5; a 6 e a 7 esperam o
// roteador e a projeção no traçado entrarem no domínio). Falha aqui é defeito do domínio ou da propriedade: não afrouxe
// a propriedade para passar, pare e relate o contraexemplo (a semente vem na mensagem do fast-check).
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  baseTimeAt,
  estimateDeviation,
  expectedTime,
  passagesAtStop,
  type BaseKind,
  type PassageRecord,
  type PassageTarget,
  type PatternData,
  type TripData,
} from "./passages.ts";

const NOW = Date.parse("2026-11-13T12:00:00Z");
const DAY_MS = 86_400_000;
const target: PassageTarget = { tripId: "t1", patternId: "p1", position: 5, stopId: "s5", dayType: "weekday", validFrom: null };
const RUNS = { numRuns: 2000 };

const recArb: fc.Arbitrary<PassageRecord> = fc
  .record({
    deviation: fc.double({ min: -10, max: 40, noNaN: true }),
    ageDays: fc.integer({ min: 0, max: 120 }),
    tripId: fc.constantFrom("t1", "t2", "t3"),
    position: fc.constantFrom(5, 9),
    mode: fc.constantFrom("live", "later", "memory"),
    kind: fc.constantFrom("boarded", "passed", "alighted"),
  })
  .map(
    (r): PassageRecord => ({
      deviation: r.deviation,
      observedAt: NOW - r.ageDays * DAY_MS,
      serviceDate: new Date(NOW - r.ageDays * DAY_MS).toISOString().slice(0, 10),
      dayType: "weekday",
      tripId: r.tripId,
      patternId: "p1",
      position: r.position,
      stopId: r.position === 5 ? "s5" : "s9",
      matchStatus: "auto",
      mode: r.mode,
      kind: r.kind,
    }),
  );
const baseKind: fc.Arbitrary<BaseKind> = fc.constantFrom("official", "interpolated", "declared");

describe("propriedades do horário esperado e do horário-base", () => {
  it("P1. a faixa contém o centro, no desvio e na hora mostrada, e 'esteja no ponto' nunca vem depois do começo da faixa", () => {
    fc.assert(
      fc.property(baseKind, fc.array(recArb, { maxLength: 30 }), (bk, recs) => {
        const e = estimateDeviation(bk, recs, target, NOW);
        expect(e.rangeStart).toBeLessThanOrEqual(e.center + 1e-9);
        expect(e.center).toBeLessThanOrEqual(e.rangeEnd + 1e-9);
        const x = expectedTime({ position: 5, minute: 600, kind: bk }, recs, { target, now: NOW });
        expect(x.rangeStart).toBeLessThanOrEqual(x.center + 1e-9);
        expect(x.center).toBeLessThanOrEqual(x.rangeEnd + 1e-9);
        expect(x.beAtStop).toBeLessThanOrEqual(x.rangeStart + 1e-9);
      }),
      RUNS,
    );
  });

  it("P2. trocar a ordem dos registros não muda a previsão", () => {
    const pairArb = fc
      .array(recArb, { minLength: 2, maxLength: 30 })
      .chain((recs) => fc.tuple(fc.constant(recs), fc.shuffledSubarray(recs, { minLength: recs.length })));
    fc.assert(
      fc.property(baseKind, pairArb, (bk, [a, b]) => {
        const x = estimateDeviation(bk, a, target, NOW);
        const y = estimateDeviation(bk, b, target, NOW);
        expect(Math.abs(x.center - y.center)).toBeLessThan(1e-9);
        expect(Math.abs(x.rangeStart - y.rangeStart)).toBeLessThan(1e-9);
        expect(Math.abs(x.rangeEnd - y.rangeEnd)).toBeLessThan(1e-9);
      }),
      RUNS,
    );
  });

  it("P3. adiar a tabela em k minutos adia em k minutos o centro, a faixa e o 'esteja no ponto'", () => {
    // A forma "somar k aos desvios soma k ao centro" é falsa (o centro é puxado para a base, D-120). A forma
    // verdadeira é a do relógio: mudar a hora da tabela não pode mudar o desenho da previsão.
    fc.assert(
      fc.property(
        baseKind,
        fc.array(recArb, { maxLength: 30 }),
        fc.integer({ min: -600, max: 600 }),
        fc.double({ min: 300, max: 1400, noNaN: true }),
        (bk, recs, k, minute) => {
          const opt = { target, now: NOW };
          const x = expectedTime({ position: 5, minute, kind: bk }, recs, opt);
          const y = expectedTime({ position: 5, minute: minute + k, kind: bk }, recs, opt);
          for (const f of ["center", "rangeStart", "rangeEnd", "beAtStop"] as const) {
            expect(Math.abs(y[f] - x[f] - k), `${f}: ${x[f]} -> ${y[f]}, k=${k}`).toBeLessThan(1e-6);
          }
        },
      ),
      RUNS,
    );
  });
});

// Viagens parciais sorteadas: horários em posições sorteadas, sempre com a primeira e a última.
const tripArb: fc.Arbitrary<TripData> = fc
  .record({ first: fc.integer({ min: 1, max: 10 }), len: fc.integer({ min: 1, max: 30 }), start: fc.integer({ min: 300, max: 1400 }) })
  .chain(({ first, len, start }) => {
    const last = first + len;
    return fc
      .tuple(
        fc.subarray(Array.from({ length: len - 1 }, (_, i) => first + 1 + i)),
        fc.array(fc.integer({ min: 0, max: 12 }), { minLength: len + 1, maxLength: len + 1 }),
      )
      .map(([mid, gaps]): TripData => {
        const positions = [first, ...mid, last];
        let minute = start;
        return {
          id: "t1",
          patternId: "p1",
          firstPosition: first,
          lastPosition: last,
          stopTimes: positions.map((position, i) => ({ position, serviceMinute: (minute += i === 0 ? 0 : (gaps[i] ?? 0)), origin: "official" as const })),
        };
      });
  });

describe("propriedades da lista de passagens e do horário-base", () => {
  it("P4. a lista do ponto vem em ordem de horário e tem uma passagem por viagem que cobre a posição do ponto", () => {
    // Substitui a "um registro a mais nunca tira uma viagem" do protótipo: passagesAtStop não recebe registros, a
    // propriedade passava sem testar nada. Esta confere a contagem por uma conta independente (primeira e última posição).
    const pattern: PatternData = { id: "p1", stops: Array.from({ length: 45 }, (_, i) => ({ position: i + 1, stopId: `s${i + 1}`, isTimepoint: false })) };
    fc.assert(
      fc.property(fc.array(tripArb, { minLength: 1, maxLength: 6 }), fc.integer({ min: 1, max: 45 }), (trips, pos) => {
        const ts = trips.map((t, i) => ({ ...t, id: `t${i + 1}` }));
        const out = passagesAtStop(`s${pos}`, [pattern], ts);
        const expected = ts.filter((t) => t.firstPosition <= pos && pos <= t.lastPosition).length;
        expect(out.length).toBe(expected);
        for (let i = 1; i < out.length; i++) expect(out[i]!.base.minute).toBeGreaterThanOrEqual(out[i - 1]!.base.minute);
      }),
      RUNS,
    );
  });

  it("P5. o horário-base nunca diminui ao longo das posições da viagem", () => {
    fc.assert(
      fc.property(tripArb, (trip) => {
        let prev = -Infinity;
        for (let p = trip.firstPosition; p <= trip.lastPosition; p++) {
          const b = baseTimeAt(trip, p);
          expect(b, `posição ${p}`).not.toBeNull();
          expect(b!.minute, `posição ${p}`).toBeGreaterThanOrEqual(prev - 1e-9);
          prev = b!.minute;
        }
      }),
      RUNS,
    );
  });
});
