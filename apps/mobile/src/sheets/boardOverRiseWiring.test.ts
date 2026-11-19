/// <reference types="node" />
/**
 * A pergunta "Você ainda está na viagem…" do Registrar entra subindo 12 pt (P0-4 da P0): confere o USO no
 * texto-fonte. Que a subida aparece no iPhone só o aparelho decide [hipótese, só o aparelho decide].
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

const folha = read("sheets/BoardSheet.tsx");

describe("a pergunta sobe 12 pt em motion.normal (C1)", () => {
  it("declara a subida e a animação de entrada com o corpo da pílula", () => {
    expect(folha).toContain("const RISE = 12;");
    const inicio = folha.indexOf("function riseIn()");
    const fim = folha.indexOf("function ChoiceRow");
    expect(inicio).toBeGreaterThan(-1);
    expect(fim).toBeGreaterThan(inicio);
    const trecho = folha.slice(inicio, fim);
    expect(trecho).toContain('"worklet"');
    expect(trecho).toContain("duration: motion.normal");
    expect(trecho).toContain("opacity: 0");
    expect(trecho).toContain("translateY: RISE");
  });

  it("embrulha o passo choose num Animated.View que sobe, e só esmaece com Reduzir movimento", () => {
    const inicio = folha.indexOf('step.kind === "choose" && (');
    const fim = folha.indexOf("<ChoiceSheetBody", inicio);
    expect(inicio).toBeGreaterThan(-1);
    expect(fim).toBeGreaterThan(inicio);
    expect(folha.slice(inicio, fim)).toContain(
      "<Animated.View entering={reduceMotion ? FadeIn.duration(motion.normal) : riseIn}>",
    );
    expect(folha).toContain("const reduceMotion = useReduceMotion();");
  });

  it("os passos lines e alight ficam sem animação", () => {
    expect(folha).toContain('step.kind === "lines" && (');
    expect(folha).toContain('step.kind === "alight" && (');
    expect(folha.split("entering=").length - 1).toBe(1);
  });
});
