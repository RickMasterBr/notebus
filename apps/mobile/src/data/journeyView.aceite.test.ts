// Aceite do v1-e4-10 (coordenação): o momento, o cartão e a pílula da Jornada. Não alterar.
import { describe, expect, it } from "vitest";
import { journeyStops } from "./journeyStops";
import { arrivalAtStop, journeyCard, journeyMoment, journeyPill, lineLabel, type JourneyNow, type JourneyPlan, type JourneyViewInput } from "./journeyView";

// Inverno: Lisboa = UTC. Ponto 08:05, tabela 08:11, cedo 08:10, costuma 08:13, até 08:16.
const at = (hhmm: string) => Date.parse(`2027-01-04T${hhmm}:00Z`);
const plan: JourneyPlan = {
  version: 1, originPlaceId: "o", destinationPlaceId: "d", destinationName: "Campus", destinationLat: 39.7, destinationLon: -8.8,
  optionId: "op", lineId: "l", lineCode: "1", patternId: "p", tripId: "t", serviceDate: "2027-01-04",
  board: { patternStopId: "ps1", stopId: "s1", name: "Arrabalde", position: 1 },
  alight: { patternStopId: "ps5", stopId: "s5", name: "Politécnico", position: 5 },
  walkToStopMin: 6, walkToPlaceMin: 4,
  leaveAt: at("08:00"), beAtStop: at("08:06"), scheduledAt: at("08:11"),
  early: at("08:10"), usual: at("08:13"), until: at("08:16"), arriveAt: at("08:30"), arriveUntil: at("08:35"), fromRecords: true,
};
const journey = (over: Partial<JourneyNow> = {}): JourneyNow => ({
  id: "j", state: "planned", outcome: null, plan, rideId: null, boardPatternStopId: "ps1", alightPatternStopId: "ps5",
  leftOriginAt: null, stopArrivedAt: null, boardedAt: null, alightedAt: null, arrivedAt: null, arrivalEstimated: false, arriveExpectedAt: null, ...over,
});
const input = (over: Partial<JourneyViewInput> = {}): JourneyViewInput => ({
  journey: journey(), now: at("07:50"), openRide: false, ride: null, alightName: null, tableDiffMin: null, ...over,
});
const walking = (left = "08:00") => journey({ state: "walking_to_stop", leftOriginAt: at(left) });
const ids = (i: JourneyViewInput) => journeyCard(i)!.buttons.map((b) => b.id);
const ctx = { openRide: false, nextIsAlight: false };

const rows = [2, 3, 4, 5, 6].map((position, i) => ({ position, stopId: `s${position}`, name: position === 5 ? "Politécnico" : `Paragem ${position}`, time: `08:${16 + i * 3}`, approximate: true, number: null, minute: 496 + i * 3 }));
const stops = (nowMinute: number, chosenPosition: number | null = 5) =>
  journeyStops({ rows, board: { position: 1, name: "Arrabalde", time: "08:13" }, chosenPosition, nowMinute });
const riding = (nowMinute: number, over: Partial<JourneyViewInput> = {}, chosen: number | null = 5) =>
  input({ journey: journey({ state: "riding", boardedAt: at("08:13") }), openRide: true, now: at("08:14"), ride: { lineCode: "1", stops: stops(nowMinute, chosen), delayMin: 4 }, ...over });

