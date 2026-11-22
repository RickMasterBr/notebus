// Aceite do contrato v1-e2-33 (ideia 310, parte 2): baseTimeAt interpola por distância quando há distâncias.
// Dados inventados (D-091). Escrito pela coordenação; o worker não o altera.
import { describe, expect, it } from "vitest";
import { type TripData, baseTimeAt } from "./passages";

/** Horários só nas posições 1 e 3 (600 e 620); a posição 2 não tem horário próprio. */
const trip = (stopDistances?: Record<number, number>): TripData => ({
  id: "t1",
  patternId: "p1",
  firstPosition: 1,
  lastPosition: 3,
  stopTimes: [
    { position: 1, serviceMinute: 600, origin: "official" },
    { position: 3, serviceMinute: 620, origin: "official" },
  ],
  ...(stopDistances ? { stopDistances } : {}),
});

describe("baseTimeAt por distância (ideia 310, parte 2)", () => {
  it("com distâncias nas três posições, interpola pela distância e não pela contagem", () => {
    const r = baseTimeAt(trip({ 1: 0, 2: 100, 3: 1000 }), 2);
    expect(r?.kind).toBe("interpolated");
    expect(r?.minute).toBeCloseTo(602, 6); // 600 + 20 * (100 / 1000); a contagem daria 610
  });

  it("sem distâncias, segue pela contagem de paragens como antes", () => {
    expect(baseTimeAt(trip(), 2)?.minute).toBeCloseTo(610, 6);
  });

  it("distância faltando em alguma das três posições: cai para a contagem", () => {
    expect(baseTimeAt(trip({ 1: 0, 3: 1000 }), 2)?.minute).toBeCloseTo(610, 6);
    expect(baseTimeAt(trip({ 2: 100, 3: 1000 }), 2)?.minute).toBeCloseTo(610, 6);
    expect(baseTimeAt(trip({ 1: 0, 2: 100 }), 2)?.minute).toBeCloseTo(610, 6);
  });

  it("mesma distância nos dois horários vizinhos: cai para a contagem, sem dividir por zero", () => {
    const r = baseTimeAt(trip({ 1: 500, 2: 500, 3: 500 }), 2);
    expect(r?.minute).toBeCloseTo(610, 6);
    expect(Number.isFinite(r?.minute)).toBe(true);
  });

  it("posição com horário próprio devolve esse horário e ignora as distâncias", () => {
    const r = baseTimeAt(trip({ 1: 0, 2: 100, 3: 1000 }), 3);
    expect(r).toEqual({ position: 3, minute: 620, kind: "official" });
  });

  it("fora do trecho da viagem segue devolvendo null", () => {
    expect(baseTimeAt(trip({ 1: 0, 2: 100, 3: 1000 }), 4)).toBeNull();
  });
});
