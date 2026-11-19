import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function normalizeSource(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractStyleBlock(normalized: string, name: string): string {
  const match = normalized.match(new RegExp(`${name}:\\s*\\{([^}]*)\\}`));
  const body = match?.[1];
  expect(body, `bloco '${name}' não encontrado`).toBeDefined();
  return body ?? "";
}

describe("TripProgress — estilo e tokens da barra de progresso (P0-6)", () => {
  const source = normalizeSource(
    readFileSync(join(__dirname, "TripProgress.tsx"), "utf-8"),
  );

  it("altura 8 no container e em segment, mantendo radius.full e PROGRESS_GAP = 4 (C1)", () => {
    const container = extractStyleBlock(source, "container");
    expect(container).toContain("height: 8");
    expect(container).not.toContain("height: 6");

    const segment = extractStyleBlock(source, "segment");
    expect(segment).toContain("height: 8");
    expect(segment).not.toContain("height: 6");
    expect(segment).toContain("borderRadius: radius.full");

    expect(source).toContain("PROGRESS_GAP = 4");
  });

  it("trilho direito usa colors.grab, trecho percorrido usa colors.accent e sem colors.fill ou hex (C2)", () => {
    expect(source).toContain("colors.grab");
    expect(source).toContain("colors.accent");
    expect(source).not.toContain("colors.fill");
    expect(source).toMatch(
      /styles\.segment,\s*\{\s*backgroundColor:\s*colors\.accent\s*\},\s*leftAnimatedStyle/,
    );
    expect(source).toMatch(
      /styles\.segment,\s*styles\.rightSegment,\s*\{\s*backgroundColor:\s*colors\.grab\s*\}/,
    );
    expect(source).not.toMatch(/#[0-9a-fA-F]{6}/);
  });
});
