/**
 * Aceite do contrato v1-e2-16 (achado 10 da S-323): a Início remonta também quando o fontScale DIMINUI.
 * Escrito pela coordenação antes do despacho; tem de falhar na base e passar depois do conserto.
 */
import { describe, expect, it } from "vitest";
import { nextFontScaleKey } from "./fontScaleRemount";

describe("aceite achado 10: remontar quando o fontScale diminui", () => {
  it("diminuir da letra máxima ao normal incrementa a chave", () => {
    expect(nextFontScaleKey(2.6, 1.0, 0)).toBe(1);
    expect(nextFontScaleKey(1.5, 1.0, 2)).toBe(3);
  });

  it("diminuir menos que 0.001 não remonta, igual a aumentar menos que 0.001", () => {
    expect(nextFontScaleKey(1.0005, 1.0, 4)).toBe(4);
    expect(nextFontScaleKey(1.0, 1.0005, 4)).toBe(4);
  });

  it("diminuir 0.001 ou mais remonta; aumentar continua remontando; igual não remonta", () => {
    expect(nextFontScaleKey(1.0015, 1.0, 0)).toBe(1);
    expect(nextFontScaleKey(1.0, 1.2, 0)).toBe(1);
    expect(nextFontScaleKey(1.35, 1.35, 5)).toBe(5);
  });
});
