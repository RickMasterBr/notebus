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
