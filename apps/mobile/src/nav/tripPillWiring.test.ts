/// <reference types="node" />
/**
 * Ligação da pílula da viagem a bordo (D-391, D-412, D-457): confere o USO no texto-fonte. Animação, arrasto, anel e
 * teclado só o aparelho decide [hipótese, só o aparelho decide].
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

const tela = read("nav/TelaScreen.tsx");
const frame = read("nav/ScreenSheetFrame.tsx");
const pill = read("ui/TripPill.tsx");
const catalogo = read("i18n/pt-BR.ts");

describe("TelaScreen desenha a pílula (C5)", () => {
  it("calcula a vista e o arrasto pelas funções puras", () => {
    expect(tela).toContain("tripPillView(");
    expect(tela).toContain("pillDragOutcome(");
    expect(tela).toContain("tripProgress(");
  });

  it("desenha a TripPill dentro do provider da altura", () => {
    expect(tela).toContain("<TripPill view=");
    expect(tela).toContain("TripPillInsetContext.Provider");
  });

  it("recolhe com folha aberta por cima (sheetState.stack.length > 1)", () => {
    expect(tela).toContain("sheetState.stack.length > 1");
  });

  it("mantém a linha de diagnóstico da rota tela", () => {
    expect(tela).toContain("tela focus id=");
  });

  it("os hooks novos ficam antes do if (!entry) return null", () => {
    const view = tela.indexOf("tripPillView(");
    const guarda = tela.indexOf("if (!entry) return null;");
    expect(view).toBeGreaterThan(-1);
    expect(guarda).toBeGreaterThan(view);
  });
});

describe("ScreenSheetFrame reserva o espaço da pílula (C6)", () => {
  it("o paddingBottom do conteúdo vem de frameBottomPadding com useTripPillInset() (D-506)", () => {
    expect(frame).toContain("useTripPillInset()");
    expect(frame).toContain("frameBottomPadding(entry?.kind ?? null, insets.bottom, pillInset)");
    expect(frame).toContain("paddingBottom: bottomPadding");
  });

  it("continua com as props de acessibilidade do BottomSheet", () => {
    expect(frame).toContain("accessible={false}");
    expect(frame).toContain("accessibilityRole={null}");
    expect(frame).toContain("accessibilityLabel={null}");
  });
});

describe("TripPill: as duas peças e o arrasto (C4, C7)", () => {
  it("arrasta no eixo horizontal, com limites de ativação e de falha", () => {
    expect(pill).toContain("Gesture.Pan()");
    expect(pill).toContain("activeOffsetX([-15, 15])");
    expect(pill).toContain("failOffsetY([-10, 10])");
  });

  it("usa as três medidas do desenho", () => {
    expect(pill).toContain("PILL_WIDTH");
    expect(pill).toContain("PILL_MIN_HEIGHT");
    expect(pill).toContain("PILL_BUBBLE");
  });

  it("entra e sai com animação, e todo Pressable tem pressedStyle", () => {
    expect(pill).toContain("entering=");
    expect(pill).toContain("FadeOut");
    expect(pill).toContain("pressedStyle(");
  });

  it("exporta o contexto e o hook da altura", () => {
    expect(pill).toContain("TripPillInsetContext");
    expect(pill).toContain("useTripPillInset");
  });
});

describe("Textos provisórios da pílula (C8)", () => {
  it.each([
    '"trip_pill.line1": "A bordo"',
    '"trip_pill.chosen": "{{stop_name}} {{time}}"',
    '"trip_pill.next": "próxima: {{stop_name}}"',
    '"trip_pill.a11y.chosen": "Jornada. A bordo. Chega por volta de {{time}} em {{stop_name}}"',
    '"trip_pill.a11y.next": "Jornada. A bordo. Próxima paragem: {{stop_name}}"',
    '"trip_pill.a11y.none": "Jornada. Em viagem"',
    '"trip_pill.a11y.hint": "Abre a viagem"',
  ])("%s existe em pt-BR.ts", (chave) => {
    expect(catalogo).toContain(chave);
  });
});
