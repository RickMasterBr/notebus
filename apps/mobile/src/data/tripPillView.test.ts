/// <reference types="node" />
// Dados inventados (D-091): nenhuma paragem nem hora vem da MOBILIS.
import { describe, expect, it } from "vitest";
import type { AlightRow } from "./rideView";
import {
  PILL_DRAG_DISTANCE,
  type TripPillInput,
  pillDragOutcome,
  ringQuarters,
  tripPillView,
} from "./tripPillView";

const row = (over: Partial<AlightRow> = {}): AlightRow => ({
  position: 5,
  stopId: "s5",
  name: "Campus Exemplo",
  time: "08:46",
  approximate: false,
  number: null,
  minute: 526,
  ...over,
});

const input = (over: Partial<TripPillInput> = {}): TripPillInput => ({
  kind: "records",
  summary: { kind: "chosen", row: row() },
  hasTrip: true,
  keyboardOpen: false,
  sheetOpen: false,
  userCollapsed: false,
  progress: 0.5,
  line: { code: "1", color: "#7CB342" },
  ...over,
});

describe("tripPillView: quando a pílula aparece (C1)", () => {
  it("sem viagem aberta: null", () => {
    expect(tripPillView(input({ hasTrip: false }))).toBeNull();
  });

  it("na própria Tela de viagem (kind trip): null", () => {
    expect(tripPillView(input({ kind: "trip" }))).toBeNull();
  });

  it("numa tela modal (alarmIntro, como o trip): null", () => {
    expect(tripPillView(input({ kind: "alarmIntro" }))).toBeNull();
  });

  it("com o teclado aberto: null", () => {
    expect(tripPillView(input({ keyboardOpen: true }))).toBeNull();
  });

  it("recolhida quando há folha aberta por cima, ou quando o passageiro a recolheu", () => {
    expect(tripPillView(input({ sheetOpen: true }))?.mode).toBe("collapsed");
    expect(tripPillView(input({ userCollapsed: true }))?.mode).toBe("collapsed");
    expect(tripPillView(input({ sheetOpen: true, userCollapsed: true }))?.mode).toBe("collapsed");
  });

  it("expandida nos demais casos", () => {
    expect(tripPillView(input())?.mode).toBe("expanded");
  });

  it("devolve a linha e o anel em quartos do progresso", () => {
    const view = tripPillView(input({ progress: 0.5 }));
    expect(view).toMatchObject({ line: { code: "1", color: "#7CB342" }, quarters: 2 });
  });
});

describe("tripPillView: o que a pílula diz (C2)", () => {
  it("chosen com hora exata: A bordo e a paragem com a hora, sem til, na linha e no rótulo", () => {
    const view = tripPillView(input({ summary: { kind: "chosen", row: row({ time: "08:46", approximate: false }) } }));
    expect(view).toMatchObject({
      line1: "A bordo",
      line2: "Campus Exemplo 08:46",
      a11y: "Jornada. A bordo. Chega por volta de 08:46 em Campus Exemplo",
    });
  });

  it("chosen com hora aproximada: o til entra na linha 2 e não entra no rótulo do VoiceOver", () => {
    const view = tripPillView(input({ summary: { kind: "chosen", row: row({ time: "08:46", approximate: true }) } }));
    expect(view).toMatchObject({
      line1: "A bordo",
      line2: "Campus Exemplo ~08:46",
      a11y: "Jornada. A bordo. Chega por volta de 08:46 em Campus Exemplo",
    });
  });

  it("next: a linha 2 diz a próxima paragem e o rótulo também", () => {
    const view = tripPillView(input({ summary: { kind: "next", row: row({ name: "Arrabalde da Ponte", time: "08:40" }) } }));
    expect(view).toMatchObject({
      line1: "A bordo",
      line2: "próxima: Arrabalde da Ponte",
      a11y: "Jornada. A bordo. Próxima paragem: Arrabalde da Ponte",
    });
  });

  it("sem viagem conhecida (summary null): Em viagem, sem linha 2", () => {
    const view = tripPillView(input({ summary: null, progress: null }));
    expect(view).toMatchObject({
      line1: "Em viagem",
      line2: null,
      a11y: "Jornada. Em viagem",
      quarters: 0,
    });
  });
});

describe("ringQuarters: o anel em quartos (C3)", () => {
  it("sem progresso é 0", () => {
    expect(ringQuarters(null)).toBe(0);
  });

  it("pelo piso de quatro vezes a fração: 0, 0.24 e 0.25", () => {
    expect(ringQuarters(0)).toBe(0);
    expect(ringQuarters(0.24)).toBe(0);
    expect(ringQuarters(0.25)).toBe(1);
  });

  it("0,5 vale 2 quartos", () => {
    expect(ringQuarters(0.5)).toBe(2);
    expect(ringQuarters(0.49)).toBe(1);
    expect(ringQuarters(0.51)).toBe(2);
  });

  it("abaixo de 1 ainda não fecha o anel; 1 vale 4", () => {
    expect(ringQuarters(0.99)).toBe(3);
    expect(ringQuarters(1)).toBe(4);
  });

  it("fora de 0 a 1 fica no limite", () => {
    expect(ringQuarters(-0.5)).toBe(0);
    expect(ringQuarters(1.5)).toBe(4);
  });
});

describe("pillDragOutcome: o limite do arrasto (C3)", () => {
  it(`o limite é ${PILL_DRAG_DISTANCE} pt`, () => {
    expect(PILL_DRAG_DISTANCE).toBe(40);
  });

  it("expandida: recolhe com 40 para a direita, nada com 39 e com 41 também recolhe", () => {
    expect(pillDragOutcome("expanded", 39)).toBeNull();
    expect(pillDragOutcome("expanded", 40)).toBe("collapse");
    expect(pillDragOutcome("expanded", 41)).toBe("collapse");
  });

  it("expandida: arrastar para a esquerda não faz nada", () => {
    expect(pillDragOutcome("expanded", -39)).toBeNull();
    expect(pillDragOutcome("expanded", -40)).toBeNull();
    expect(pillDragOutcome("expanded", -41)).toBeNull();
  });

  it("recolhida: expande com 40 para a esquerda, nada com 39", () => {
    expect(pillDragOutcome("collapsed", -39)).toBeNull();
    expect(pillDragOutcome("collapsed", -40)).toBe("expand");
    expect(pillDragOutcome("collapsed", -41)).toBe("expand");
  });

  it("recolhida: arrastar para a direita não faz nada", () => {
    expect(pillDragOutcome("collapsed", 39)).toBeNull();
    expect(pillDragOutcome("collapsed", 40)).toBeNull();
    expect(pillDragOutcome("collapsed", 41)).toBeNull();
  });
});
