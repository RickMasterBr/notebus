/**
 * Aceite do contrato v1-e2-20 (E-121): o quantil ponderado não pode depender da ordem de entrada quando há valores
 * iguais com pesos diferentes (a propriedade P2 de properties.test.ts caiu por isso, com a semente 911326464).
 * Escrito pela coordenação antes do despacho; tem de falhar na base e passar depois do conserto.
 */
import { describe, expect, it } from "vitest";
import { weightedQuantile } from "./estimate.ts";

type Item = { value: number; weight: number };

// Dois desvios iguais a 0 (peso 1 cada) e dois iguais a 40 (pesos 1 e 0,5): é o desenho do contraexemplo do fast-check.
const A: Item = { value: 0, weight: 1 };
const B: Item = { value: 0, weight: 1 };
const C: Item = { value: 40, weight: 1 };
const D: Item = { value: 40, weight: 0.5 };

const ORDERS: Item[][] = [
  [A, B, C, D],
  [A, B, D, C],
  [D, C, B, A],
  [C, A, D, B],
];

describe("weightedQuantile: ordem de entrada não muda o resultado", () => {
  for (const q of [0.1, 0.5, 0.9]) {
    it(`q = ${q}: as quatro ordens dão o mesmo número`, () => {
      const first = weightedQuantile(ORDERS[0]!, q);
      for (const order of ORDERS) expect(weightedQuantile(order, q)).toBeCloseTo(first, 12);
    });
  }

  it("valores diferentes continuam interpolando entre os vizinhos (a mediana de pesos iguais não mudou)", () => {
    const eq = [10, 20, 30, 40].map((value) => ({ value, weight: 1 }));
    expect(weightedQuantile(eq, 0.5)).toBeCloseTo(25, 12);
  });
});
