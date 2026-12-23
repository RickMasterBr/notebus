/// <reference types="node" />
// Aceite do contrato v1-e4-d8 (DF-09, D-542): ligações na folha "Ir para". Guarda de texto, não prova o aparelho.
// Escrito pela coordenação; o worker não o altera.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ptBR } from "../i18n/pt-BR";

const goto = readFileSync(join(__dirname, "GotoSheet.tsx"), "utf8")
  .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "")
  .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
  .replace(/\s+/g, " ");

describe("GotoSheet: aviso de hora que já passou", () => {
  it("com o cartão em sair agora, o toast diz que passou e volta antes de gravar o aviso de hoje", () => {
    const branch = goto.indexOf("if (card.leaveAtPassed) {");
    const save = goto.indexOf(".saveAlarm(newAlarmInput");
    expect(branch).toBeGreaterThan(-1);
    expect(save).toBeGreaterThan(branch);
    const between = goto.slice(branch, save);
    expect(between).toContain('t("toast.alarm_passed.title")');
    expect(between).toContain('t("toast.alarm_passed.body")');
    expect(between).toContain('t("alarm.repeat.title")');
    expect(between).toMatch(/\.createAlarm\(/);
    expect(between).toMatch(/kind: "repeat"/);
    expect(between).toMatch(/return; \} /);
  });

  it("o aviso sem dias escolhidos é descartado quando a folha Repetir fecha", () => {
    expect(goto).toContain('from "../data/passedAlarm"');
    expect(goto).toContain("discardPassedDraft(");
    expect(goto).toContain("state.stack");
  });

  it("o botão que mostra só hoje tem contorno, como o Avisar para sair", () => {
    expect(goto).toMatch(/styles\.repeatButton, \{ borderColor: colors\.divider, borderWidth: 1 \}/);
    expect(goto).toMatch(/repeatButton: \{[^}]*borderRadius: radius\.full/);
    expect(goto).toMatch(/<Text style=\{\[type\.label, \{ color: colors\.text \}\]\}> \{alarmSummary\(/);
  });

  it("textos novos", () => {
    const catalog: Record<string, string> = ptBR;
    expect(catalog["toast.alarm_passed.title"]).toBe("O aviso de hoje já passou");
    expect(catalog["toast.alarm_passed.body"]).toBe("Você pode repetir o aviso em outros dias");
  });
});
