/**
 * Aceite do contrato v1-e2-30 (achado 14, "Perto de você" vazio): a posição só era lida na abertura do app e vale 120 s
 * (DOMAIN_CONFIG.suggestMaxAgeMs), então depois de 2 minutos com o app aberto a seção sumia. A regra de "ler de novo" é esta.
 * Escrito pela coordenação antes do despacho; tem de falhar na base (o módulo não existe) e passar depois.
 */
import type { PositionFix } from "@notebus/domain";
import { describe, expect, it } from "vitest";
import { REWARM_FIX_AGE_MS, REWARM_MIN_INTERVAL_MS, shouldRewarmFix } from "./rewarmFix";

const NOW = 10_000_000;
const fixAged = (ageMs: number): PositionFix => ({ lat: 39.7, lon: -8.8, accuracyM: 20, atMs: NOW - ageMs });

describe("shouldRewarmFix", () => {
  it("as constantes são 90 s de idade e 60 s entre leituras", () => {
    expect(REWARM_FIX_AGE_MS).toBe(90_000);
    expect(REWARM_MIN_INTERVAL_MS).toBe(60_000);
  });

  it("sem permissão concedida nunca lê (negada ou ainda não perguntada)", () => {
    expect(shouldRewarmFix(null, NOW, null, "denied")).toBe(false);
    expect(shouldRewarmFix(null, NOW, null, "undetermined")).toBe(false);
    expect(shouldRewarmFix(fixAged(500_000), NOW, null, "denied")).toBe(false);
  });

  it("com permissão e sem nenhuma posição, lê", () => {
    expect(shouldRewarmFix(null, NOW, null, "granted")).toBe(true);
  });

  it("posição fresca não lê de novo; no dia exato do limite (90 s) ainda não, com 90 s e 1 ms sim", () => {
    expect(shouldRewarmFix(fixAged(30_000), NOW, null, "granted")).toBe(false);
    expect(shouldRewarmFix(fixAged(90_000), NOW, null, "granted")).toBe(false);
    expect(shouldRewarmFix(fixAged(90_001), NOW, null, "granted")).toBe(true);
  });

  it("posição do futuro (relógio um pouco atrás) não lê", () => {
    expect(shouldRewarmFix({ lat: 39.7, lon: -8.8, accuracyM: 20, atMs: NOW + 2_000 }, NOW, null, "granted")).toBe(false);
  });

  it("a última leitura pedida há menos de 60 s trava; com 60 s exatos libera", () => {
    expect(shouldRewarmFix(null, NOW, NOW - 59_999, "granted")).toBe(false);
    expect(shouldRewarmFix(fixAged(500_000), NOW, NOW - 59_999, "granted")).toBe(false);
    expect(shouldRewarmFix(null, NOW, NOW - 60_000, "granted")).toBe(true);
    expect(shouldRewarmFix(fixAged(500_000), NOW, NOW - 60_000, "granted")).toBe(true);
  });
});
