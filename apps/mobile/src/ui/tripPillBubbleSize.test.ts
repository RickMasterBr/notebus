/// <reference types="node" />
/**
 * Bolinha recolhida da pílula com 56 pt (achado 4 da S-323: com 44 o selo encostava no anel).
 * Confere o texto-fonte; o desenho no iPhone só o aparelho decide [hipótese, só o aparelho decide].
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.env.NB_WIRING_ROOT ?? join(__dirname, "..");
const read = (rel: string) =>
  readFileSync(join(root, rel), "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[\s;{(,])\/\/.*$/gm, "$1")
    .replace(/\s+/g, " ");

const pill = read("ui/TripPill.tsx");

describe("a bolinha recolhida é maior (C2)", () => {
  it("PILL_BUBBLE é minTouch + 12 e não voltou a minTouch", () => {
    expect(pill).toMatch(/const PILL_BUBBLE = minTouch \+ 12;/);
    expect(pill).not.toMatch(/PILL_BUBBLE = minTouch;/);
  });

  it("a bolinha e o anel usam o mesmo lado", () => {
    const bubble = pill.match(/bubble: \{[^}]*\}/)?.[0] ?? "";
    const ring = pill.match(/ring: \{[^}]*\}/)?.[0] ?? "";
    expect(bubble).toContain("width: PILL_BUBBLE");
    expect(bubble).toContain("height: PILL_BUBBLE");
    expect(bubble).toContain("borderRadius: PILL_BUBBLE / 2");
    expect(ring).toContain("width: PILL_BUBBLE");
    expect(ring).toContain("height: PILL_BUBBLE");
    expect(ring).toContain("borderRadius: PILL_BUBBLE / 2");
  });

  it("o resto da pílula fica como estava", () => {
    expect(pill).toContain("const RING_WIDTH = 3;");
    expect(pill).toContain("const PILL_WIDTH = 250;");
    expect(pill).toContain("const PILL_MIN_HEIGHT = 52;");
    expect(pill).toContain("<LineBadge code={view.line.code} color={view.line.color} />");
  });
});
