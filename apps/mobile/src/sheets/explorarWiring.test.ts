/// <reference types="node" />
/**
 * Guardas de ligação da tarefa v1-e2-06b-explorar-por-linha (D-395, D-389):
 * Confere o uso de `browseLines` e o grupo "Por linha" na Busca, a remoção do desvio
 * `NEW_LINE_ID` no `SheetHost`, e o empilhamento de `lineNew` no Início e na Rede.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ptBR } from "../i18n/pt-BR";

const root = process.env.NB_WIRING_ROOT ?? join(__dirname, "..");

const read = (rel: string) =>
  readFileSync(join(root, rel), "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[\s;{(,])\/\/.*$/gm, "$1");

const squash = (text: string) => text.replace(/\s+/g, " ");

const searchSheet = squash(read("sheets/SearchSheet.tsx"));
const networkSheet = squash(read("sheets/NetworkSheet.tsx"));
const homeSheet = squash(read("sheets/HomeSheet.tsx"));
const sheetHost = squash(read("sheets/SheetHost.tsx"));

describe("explorarWiring: Por linha na Busca (D-395) e Nova linha como tela (D-389)", () => {
  it("SearchSheet.tsx chama browseLines( e mostra o grupo Por linha só com campo vazio e fora de pick", () => {
    expect(searchSheet).toContain("browseLines(");
    expect(searchSheet).toContain("!typed && !pick");
    expect(searchSheet).toContain('t("search.group.by_line")');
  });

  it("SearchSheet.tsx empilha lineDetail a partir do chip de linha com LineBadge", () => {
    const browseStart = searchSheet.indexOf("browseItems.map(");
    expect(browseStart).toBeGreaterThan(-1);
    const browseBranch = searchSheet.slice(browseStart, browseStart + 600);
    expect(browseBranch).toContain("<Chip");
    expect(browseBranch).toContain('tone="ring"');
    expect(browseBranch).toContain("<LineBadge code={line.code} color={line.color} />");
    expect(browseBranch).toContain(
      'dispatch({ type: "push", sheet: { kind: "lineDetail", lineId: line.lineId } })',
    );
  });

  it("NetworkSheet.tsx e HomeSheet.tsx empilham lineNew e não usam NEW_LINE_ID", () => {
    expect(networkSheet).toContain('{ kind: "lineNew" }');
    expect(networkSheet).not.toContain("NEW_LINE_ID");
    expect(homeSheet).toContain('kind: "lineNew"');
    expect(homeSheet).not.toContain("NEW_LINE_ID");
  });

  it("SheetHost.tsx não tem o desvio entry.lineId === NEW_LINE_ID e mantém case lineNew", () => {
    expect(sheetHost).not.toContain("entry.lineId === NEW_LINE_ID");
    expect(sheetHost).not.toContain("NEW_LINE_ID");
    expect(sheetHost).toContain('case "lineNew":');
  });

  it("a chave search.group.by_line existe no catálogo pt-BR", () => {
    expect("search.group.by_line" in ptBR).toBe(true);
  });
});
