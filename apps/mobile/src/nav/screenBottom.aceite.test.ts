/** Aceite do v1-e4-d2 (D-506, DF-03): a pílula flutua; o espaço do pé vai para o fim da lista nas telas que calculam a própria altura. */
import { describe, expect, it } from "vitest";
import { DESTINO } from "./screenRouting";
import { OWNS_BOTTOM, frameBottomPadding, screenBottomSpace } from "./screenBottom";

describe("frameBottomPadding", () => {
  it("a moldura não reserva o pé das telas donas do pé, com ou sem viagem", () => {
    expect(frameBottomPadding("records", 34, 72)).toBe(0);
    expect(frameBottomPadding("settings", 34, 0)).toBe(0);
  });
  it("as telas sem lista de altura calculada continuam com área segura mais pílula", () => {
    expect(frameBottomPadding("backupImport", 34, 72)).toBe(106);
    expect(frameBottomPadding("clockPicker", 34, 0)).toBe(34);
    expect(frameBottomPadding("search", 34, 72)).toBe(106);
    expect(frameBottomPadding(null, 34, 72)).toBe(106);
  });
});

describe("screenBottomSpace", () => {
  it("em tela, o espaçador é área segura mais pílula, arredondado", () => {
    expect(screenBottomSpace(true, 34, 72)).toBe(106);
    expect(screenBottomSpace(true, 34, 0)).toBe(34);
    expect(screenBottomSpace(true, 33.6, 0)).toBe(34);
  });
  it("em folha, nenhum espaçador", () => {
    expect(screenBottomSpace(false, 34, 72)).toBe(0);
  });
});

describe("OWNS_BOTTOM", () => {
  it("são as 22 telas que calculam a própria altura; todo tipo de tela fora delas é backupImport ou clockPicker", () => {
    expect(OWNS_BOTTOM.size).toBe(22);
    const telas = (Object.keys(DESTINO) as (keyof typeof DESTINO)[]).filter((k) => DESTINO[k] === "tela");
    for (const k of OWNS_BOTTOM) expect(DESTINO[k]).toBe("tela");
    expect(telas.filter((k) => !OWNS_BOTTOM.has(k)).sort()).toEqual(["backupImport", "clockPicker"]);
  });
});
