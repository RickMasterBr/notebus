/// <reference types="node" />
/**
 * Linha de diagnóstico da pílula e do `fontScale` na build `diag` (achados 9 e 11 da S-323): confere o USO no
 * texto-fonte. O que a faixa mostra no iPhone só a build `diag` no aparelho decide [hipótese, só o aparelho decide].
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

describe("TelaScreen registra a pílula e o fontScale (C1)", () => {
  it("usa useWindowDimensions e o fontScale com três casas", () => {
    expect(tela).toContain("useWindowDimensions");
    expect(tela).toContain("fontScale.toFixed(3)");
    expect(tela).toContain("fontScale=");
  });

  it("registra a linha pilula com os seis campos pedidos", () => {
    expect(tela).toContain("recordDiagEvent(");
    expect(tela).toContain("pilula id=");
    expect(tela).toContain("kind=");
    expect(tela).toContain("modo=");
    expect(tela).toContain("viagem=");
    expect(tela).toContain("pilha=");
  });
});

describe("o efeito fica entre a vista e a guarda de entrada (C2)", () => {
  it("pilula id= aparece depois de tripPillView( e antes de if (!entry) return null;", () => {
    const vista = tela.indexOf("tripPillView(");
    const linha = tela.indexOf("pilula id=");
    const guarda = tela.indexOf("if (!entry) return null;");
    expect(vista).toBeGreaterThan(-1);
    expect(linha).toBeGreaterThan(vista);
    expect(guarda).toBeGreaterThan(linha);
  });
});

describe("o efeito só roda na build diag (C3)", () => {
  it("o trecho do efeito, do useEffect( até pilula id=, é guardado por !DIAG_SCROLL", () => {
    const linha = tela.indexOf("pilula id=");
    const inicio = tela.lastIndexOf("useEffect(", linha);
    expect(linha).toBeGreaterThan(-1);
    expect(inicio).toBeGreaterThan(-1);
    expect(tela.slice(inicio, linha)).toContain("if (!DIAG_SCROLL || !entry) return;");
  });
});

describe("nada da pílula muda (C4)", () => {
  it("a pílula continua desenhada pela vista e pelo arrasto de sempre", () => {
    expect(tela).toContain("<TripPill view=");
    expect(tela).toContain("pillDragOutcome(");
    expect(tela).toContain("tripPillView(");
  });
});
