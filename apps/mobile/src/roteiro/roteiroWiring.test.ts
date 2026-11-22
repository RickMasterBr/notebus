/// <reference types="node" />
/**
 * Guardas de ligação do Roteiro no aparelho (contrato v1-e2-34-roteiro-no-aparelho, C6).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ROTEIRO_DA_BUILD } from "./roteiroDaBuild";

const root = process.env.NB_WIRING_ROOT ?? join(__dirname, "..");

const read = (rel: string) =>
  readFileSync(join(root, rel), "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[\s;{(,])\/\/.*$/gm, "$1")
    .replace(/\s+/g, " ");

describe("Roteiro no aparelho: ligações (C6)", () => {
  it("SettingsSheet.tsx só mostra a linha do Roteiro quando parseRoteiro(ROTEIRO_DA_BUILD) !== null", () => {
    const settings = read("sheets/SettingsSheet.tsx");
    expect(settings).toMatch(/parseRoteiro\(\s*ROTEIRO_DA_BUILD\s*\)\s*!==\s*null/);
    expect(settings).toMatch(
      /parseRoteiro\(\s*ROTEIRO_DA_BUILD\s*\)\s*!==\s*null[\s\S]*?t\(\s*"settings\.roteiro\.row"\s*\)/,
    );
    expect(settings).toContain("<RoteiroModal");
  });

  it("ROTEIRO_DA_BUILD nasce null na main", () => {
    expect(ROTEIRO_DA_BUILD).toBeNull();
  });

  it("RoteiroModal.tsx usa Modal do react-native e não importa stack.ts nem SheetsContext", () => {
    const modal = read("roteiro/RoteiroModal.tsx");
    expect(modal).toMatch(/import\s*\{[^}]*\bModal\b[^}]*\}\s*from\s*"react-native"/);
    expect(modal).toContain("<Modal");
    expect(modal).not.toMatch(/from\s*["'][^"']*stack["']/);
    expect(modal).not.toContain("SheetsContext");
    expect(modal).not.toContain("StackedSheet");
  });

  it("RoteiroModal.tsx calcula o estado dos passos com agrupar e o cabeçalho com resumo", () => {
    const modal = read("roteiro/RoteiroModal.tsx");
    expect(modal).toMatch(/agrupar\(\s*roteiro\s*,\s*resultados\s*\)/);
    expect(modal).toMatch(/resumo\(\s*roteiro\s*,\s*resultados\s*\)/);
  });

  it("Exportar resultado passa por exportarParaArquivo -> exportar(...) e nativeExportIO", () => {
    const modal = read("roteiro/RoteiroModal.tsx");
    const store = read("roteiro/roteiroStore.ts");
    expect(modal).toMatch(/exportarParaArquivo\(\s*roteiro\s*,\s*resultados\s*\)/);
    expect(store).toMatch(/exportar\(\s*roteiro\s*,\s*resultados\s*,/);
    expect(store).toMatch(/nativeExportIO\.write\(/);
    expect(store).toMatch(/nativeExportIO\.share\(/);
  });

  it("horário usa realNow() e nunca Date.now() nem new Date()", () => {
    const modal = read("roteiro/RoteiroModal.tsx");
    const store = read("roteiro/roteiroStore.ts");
    expect(store).toMatch(/realNow\(\)/);
    expect(store).not.toMatch(/Date\.now\(|new Date\(\s*\)/);
    expect(modal).not.toMatch(/Date\.now\(|new Date\(\s*\)/);
  });
});
