/// <reference types="node" />
/**
 * Linhas de diagnóstico das listas em branco e do foco da linha na build `diag` (achados 2, 3 e 6 da S-323):
 * confere o USO no texto-fonte sem alterar o comportamento fora de `DIAG_SCROLL`.
 * O que a faixa mostra no iPhone só a build `diag` no aparelho decide [hipótese, só o aparelho decide].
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
const map = read("screens/MapBackdrop.tsx");

describe("RecordsScreen registra layout, conteúdo e rolagem só com DIAG_SCROLL (C1, C4)", () => {
  it("contém o import, os três textos de diagnóstico e os três handlers condicionados a DIAG_SCROLL", () => {
    expect(records).toContain('import { DIAG_SCROLL, recordDiagEvent } from "./diagScroll";');
    expect(records).toContain("registros lista layout h=");
    expect(records).toContain("registros lista conteudo h=");
    expect(records).toContain("registros lista rolou y=");
    expect(records).toContain("onLayout={ DIAG_SCROLL");
    expect(records).toContain("onContentSizeChange={ DIAG_SCROLL");
    expect(records).toContain("onMomentumScrollEnd={ DIAG_SCROLL");
  });

  it("mantém a BottomSheetFlatList e as props originais intactas", () => {
    expect(records).toContain("<BottomSheetFlatList data={rows}");
    expect(records).toContain("removeClippedSubviews={false}");
    expect(records).toContain("onScrollBeginDrag={() => {");
  });
});

describe("TripScreen registra destaque, falha do scrollToIndex, layout e conteúdo só com DIAG_SCROLL (C2, C4)", () => {
  it("contém o import e os quatro textos de diagnóstico", () => {
    expect(trip).toContain('import { DIAG_SCROLL, recordDiagEvent } from "./diagScroll";');
    expect(trip).toContain("viagem destaque pos=");
    expect(trip).toContain("viagem scrollToIndex falhou index=");
    expect(trip).toContain("viagem lista layout h=");
    expect(trip).toContain("viagem lista conteudo h=");
  });

  it("guarda o efeito do destaque com if (!DIAG_SCROLL) return;", () => {
    const linha = trip.indexOf("viagem destaque pos=");
    const inicio = trip.lastIndexOf("useEffect(", linha);
    expect(linha).toBeGreaterThan(-1);
    expect(inicio).toBeGreaterThan(-1);
    expect(trip.slice(inicio, linha)).toContain("if (!DIAG_SCROLL) return;");
  });

  it("liga onScrollToIndexFailed ao handler com nova tentativa e registra a falha só com DIAG_SCROLL (DF-05)", () => {
    expect(trip).toContain("onScrollToIndexFailed={handleScrollToIndexFailed}");
    expect(trip).toContain("if (DIAG_SCROLL) { recordDiagEvent(`viagem scrollToIndex falhou index=");
    expect(trip).not.toContain("initialScrollIndex={initialScrollIndex}");
  });
});

describe("MapBackdrop registra foco e enquadramento antes do fitBounds sem mudar dependências (C3, C4)", () => {
  it("contém o import, os textos de foco e enquadramento e registra com if (DIAG_SCROLL) antes de fitBounds", () => {
    expect(map).toContain('import { DIAG_SCROLL, recordDiagEvent } from "../sheets/diagScroll";');
    expect(map).toContain("foco linha=");
    expect(map).toContain("foco enquadra linha=");
    expect(map).toContain("camera=${cameraRef.current");

    const enquadra = map.indexOf("foco enquadra linha=");
    const fitBounds = map.indexOf("cameraRef.current?.fitBounds(", enquadra);
    const guarda = map.lastIndexOf("if (DIAG_SCROLL)", enquadra);
    expect(enquadra).toBeGreaterThan(-1);
    expect(fitBounds).toBeGreaterThan(enquadra);
    expect(guarda).toBeGreaterThan(-1);
    expect(enquadra - guarda).toBeLessThan(60);
  });

  it("mantém padding, duration e o vetor de dependências do efeito de enquadramento", () => {
    expect(map).toContain("padding: { bottom: stopSheetInset }");
    expect(map).toContain("duration: reduceMotion ? 0 : 600");
    expect(map).toContain(
      "[focusLineId, opening, focusStopIds, stopLocations.stops, stopSheetInset, reduceMotion]",
    );
  });
});
