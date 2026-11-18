import { describe, expect, it } from "vitest";
import { browseLines } from "./browseLines";

describe("browseLines", () => {
  it("devolve lista vazia para mapa vazio", () => {
    expect(browseLines(new Map())).toEqual([]);
  });

  it("mapeia lineId, code, name (vazio quando ausente) e color sem repetir linha", () => {
    const map = new Map([
      ["l-alfa", { code: "3", name: "Ribeira — Estação", color: "#1166AA" }],
      ["l-beta", { code: "7", color: "#CC4422" }],
    ]);

    expect(browseLines(map)).toEqual([
      { lineId: "l-alfa", code: "3", name: "Ribeira — Estação", color: "#1166AA" },
      { lineId: "l-beta", code: "7", name: "", color: "#CC4422" },
    ]);
  });

  it("ordena numericamente pelo código ('2' antes de '10') e depois alfabeticamente", () => {
    const map = new Map([
      ["l-10", { code: "10", name: "Linha Dez", color: "#111111" }],
      ["l-b", { code: "B", name: "Linha B", color: "#222222" }],
      ["l-2", { code: "2", name: "Linha Dois", color: "#333333" }],
      ["l-a", { code: "A", name: "Linha A", color: "#444444" }],
      ["l-2a", { code: "2A", name: "Linha Dois A", color: "#555555" }],
      ["l-1", { code: "1", name: "Linha Um", color: "#666666" }],
    ]);

    expect(browseLines(map).map((item) => item.code)).toEqual(["1", "2", "2A", "10", "A", "B"]);
  });

  it("desempata por nome e depois por lineId quando o código é igual", () => {
    const map = new Map([
      ["l-2", { code: "5", name: "Sul", color: "#111111" }],
      ["l-1", { code: "5", name: "Norte", color: "#222222" }],
      ["l-0", { code: "5", name: "Norte", color: "#333333" }],
    ]);

    expect(browseLines(map).map((item) => item.lineId)).toEqual(["l-0", "l-1", "l-2"]);
  });
});
