/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(__dirname, "RouteStopRow.tsx"), "utf8")
  .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
  .replace(/\s+/g, " ");

function block(name: string): string {
  const m = new RegExp(`${name}: \\{([^}]*)\\}`).exec(source);
  if (!m?.[1]) throw new Error(`bloco ${name} não achado`);
  return m[1];
}

describe("RouteStopRow trilho (achado 12)", () => {
  it("C1: o espaçamento vertical está na coluna do meio, não na linha", () => {
    expect(block("row")).not.toContain("paddingVertical");
    expect(block("middleCol")).toContain("paddingVertical: space.sm");
  });

  it("C1: trilhos de 4 pt sem pontas arredondadas", () => {
    for (const n of ["timelineTrackTop", "timelineTrackBottom"]) {
      expect(block(n)).toContain("width: 4");
      expect(block(n)).not.toContain("borderRadius");
    }
  });

  it("C2: bolinha de 14 pt com borda 3 e fundo da superfície quando sem destaque", () => {
    const circle = block("circle");
    expect(circle).toContain("width: 14");
    expect(circle).toContain("height: 14");
    expect(circle).toContain("borderRadius: 7");
    expect(source).toContain("backgroundColor: colors.surface");
    expect(source).toContain("borderWidth: 3");
  });
});

describe("trilho atravessa a borda da linha (DF-06)", () => {
  it("C1: borda da linha vem de ROW_BORDER = 1.5 no destaque e no rowBorderDefault", () => {
    expect(source).toContain("const ROW_BORDER = 1.5");
    expect(block("rowBorderDefault")).toContain("borderWidth: ROW_BORDER");
    const beforeStyles = source.slice(0, source.indexOf("StyleSheet.create"));
    expect(beforeStyles).toContain("borderWidth: ROW_BORDER");
    expect(source).not.toContain("borderWidth: 1.5");
  });

  it("C2: trilhos de cima e de baixo atravessam -ROW_BORDER em vez de parar em 0", () => {
    const top = block("timelineTrackTop");
    expect(top).toContain("top: -ROW_BORDER");
    expect(top).not.toContain("top: 0");

    const bottom = block("timelineTrackBottom");
    expect(bottom).toContain("bottom: -ROW_BORDER");
    expect(bottom).not.toContain("bottom: 0");
  });
});
