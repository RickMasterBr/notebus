import { describe, expect, it } from "vitest";
import { AX_FONT_SCALE } from "../ui/stackFontScale";
import { homeAxLayout } from "./homeAxLayout";

describe("homeAxLayout (D-398)", () => {
  it("mantém atalhos em fileira e Registrar flutuante abaixo de AX_FONT_SCALE", () => {
    expect(homeAxLayout(1)).toEqual({ shortcuts: "row", register: "floating" });
    expect(homeAxLayout(AX_FONT_SCALE - 0.01)).toEqual({
      shortcuts: "row",
      register: "floating",
    });
  });

  it("muda para lista vertical e barra de largura inteira em AX_FONT_SCALE e acima", () => {
    expect(homeAxLayout(AX_FONT_SCALE)).toEqual({
      shortcuts: "list",
      register: "bar",
    });
    expect(homeAxLayout(AX_FONT_SCALE + 0.01)).toEqual({
      shortcuts: "list",
      register: "bar",
    });
  });
});
