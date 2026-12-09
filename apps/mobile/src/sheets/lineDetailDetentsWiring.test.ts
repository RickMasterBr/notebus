/// <reference types="node" />
/**
 * Guardas de ligação da gaveta Linha com 3 detents (D-478, v1-e2-26).
 * Puro: confere o código-fonte de LineDetailSheet.tsx, sem renderizar React.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// Traz os guardas da D-504 para dentro dos comandos de validação do contrato v1-e4-d1, que listam este arquivo.
import "./lineSheetPlaceWiring.test";

const root = process.env.NB_WIRING_ROOT ?? join(__dirname, "..");

const read = (rel: string) =>
  readFileSync(join(root, rel), "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[\s;{(,])\/\/.*$/gm, "$1");

const squash = (text: string) => text.replace(/\s+/g, " ");

const lineDetailSheet = squash(read("sheets/LineDetailSheet.tsx"));

describe("lineDetailDetentsWiring: gaveta Linha com 3 tamanhos (D-478)", () => {
  it("C1: detents com snapPoints [25%, 50%, 95%], initialIndex 1, onChange, enableContentPanningGesture false e SheetHandle adjustable", () => {
    expect(lineDetailSheet).toContain('snapPoints: ["25%", "50%", "95%"]');
    expect(lineDetailSheet).toContain("initialIndex: 1");
    expect(lineDetailSheet).toContain("Handle: LineDetailHandle");
    expect(lineDetailSheet).toContain("enableContentPanningGesture: false");
    expect(lineDetailSheet).toContain("const [detent, setDetent] = useState<Detent>(1);");
    expect(lineDetailSheet).toContain(
      "const onChange = useCallback((index: number) => setDetent(index === 0 ? 0 : index === 1 ? 1 : 2), []);",
    );
    expect(lineDetailSheet).toContain("<StackedSheet id={id} detents={detents}>");
    expect(lineDetailSheet).toContain('kind="adjustable"');
    expect(lineDetailSheet).toContain("detent={detent}");
    expect(lineDetailSheet).toContain("onIncrement={() => snapToIndex(Math.min(detent + 1, 2))}");
    expect(lineDetailSheet).toContain("onDecrement={() => snapToIndex(Math.max(detent - 1, 0))}");
    expect(lineDetailSheet).toContain("onClose={onClose}");
  });

  it("C2: BottomSheetScrollView termina com HiddenBelowSpacer ligado a detents.snapPoints e quadro de altura fixa", () => {
    expect(lineDetailSheet).toContain("detentMetrics(detents.snapPoints,");
    expect(lineDetailSheet).toContain('style={{ height: scrollAreaHeight, overflow: "hidden" }}');
    expect(lineDetailSheet).toContain("<HiddenBelowSpacer snapPoints={detents.snapPoints} /> </BottomSheetScrollView>");
  });

  it("C3: botão ✕ próprio do cabeçalho (CrossGlyph, closeHitTarget, closeIconCircle, useCloseSheet) foi removido", () => {
    expect(lineDetailSheet).not.toContain("CrossGlyph");
    expect(lineDetailSheet).not.toContain("closeHitTarget");
    expect(lineDetailSheet).not.toContain("closeIconCircle");
    expect(lineDetailSheet).not.toContain("useCloseSheet");
  });
});
