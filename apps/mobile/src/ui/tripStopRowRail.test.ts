/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const MOBILE_SRC = join(__dirname, "..");

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
}

function read(rel: string): string {
  return stripComments(readFileSync(join(MOBILE_SRC, rel), "utf8")).replace(/\s+/g, " ");
}

function styleBlock(source: string, name: string): string {
  const match = source.match(new RegExp(`${name}:\\s*\\{[^}]*\\}`));
  if (!match) {
    throw new Error(`estilo ${name} não encontrado em ui/TripStopRow.tsx`);
  }
  return match[0];
}

describe("tripStopRowRail (S-323, achado 1: trilho sem corte entre as bolinhas)", () => {
  const row = read("ui/TripStopRow.tsx");

  it("C1: railTop e railBottom sem borderRadius, com width 4 e as âncoras de 0 a 50% e de 50% a 100%", () => {
    const top = styleBlock(row, "railTop");
    const bottom = styleBlock(row, "railBottom");

    expect(top).not.toContain("borderRadius");
    expect(bottom).not.toContain("borderRadius");

    expect(top).toContain("width: 4");
    expect(bottom).toContain("width: 4");

    expect(top).toContain("top: 0");
    expect(top).toContain('bottom: "50%"');
    expect(bottom).toContain('top: "50%"');
    expect(bottom).toContain("bottom: 0");
  });

  it("C2: a bolinha e o empilhamento por fontScale ficaram como estavam", () => {
    expect(row).toContain("width: 14");
    expect(row).toContain("height: 14");
    expect(row).toContain("borderWidth: 3");
    expect(row).toContain("STACK_FONT_SCALE");
  });
});