describe("momento", () => {
  it.each([
    ["planned", journey(), "08:15", "planned"], ["planned", journey(), "08:16", "planned"], ["planned", journey(), "08:17", null],
    ["a caminho antes da chegada prevista", walking(), "08:05", "walking"],
    ["na chegada prevista passa para No ponto", walking(), "08:06", "at_stop"],
    ["depois da chegada", walking(), "08:07", "at_stop"],
    ["antes do costuma", walking(), "08:12", "at_stop"], ["no costuma", walking(), "08:13", "at_stop"], ["depois do costuma", walking(), "08:14", "late"],
    ["antes do até", walking(), "08:15", "late"], ["no até", walking(), "08:16", "late"], ["depois do até", walking(), "08:17", "overdue"],
    ["30 min depois do até, um antes", walking(), "08:45", "overdue"], ["30 min depois do até", walking(), "08:46", null], ["depois", walking(), "08:47", null],
    ["toque em Cheguei ao ponto, antes da hora prevista", journey({ state: "at_stop", stopArrivedAt: at("08:02") }), "08:02", "at_stop"],
  ] as const)("%s (%#)", (_n, j, now, expected) => {
    expect(journeyMoment(j, at(now), ctx)).toBe(expected);
  });

  it("a chegada prevista é a saída mais o tempo a pé; sem tempo a pé, a hora de estar no ponto", () => {
    expect(arrivalAtStop(walking("07:57"))).toBe(at("08:03"));
    expect(arrivalAtStop(journey({ state: "walking_to_stop", leftOriginAt: at("07:57"), plan: { ...plan, walkToStopMin: null } }))).toBe(at("08:06"));
  });

  it("a viagem aberta ganha do plano; a descida próxima vira Descendo; sem plano e sem viagem, nada", () => {
    expect(journeyMoment(walking(), at("08:14"), { openRide: true, nextIsAlight: false })).toBe("riding");
    expect(journeyMoment(null, at("08:14"), { openRide: true, nextIsAlight: true })).toBe("alighting");
    expect(journeyMoment(null, at("08:14"), ctx)).toBeNull();
    expect(journeyMoment(journey({ plan: null }), at("08:14"), ctx)).toBeNull();
  });

  it("a Concluída fica 30 minutos; desistência não aparece", () => {
    const done = journey({ state: "done", outcome: "arrived", arrivedAt: at("08:35") });
    expect(journeyMoment(done, at("09:04"), ctx)).toBe("done");
    expect(journeyMoment(done, at("09:05"), ctx)).toBeNull();
    expect(journeyMoment(done, at("09:06"), ctx)).toBeNull();
    expect(journeyMoment(journey({ state: "done", outcome: "gave_up" }), at("08:00"), ctx)).toBeNull();
  });
});

describe("cartão antes do ônibus", () => {
  it("Planejada", () => {
    const card = journeyCard(input())!;
    expect(card.title).toBe("Planejada");
    expect(card.phrase).toBe("Saia às 08:00 para pegar a L1 das 08:11.");
    expect(card.big).toBe("~08:13");
    expect(card.lines).toEqual(["no ponto Arrabalde · 6 min a pé"]);
    expect(card.buttons.map((b) => [b.label, b.primary])).toEqual([["Saí agora", true], ["Trocar", false], ["Cancelar", false]]);
    expect(card.ruler!.note).toEqual({ kind: "slack", text: "4 min de folga" });
  });
  it("Planejada: na hora de sair a frase muda; sem tempo a pé não escreve 0 min", () => {
    expect(journeyCard(input({ now: at("07:59") }))!.phrase).toContain("Saia às 08:00");
    expect(journeyCard(input({ now: at("08:00") }))!.phrase).toBe("Saia agora para pegar a L1 das 08:11.");
    expect(journeyCard(input({ journey: journey({ plan: { ...plan, walkToStopMin: null } }) }))!.lines).toEqual(["no ponto Arrabalde"]);
  });
  it("A caminho", () => {
    const card = journeyCard(input({ journey: walking("07:58"), now: at("08:01") }))!;
    expect(card.phrase).toBe("Você deve chegar ao ponto às 08:04.");
    expect(card.lines).toEqual(["no ponto Arrabalde"]);
    expect(card.buttons.map((b) => b.label)).toEqual(["Cheguei ao ponto", "Cancelar"]);
  });
  it("No ponto: desde só com o toque; a frase conta até o costuma", () => {
    const byClock = journeyCard(input({ journey: walking(), now: at("08:11") }))!;
    expect(byClock.title).toBe("No ponto");
    expect(byClock.phrase).toBe("Seu ônibus deve passar em 2 minutos.");
    expect(byClock.lines).toEqual(["L1 das 08:11"]);
    expect(byClock.buttons.map((b) => b.label)).toEqual(["Registrar embarque", "Perdi", "Cancelar"]);
    const tapped = journeyCard(input({ journey: journey({ state: "at_stop", stopArrivedAt: at("08:04") }), now: at("08:12") }))!;
    expect(tapped.title).toBe("No ponto desde 08:04");
    expect(tapped.phrase).toBe("Seu ônibus deve passar em 1 minuto.");
    expect(journeyCard(input({ journey: walking(), now: at("08:13") }))!.phrase).toBe("Seu ônibus deve passar agora.");
  });
  it("atrasado e já deveria ter passado, com o até e os mesmos botões", () => {
    const one = journeyCard(input({ journey: walking(), now: at("08:14") }))!;
    expect(one.phrase).toBe("Seu ônibus está 1 minuto atrasado.");
    expect(one.big).toBe("até 08:16");
    expect(journeyCard(input({ journey: walking(), now: at("08:16") }))!.phrase).toBe("Seu ônibus está 3 minutos atrasado.");
    const over = journeyCard(input({ journey: walking(), now: at("08:17") }))!;
    expect(over.phrase).toBe("Seu ônibus já deveria ter passado.");
    expect(over.big).toBe("até 08:16");
    expect(ids(input({ journey: walking(), now: at("08:17") }))).toEqual(["board", "miss", "cancel"]);
  });
});

