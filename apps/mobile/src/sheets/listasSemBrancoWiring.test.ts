/// <reference types="node" />
/**
 * Confere por leitura de texto que RecordsScreen e TripScreen renderizam a lista inteira
 * e que a gaveta Descer em, que ficou com a lista da TripScreen (D-576), abre na descida atual (DF-04, DF-05).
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

const records = read("sheets/RecordsScreen.tsx");
const drawer = read("sheets/AlightChoiceModal.tsx");

describe("RecordsScreen renderiza a lista inteira (C2, DF-04)", () => {
  it("usa fullListRender(rows.length) e remove a janela curta fixa", () => {
    expect(records).toContain("{...fullListRender(rows.length)}");
    expect(records).not.toContain("initialNumToRender={12}");
    expect(records).not.toContain("windowSize={7}");
    expect(records).not.toContain("maxToRenderPerBatch={10}");
  });
});

describe("a gaveta Descer em desenha a lista inteira e abre na descida atual (C3, C4, DF-05, D-576)", () => {
  it("desenha todas as linhas de uma vez, sem lista virtualizada nem índice inicial", () => {
    expect(drawer).toContain("{rows.map((row, i) => {");
    expect(drawer).toContain("ref={list}");
    expect(drawer).not.toMatch(/FlatList|scrollToIndex/);
    expect(drawer).not.toContain("initialScrollIndex");
  });

  it("rola quando a lista já tem altura", () => {
    const onContentIdx = drawer.indexOf("onContentSizeChange=");
    const rowsIdx = drawer.indexOf("{rows.map(", onContentIdx);
    expect(onContentIdx).toBeGreaterThan(-1);
    expect(rowsIdx).toBeGreaterThan(onContentIdx);
    const onContentBlock = drawer.slice(onContentIdx, rowsIdx);
    expect(onContentBlock).toContain("ready.current = true;");
    expect(onContentBlock).toContain("scrollToTarget();");
  });

  it("rola uma vez só, com a altura medida da linha e nunca lida depois do evento, registrando só com DIAG_SCROLL", () => {
    expect(drawer).toContain("if (target.current === null || rowY.current === null || !ready.current) return;");
    expect(drawer).toContain("target.current = null;");
    expect(drawer).toContain("list.current?.scrollTo({ y: Math.max(0, rowY.current - 2 * minTouch), animated: false });");
    expect(drawer).toContain("const y = e.nativeEvent.layout.y;");
    expect(drawer).toContain("if (DIAG_SCROLL) recordDiagEvent(`descer em abriu y=");
  });
});
