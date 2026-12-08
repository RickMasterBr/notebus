import { describe, expect, it } from "vitest";
import { fullListRender, highlightIndex } from "./fullListRender";

describe("fullListRender (DF-04, DF-05)", () => {
  it("renderiza a lista inteira de uma vez e a janela cobre todas as linhas", () => {
    expect(fullListRender(38)).toEqual({ initialNumToRender: 38, maxToRenderPerBatch: 38, windowSize: 38 });
    expect(fullListRender(5)).toEqual({ initialNumToRender: 5, maxToRenderPerBatch: 5, windowSize: 21 });
    expect(fullListRender(0)).toEqual({ initialNumToRender: 1, maxToRenderPerBatch: 1, windowSize: 21 });
  });
});

describe("highlightIndex (DF-05)", () => {
  const filtradas = [{ position: 4 }, { position: 9 }, { position: 12 }];
  it("conta o índice na lista filtrada, não na lista inteira", () => {
    expect(highlightIndex(filtradas, 9)).toBe(1);
    expect(highlightIndex(filtradas, 12)).toBe(2);
  });
  it("devolve undefined sem destaque ou com o destaque fora da lista filtrada", () => {
    expect(highlightIndex(filtradas, null)).toBeUndefined();
    expect(highlightIndex(filtradas, 7)).toBeUndefined();
  });
});