describe("cartão a bordo, a pé e concluída", () => {
  it("A bordo com descida: minutos na frase, hora no número grande", () => {
    const card = journeyCard(riding(497))!;
    expect(card.title).toBe("A bordo");
    expect(card.phrase).toBe("Você chega em 8 minutos.");
    expect(card.big).toBe("~08:25");
    expect(card.lines).toEqual(["Próxima: Paragem 3", "faltam 3 paragens · 4 min de atraso"]);
    expect(card.buttons.map((b) => [b.label, b.primary])).toEqual([["Descer em Politécnico ›", false], ["Desci aqui", false]]);
    expect(card.fullOnly.map((b) => b.label)).toEqual(["Não embarquei", "Dispensar"]);
    expect(journeyCard(riding(504))!.phrase).toBe("A próxima deve ser a sua.");
  });
  it("sem descida escolhida: Escolher onde descer, sem hora e sem frase", () => {
    const card = journeyCard(riding(497, {}, null))!;
    expect(card.buttons[0]!.label).toBe("Escolher onde descer");
    expect(card.big).toBeNull();
    expect(card.phrase).toBeNull();
  });
  it("Descendo: Desci aqui cheio", () => {
    const card = journeyCard(riding(503))!;
    expect(card.moment).toBe("alighting");
    expect(card.phrase).toBe("A próxima deve ser a sua.");
    expect(card.buttons.find((b) => b.id === "alight")!.primary).toBe(true);
  });
  it("A pé até o destino; lugar sem posição não tem Como chegar; sem tempo a pé, sem hora", () => {
    const walk = journey({ state: "walking_to_place", alightedAt: at("08:26"), arriveExpectedAt: at("08:30") });
    const card = journeyCard(input({ journey: walk, now: at("08:27") }))!;
    expect(card.title).toBe("A pé até Campus");
    expect(card.phrase).toBe("Você deve chegar às 08:30.");
    expect(card.lines).toEqual(["desceu em Politécnico às 08:26"]);
    expect(card.buttons.map((b) => b.label)).toEqual(["Cheguei", "Como chegar"]);
    const bare = journeyCard(input({ journey: { ...walk, arriveExpectedAt: null, plan: { ...plan, destinationLat: null, destinationLon: null } }, now: at("08:27"), alightName: "Estádio" }))!;
    expect(bare.phrase).toBe("A pé até Campus.");
    expect(bare.title).toBeNull();
    expect(bare.lines).toEqual(["desceu em Estádio às 08:26"]);
    expect(bare.buttons.map((b) => b.id)).toEqual(["arrived"]);
  });
  it("Concluída", () => {
    const done = journey({ state: "done", outcome: "arrived", leftOriginAt: at("08:00"), stopArrivedAt: at("08:06"), boardedAt: at("08:13"), alightedAt: at("08:26"), arrivedAt: at("08:30") });
    const card = journeyCard(input({ journey: done, now: at("08:31"), tableDiffMin: 2 }))!;
    expect(card.phrase).toBe("Chegou às 08:30.");
    expect(card.lines).toEqual(["30 min porta a porta", "2 min depois da tabela"]);
    expect(card.buttons.map((b) => b.label)).toEqual(["Fechar"]);
    expect(card.summary!.segments.map((s) => s.kind)).toEqual(["walk", "wait", "bus"]);
    expect(journeyCard(input({ journey: { ...done, arrivalEstimated: true }, now: at("08:31") }))!.phrase).toBe("Chegou por volta das 08:30.");
  });
});

