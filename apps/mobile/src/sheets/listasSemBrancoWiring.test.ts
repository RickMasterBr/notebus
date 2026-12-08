/// <reference types="node" />
/**
 * Confere por leitura de texto que RecordsScreen e TripScreen renderizam a lista inteira
 * e que TripScreen rola até o destaque filtrado com nova tentativa em caso de falha (DF-04, DF-05).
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
const trip = read("sheets/TripScreen.tsx");

describe("RecordsScreen renderiza a lista inteira (C2, DF-04)", () => {
  it("usa fullListRender(rows.length) e remove a janela curta fixa", () => {
    expect(records).toContain("{...fullListRender(rows.length)}");
    expect(records).not.toContain("initialNumToRender={12}");
    expect(records).not.toContain("windowSize={7}");
    expect(records).not.toContain("maxToRenderPerBatch={10}");
  });
});

describe("TripScreen usa índice filtrado, lista inteira e rolagem com nova tentativa (C3, C4, DF-05)", () => {
  it("calcula o índice do destaque em filteredRows, renderiza a lista inteira e remove initialScrollIndex", () => {
    expect(trip).toContain("highlightIndex(filteredRows, highlightedPosition)");
    expect(trip).toContain("{...fullListRender(filteredRows.length)}");
    expect(trip).toContain("ref={listRef}");
    expect(trip).not.toContain("initialScrollIndex={initialScrollIndex}");
  });

  it("rola até o destaque no onContentSizeChange quando a lista tem altura", () => {
    const onContentIdx = trip.indexOf("onContentSizeChange=");
    const headerIdx = trip.indexOf("ListHeaderComponent=", onContentIdx);
    expect(onContentIdx).toBeGreaterThan(-1);
    expect(headerIdx).toBeGreaterThan(onContentIdx);
    const onContentBlock = trip.slice(onContentIdx, headerIdx);
    expect(onContentBlock).toContain("scrollToHighlight()");
    expect(onContentBlock).toContain("if (DIAG_SCROLL)");
  });

  it("tenta rolar de novo até 3 vezes com scrollToOffset e setTimeout de 100 ms, registrando só com DIAG_SCROLL", () => {
    expect(trip).toContain("scrollToIndex(");
    expect(trip).toContain("scrollToOffset(");
    expect(trip).toContain("retriesRef.current >= 3");
    expect(trip).toContain("setTimeout(");
    expect(trip).toContain("if (DIAG_SCROLL) { recordDiagEvent(`viagem scrollToIndex nova tentativa n=");
  });
});
