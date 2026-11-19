/**
 * Aceite do contrato v1-e2-21 (ideia 291, faixa cinza no pé das telas): a área de rolagem de uma tela
 * preenche a moldura de tela inteira (janela menos área segura de cima, menos o handle, menos o respiro de baixo
 * que a própria moldura já reserva), em vez de uma fração (82% ou 95%) herdada da folha.
 * Escrito pela coordenação antes do despacho; tem de falhar na base (o arquivo ../nav/screenScrollArea ainda não existe)
 * e passar depois do conserto.
 *
 * Números: iPhone de 844 pt de janela, 47 pt de área segura em cima, 34 pt embaixo, handle (barra de topo) de 100 pt.
 *   contêiner = 844 - 47 = 797 pt; moldura útil sob o handle = 797 - 100 - 34 = 663 pt.
 *   Antes (82%): 0,82 * 797 - 100 = 553,5 pt, ou seja, ~109 pt de faixa vazia no pé. Antes (95%): ~657 pt, ~6 pt de faixa.
 */
import { describe, expect, it } from "vitest";
import { containerHeightOf, detentMetrics } from "../sheets/scrollInset";
import { screenScrollAreaHeight } from "./screenScrollArea";

const base = { windowHeight: 844, topInset: 47, bottomInset: 34, pillInset: 0, handleHeight: 100 };

describe("screenScrollAreaHeight (aceite do contrato 21)", () => {
  it("iPhone de 844 pt, sem pílula: 844 - 47 - 100 - 34 = 663", () => {
    expect(screenScrollAreaHeight(base)).toBe(663);
  });

  it("com a pílula da viagem a bordo, o espaço dela sai da lista (72 pt dá 591)", () => {
    expect(screenScrollAreaHeight({ ...base, pillInset: 72 })).toBe(591);
  });

  it("cada termo entra na conta, um a um", () => {
    expect(screenScrollAreaHeight({ ...base, windowHeight: 900 })).toBe(719);
    expect(screenScrollAreaHeight({ ...base, topInset: 20 })).toBe(690);
    expect(screenScrollAreaHeight({ ...base, bottomInset: 0 })).toBe(697);
    expect(screenScrollAreaHeight({ ...base, handleHeight: 60 })).toBe(703);
  });

  it("arredonda para pixel inteiro", () => {
    expect(Number.isInteger(screenScrollAreaHeight({ ...base, windowHeight: 844.4, handleHeight: 99.7 }))).toBe(true);
    expect(screenScrollAreaHeight({ ...base, windowHeight: 844.4 })).toBe(663);
  });

  it("nunca é negativa (handle maior que a janela dá 0)", () => {
    expect(screenScrollAreaHeight({ ...base, handleHeight: 2000 })).toBe(0);
  });

  it("a faixa de uma folha de 82% era de ~109 pt e a de 95% de ~6 pt; a nova conta fecha as duas", () => {
    const container = containerHeightOf(base.windowHeight, base.topInset);
    const antiga82 = detentMetrics(["82%"], container, base.handleHeight)[0]!.scrollAreaHeight;
    const antiga95 = detentMetrics(["95%"], container, base.handleHeight)[0]!.scrollAreaHeight;
    const nova = screenScrollAreaHeight(base);
    expect(Math.round(nova - antiga82)).toBe(109);
    expect(Math.round(nova - antiga95)).toBe(6);
  });
});
