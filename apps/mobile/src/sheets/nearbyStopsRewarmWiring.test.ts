/**
 * Guarda de ligação (C2 e C3, v1-e2-30 achado 14): confere por leitura de texto que NearbyStops.tsx
 * relê a posição via store.warm() quando shouldRewarmFix libera e registra a linha perto posicao no diag.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const stripComments = (code: string) =>
  code
    .replace(/\r\n/g, "\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[\s;{(,])\/\/.*$/gm, "$1");

const squash = (text: string) => stripComments(text).replace(/\s+/g, " ");

const rawNearbyStops = readFileSync(new URL("./NearbyStops.tsx", import.meta.url), "utf8");
const squashed = squash(rawNearbyStops);

describe("v1-e2-30 (achado 14): guarda de ligação da releitura de posição em NearbyStops", () => {
  it("C2: lê store, permissão e ref do último pedido e chama store.warm() após gravar lastWarmAt.current = now", () => {
    expect(squashed).toContain("usePositionStore(");
    expect(squashed).toContain("usePositionPermission(");
    expect(squashed).toContain("useRef<number | null>(null)");
    expect(squashed).toContain("shouldRewarmFix(");
    expect(squashed).toContain("store.warm()");

    const effectMatch = squashed.match(
      /useEffect\(\s*\(\)\s*=>\s*\{\s*const now = realNow\(\);([\s\S]*?)\},\s*\[([^\]]+)\]\s*,?\s*\)/,
    );
    expect(effectMatch, "useEffect de releitura com const now = realNow()").not.toBeNull();

    const body = effectMatch?.[1] ?? "";
    const deps = (effectMatch?.[2] ?? "").split(",").map((s) => s.trim());
    expect(deps).toEqual(["instant", "fix", "permission", "store"]);

    expect(body).toMatch(/shouldRewarmFix\(\s*fix\s*,\s*now\s*,\s*lastWarmAt\.current\s*,\s*permission\s*\)/);
    const refWriteIdx = body.indexOf("lastWarmAt.current = now");
    const warmCallIdx = body.indexOf("store.warm()");
    expect(refWriteIdx).toBeGreaterThan(-1);
    expect(warmCallIdx).toBeGreaterThan(refWriteIdx);
  });

  it("C3: registra perto posicao idade=... prec=... perm=... sob if (DIAG_SCROLL) usando só recordDiagEvent", () => {
    expect(squashed).toMatch(
      /if\s*\(DIAG_SCROLL\)\s*recordDiagEvent\(`perto posicao idade=\$\{[^}]+\} prec=\$\{[^}]+\} perm=\$\{permission\}`\)/,
    );

    const lines = rawNearbyStops.split(/\r?\n/);
    const posDiagLines = lines.filter((l) => l.includes("perto posicao idade="));
    expect(posDiagLines.length).toBe(1);
    expect(posDiagLines[0]).toMatch(/^\s*if\s*\(DIAG_SCROLL\)\s*recordDiagEvent\(/);
  });
});
