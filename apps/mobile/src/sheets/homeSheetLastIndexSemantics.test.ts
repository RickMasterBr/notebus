/// <reference types="node" />
/**
 * Achado 13 (diagnóstico): `idx=` nas linhas `home volta` é `lastIndex.current`, gravado só no `onChange`.
 * Puro: confere o texto de HomeSheet.tsx, sem renderizar React.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.env.NB_WIRING_ROOT ?? join(__dirname, "..");

const home = readFileSync(join(root, "sheets/HomeSheet.tsx"), "utf8")
  .replace(/\r\n/g, "\n")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[\s;{(,])\/\/.*$/gm, "$1")
  .replace(/\s+/g, " ");

const onChangeStart = home.indexOf("const onChange = useCallback(");
const onChangeEnd = home.indexOf("[dispatch],", onChangeStart);
const onChangeBody = home.slice(onChangeStart, onChangeEnd);

describe("HomeSheet: semântica de lastIndex (achado 13)", () => {
  it("o corpo do onChange foi localizado", () => {
    expect(onChangeStart).toBeGreaterThan(-1);
    expect(onChangeEnd).toBeGreaterThan(onChangeStart);
  });

  it("lastIndex.current = index aparece dentro do onChange", () => {
    expect(onChangeBody).toContain("lastIndex.current = index;");
  });

  it("lastIndex.current não é atribuído em nenhum outro lugar", () => {
    const all = home.match(/lastIndex\.current\s*=(?!=)/g) ?? [];
    expect(all).toHaveLength(1);
    const outside = home.slice(0, onChangeStart) + home.slice(onChangeEnd);
    expect(outside).not.toMatch(/lastIndex\.current\s*=(?!=)/);
  });

  it("as linhas home volta e home volta600ms imprimem lastIndex.current como idx", () => {
    expect(home).toContain('home volta pos=${Math.round(sheetTop.get())} idx=${lastIndex.current ?? "nulo"}');
    expect(home).toContain('home volta600ms pos=${Math.round(sheetTop.get())} idx=${lastIndex.current ?? "nulo"}');
  });
});
