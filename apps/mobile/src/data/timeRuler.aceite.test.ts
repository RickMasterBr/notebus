// Aceite do v1-e4-10 (coordenação): a geometria e os textos da Régua (D-565, D-568, D-577). Não alterar.
import { describe, expect, it } from "vitest";
import { timeRuler, type TimeRulerInput } from "./timeRuler";

const at = (hhmm: string) => Date.parse(`2027-01-04T${hhmm}:00Z`);
const base: TimeRulerInput = { early: at("08:10"), usual: at("08:13"), until: at("08:16"), fromRecords: true, you: at("08:07"), atStop: false, late: false, lineCode: "1" };
const ruler = (over: Partial<TimeRulerInput> = {}) => timeRuler({ ...base, ...over });

describe("Régua", () => {
  it("com folga: barra cheia do cedo ao costuma, selo no fim dela e tracejado até o até", () => {
    const r = ruler();
    expect(r.you).toBeLessThan(r.bar.from);
    expect(r.badge).toBe(r.bar.to);
    expect(r.tail).toEqual({ from: r.bar.to, to: expect.any(Number) });
    expect(r.note).toEqual({ kind: "slack", text: "3 min de folga" });
    expect([r.youLabel, r.barLabel, r.tailLabel, r.outline, r.gray]).toEqual(["você", "costuma passar", "se atrasar", false, null]);
    // As posições são lineares no tempo: 3 minutos valem o mesmo antes e depois do "cedo".
    expect(r.bar.from - r.you).toBeCloseTo(r.bar.to - r.bar.from);
  });
  it.each([
    ["08:09", "slack"], ["08:10", "may_have_passed"], ["08:11", "may_have_passed"],
    ["08:15", "may_have_passed"], ["08:16", "may_have_passed"], ["08:17", "passed"],
  ])("você às %s: %s", (you, kind) => {
    expect(ruler({ you: at(you) }).note!.kind).toBe(kind);
  });
  it("no ponto diz costuma passar agora; no atraso não repete a frase e a parte vencida fica cinza", () => {
    expect(ruler({ you: at("08:11"), atStop: true }).note).toEqual({ kind: "passing", text: "costuma passar agora" });
    expect(ruler({ you: at("08:08"), atStop: true }).note!.kind).toBe("slack");
    const late = ruler({ you: at("08:15"), atStop: true, late: true });
    expect(late.note).toBeNull();
    expect(late.gray).toEqual({ from: late.bar.from, to: late.you });
    const over = ruler({ you: at("08:30"), atStop: true, late: true });
    expect(over.gray!.to).toBeCloseTo(over.tail!.to);
  });
  it("sem registro: contorno inteiro, selo no meio, pela tabela e sem tracejado", () => {
    const r = ruler({ fromRecords: false, early: at("08:09"), usual: at("08:11"), until: at("08:13") });
    expect(r.outline).toBe(true);
    expect(r.tail).toBeNull();
    expect(r.tailLabel).toBeNull();
    expect(r.barLabel).toBe("pela tabela");
    expect(r.badge).toBeCloseTo((r.bar.from + r.bar.to) / 2);
    expect(ruler({ fromRecords: false, you: at("08:11"), atStop: true }).note!.text).toBe("deve passar agora");
  });
  it("VoiceOver", () => {
    expect(ruler().a11y).toBe("Linha 1. Costuma passar entre 08:10 e 08:13; se atrasar, até 08:16. Você chega ao ponto às 08:07. 3 min de folga.");
    expect(ruler({ you: at("08:11"), atStop: true }).a11y).toContain("Você está no ponto. costuma passar agora.");
    expect(ruler({ fromRecords: false }).a11y).toContain("Pela tabela, entre 08:10 e 08:16.");
  });
  it("tela cheia: tabela, agora, registros e horas escritas, tudo dentro da barra", () => {
    const r = ruler({ full: { tableAt: at("08:11"), now: at("07:50"), records: [at("08:09"), at("08:19")] } });
    expect(r.full!.hours).toBe("não antes de 08:10 · costuma 08:13 · até 08:16");
    expect(r.full!.records).toHaveLength(2);
    expect(r.full!.now).toBeLessThan(r.you);
    for (const x of [r.full!.table, r.full!.now, ...r.full!.records]) expect(x >= 0 && x <= 1).toBe(true);
    expect(ruler().full).toBeNull();
  });
  it("propriedade: para qualquer hora do você, tudo fica entre 0 e 1 e na ordem", () => {
    for (let m = -90; m <= 90; m++) for (const [atStop, late] of [[false, false], [true, false], [true, true]] as const) for (const fromRecords of [true, false]) {
      const r = ruler({ you: at("08:13") + m * 60_000, atStop, late, fromRecords });
      const all = [r.you, r.bar.from, r.bar.to, r.badge, r.tail?.to ?? r.bar.to];
      for (const x of all) expect(x >= 0 && x <= 1).toBe(true);
      expect(r.bar.from <= r.badge && r.badge <= r.bar.to).toBe(true);
      expect(r.you < r.bar.from).toBe(m < -3);
    }
  });
});