describe("pílula", () => {
  const text = (i: JourneyViewInput) => journeyPill(i)?.text ?? null;
  it("Planejada só nos 15 minutos antes de sair", () => {
    expect(text(input({ now: at("07:44") }))).toBeNull();
    expect(text(input({ now: at("07:45") }))).toBe("Sair às 08:00 · em 15 min");
    expect(text(input({ now: at("07:46") }))).toBe("Sair às 08:00 · em 14 min");
    expect(text(input({ now: at("07:59") }))).toBe("Sair às 08:00 · em 1 min");
    expect(text(input({ now: at("08:00") }))).toBe("Sair agora");
  });
  it("um texto por momento", () => {
    expect(text(input({ journey: walking("07:58"), now: at("08:01") }))).toBe("no ponto às 08:04");
    expect(text(input({ journey: walking(), now: at("08:11") }))).toBe("passa em ~2 min");
    expect(text(input({ journey: walking(), now: at("08:13") }))).toBe("passa agora");
    expect(text(input({ journey: walking(), now: at("08:14") }))).toBe("atrasado 1 min · até 08:16");
    expect(text(input({ journey: walking(), now: at("08:17") }))).toBe("já deveria ter passado");
    expect(text(riding(497))).toBe("Politécnico ~08:25");
    expect(journeyPill(riding(497))!.a11y).toBe("Jornada. Politécnico 08:25");
    expect(text(riding(497, {}, null))).toBe("A bordo");
    expect(text(riding(503))).toBe("a próxima deve ser a sua");
    expect(text(input({ journey: journey({ state: "walking_to_place", arriveExpectedAt: at("08:30") }), now: at("08:27") }))).toBe("Campus às 08:30");
    expect(text(input({ journey: journey({ state: "done", outcome: "arrived", arrivedAt: at("08:30") }), now: at("08:31") }))).toBeNull();
  });
});

describe("propriedades", () => {
  const states = [journey(), walking(), journey({ state: "at_stop", stopArrivedAt: at("08:03") })];
  const minutes = Array.from({ length: 90 }, (_, i) => at("07:30") + i * 60_000);
  it("a mesma hora nunca está na frase e no cartão", () => {
    for (const j of states) for (const now of minutes) {
      const card = journeyCard(input({ journey: j, now }));
      if (!card?.phrase) continue;
      const shown = [card.title, card.big, ...card.lines].join(" ");
      for (const hhmm of card.phrase.match(/\d\d:\d\d/g) ?? []) expect(shown, `${j.state} ${new Date(now).toISOString()}`).not.toContain(hhmm);
    }
  });
  it("o momento só anda para a frente com o relógio, e os segundos não mudam nada", () => {
    const order = ["walking", "planned", "at_stop", "late", "overdue", null];
    for (const j of states) {
      let last = 0;
      for (const now of minutes) {
        const moment = journeyMoment(j, now, ctx);
        const i = order.indexOf(moment);
        expect(i).toBeGreaterThanOrEqual(last);
        last = i;
        expect(journeyMoment(j, now + 59_999, ctx)).toBe(moment);
      }
    }
  });
  it("nenhum texto fica com {{ }} e todo botão tem rótulo", () => {
    for (const j of states) for (const now of minutes) {
      const i = input({ journey: j, now });
      const card = journeyCard(i);
      expect(JSON.stringify([card, journeyPill(i)])).not.toContain("{{");
      for (const b of card?.buttons ?? []) expect(b.label.length * b.a11y.length).toBeGreaterThan(0);
      if (card) expect(card.a11y).not.toContain("~");
    }
  });
  it("o código da linha ganha o L só se for número", () => {
    expect(lineLabel("9")).toBe("L9");
    expect(lineLabel("L9")).toBe("L9");
    expect(lineLabel("Azul")).toBe("Azul");
  });
});
