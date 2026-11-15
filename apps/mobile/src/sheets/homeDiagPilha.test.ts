/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
}

function normalize(source: string): string {
  return stripComments(source).replace(/\s+/g, " ");
}

describe("homeDiagPilha (diagnóstico da pilha da Início, P0-1, S-315)", () => {
  const sheetsContextPath = join(__dirname, "SheetsContext.tsx");
  const sheetsContextSource = readFileSync(sheetsContextPath, "utf8");
  const sheetsNorm = normalize(sheetsContextSource);

  const homeSheetPath = join(__dirname, "HomeSheet.tsx");
  const homeSheetSource = readFileSync(homeSheetPath, "utf8");
  const homeNorm = normalize(homeSheetSource);

  it("C1: SheetsContext.tsx registra 'intent boardOver pilha=' com stateRef.current.stack.length antes do dispatch do board", () => {
    expect(sheetsContextSource).toContain("intent boardOver pilha=");
    expect(sheetsContextSource).toContain("stateRef.current.stack.length");

    // Encontra o efeito do boardOver e verifica que o recordDiagEvent vem antes do dispatch
    const boardOverBlock = sheetsNorm.match(
      /intent\?\.kind\s*!==\s*["']boardOver["'][\s\S]*?takePendingIntent\(\)[\s\S]*?setBoardOverIntent\(intent\)[\s\S]*?dispatch\(\s*\{\s*type:\s*["']push["'],\s*sheet:\s*\{\s*kind:\s*["']board["']/,
    );
    expect(boardOverBlock).not.toBeNull();
    const blockText = boardOverBlock![0];

    const diagIndex = blockText.indexOf("intent boardOver pilha=");
    const dispatchIndex = blockText.indexOf("dispatch({ type: \"push\", sheet: { kind: \"board\"");
    expect(diagIndex).toBeGreaterThan(-1);
    expect(dispatchIndex).toBeGreaterThan(-1);
    expect(diagIndex).toBeLessThan(dispatchIndex);
  });

  it("C2: HomeSheet.tsx registra 'home montou' ao montar, 'home desmontou' ao desmontar e 'home inicio idx=' com recent e nulo", () => {
    expect(homeSheetSource).toContain("home montou");
    expect(homeSheetSource).toContain("home desmontou");
    expect(homeSheetSource).toContain("home inicio idx=");
    expect(homeSheetSource).toContain("recent=");
    expect(homeSheetSource).toContain("nulo");

    // Montou e desmontou na limpeza
    expect(
      /useEffect\(\(\)\s*=>\s*\{[^}]*recordDiagEvent\(["']home montou["']\)[\s\S]*?return\s*\(\)\s*=>\s*\{?[^}]*recordDiagEvent\(["']home desmontou["']\)/.test(
        homeNorm,
      ),
    ).toBe(true);

    // Efeito de startIndex e recent.status com dependências primitivas
    expect(
      /useEffect\(\(\)\s*=>\s*\{[^}]*recordDiagEvent\(`home inicio idx=\$\{startIndex \?\? ["']nulo["']\} recent=\$\{recent\.status\}`\);?\s*\},?\s*\[startIndex,\s*recent\.status\]\)/.test(
        homeNorm,
      ),
    ).toBe(true);
  });

  it("C3: HomeSheet.tsx registra 'home coberta=', 'home volta pos=' e 'home volta600ms' com setTimeout e clearTimeout", () => {
    expect(homeSheetSource).toContain("home coberta=");
    expect(homeSheetSource).toContain("home volta pos=");
    expect(homeSheetSource).toContain("home volta600ms");
    expect(homeSheetSource).toContain("sheetTop.get()");
    expect(homeSheetSource).toContain("setTimeout");
    expect(homeSheetSource).toContain("clearTimeout");

    // Efeito com dependências [covered, sheetTop, startIndex] após diagCoveredRef
    const coverageMatch = homeNorm.match(
      /diagCoveredRef\s*=\s*useRef\(covered\);?\s*useEffect\(\(\)\s*=>\s*\{([\s\S]*?)\},\s*\[covered,\s*sheetTop,\s*startIndex\]\)/,
    );
    expect(coverageMatch).not.toBeNull();
    const effectBody = coverageMatch![1]!;

    expect(effectBody).toContain("home coberta=");
    expect(effectBody).toContain("home volta pos=");
    expect(effectBody).toContain("home volta600ms");
    expect(effectBody).toContain("sheetTop.get()");
    expect(effectBody).toContain("setTimeout");
    expect(effectBody).toContain("clearTimeout");
  });

  it("C4: com DIAG_SCROLL desligado nenhuma chamada de recordDiagEvent roda nos trechos novos e nenhum temporizador é criado", () => {
    // SheetsContext: boardOver diag protegido por if (DIAG_SCROLL)
    expect(
      /if\s*\(\s*DIAG_SCROLL\s*\)\s*recordDiagEvent\(`intent boardOver pilha=\$\{stateRef\.current\.stack\.length\}`\)/.test(
        sheetsNorm,
      ),
    ).toBe(true);

    // O efeito de montagem começa com if (!DIAG_SCROLL) return;
    expect(
      /useEffect\(\(\)\s*=>\s*\{\s*if\s*\(\s*!DIAG_SCROLL\s*\)\s*return;\s*if\s*\(\s*DIAG_SCROLL\s*\)\s*recordDiagEvent\(["']home montou["']\)/.test(
        homeNorm,
      ),
    ).toBe(true);

    // O efeito de cobertura começa com if (!DIAG_SCROLL) return para não criar nenhum temporizador
    const coverageMatch = homeNorm.match(
      /diagCoveredRef\s*=\s*useRef\(covered\);?\s*useEffect\(\(\)\s*=>\s*\{([\s\S]*?)\},\s*\[covered,\s*sheetTop,\s*startIndex\]\)/,
    );
    expect(coverageMatch).not.toBeNull();
    expect(coverageMatch![1]!.trim()).toMatch(/^if\s*\(\s*!DIAG_SCROLL\s*\)\s*return;/);
  });

  it("C6: os hooks novos aparecem antes de 'if (startIndex === null) return null;' em HomeSheet.tsx", () => {
    const returnNullIdx = homeSheetSource.indexOf("if (startIndex === null) return null;");
    expect(returnNullIdx).toBeGreaterThan(0);

    const montouIdx = homeSheetSource.indexOf("home montou");
    const inicioIdx = homeSheetSource.indexOf("home inicio idx=");
    const cobertaIdx = homeSheetSource.indexOf("home coberta=");
    const volta600Idx = homeSheetSource.indexOf("home volta600ms");

    expect(montouIdx).toBeGreaterThan(0);
    expect(inicioIdx).toBeGreaterThan(0);
    expect(cobertaIdx).toBeGreaterThan(0);
    expect(volta600Idx).toBeGreaterThan(0);

    expect(montouIdx).toBeLessThan(returnNullIdx);
    expect(inicioIdx).toBeLessThan(returnNullIdx);
    expect(cobertaIdx).toBeLessThan(returnNullIdx);
    expect(volta600Idx).toBeLessThan(returnNullIdx);
  });
});
