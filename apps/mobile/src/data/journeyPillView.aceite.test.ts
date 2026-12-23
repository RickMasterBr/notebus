/// <reference types="node" />
// Aceite do v1-e4-14 (D-575). Dados inventados (D-091). Janeiro: Lisboa = UTC.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type JourneyPillViewInput, hasPlannedJourney, journeyPillView } from "./journeyPillView";
import type { JourneyStopsView } from "./journeyStops";
import type { JourneyNow, JourneyPlan } from "./journeyView";
import type { TripPillView } from "./tripPillView";

const at = (hhmm: string) => Date.UTC(2027, 0, 7, Number(hhmm.slice(0, 2)), Number(hhmm.slice(3)));
const stop = (name: string, position: number) => ({ patternStopId: `ps${position}`, stopId: `s${position}`, name, position });

const plan: JourneyPlan = {
  version: 1, originPlaceId: "o", destinationPlaceId: "d", destinationName: "Escola Exemplo", destinationLat: 1, destinationLon: 1,
  optionId: "op", lineId: "l", lineCode: "1", patternId: "p", tripId: "t", serviceDate: "2027-01-07",
  board: stop("Praça Exemplo", 1), alight: stop("Campus Exemplo", 5), walkToStopMin: 5, walkToPlaceMin: 4,
  leaveAt: at("08:00"), beAtStop: at("08:07"), scheduledAt: at("08:10"), early: at("08:09"), usual: at("08:12"), until: at("08:16"),
  arriveAt: at("08:30"), arriveUntil: at("08:35"), fromRecords: true,
};

const journey = (over: Partial<JourneyNow> = {}): JourneyNow => ({
  id: "j", state: "planned", outcome: null, plan, rideId: null, boardPatternStopId: null, alightPatternStopId: null,
  leftOriginAt: null, stopArrivedAt: null, boardedAt: null, alightedAt: null, arrivedAt: null, arrivalEstimated: false,
  arriveExpectedAt: null, ...over,
});

const stops = (nextIsAlight: boolean, withAlight = true): JourneyStopsView => ({
  next: null,
  alight: withAlight ? { position: 5, stopId: "s5", name: "Campus Exemplo", time: "08:30", approximate: true, number: null, minute: 510 } : null,
  nextIsAlight, remaining: 3, dots: [], progress: 0.5, collapsed: [], nowMinute: 500,
});

const input = (over: Partial<JourneyPillViewInput> = {}): JourneyPillViewInput => ({
  journey: journey(), kind: "records", now: at("07:50"), openRide: false, ride: null, keyboardOpen: false, sheetOpen: false,
  userCollapsed: false, progress: null, line: { code: "1", color: "#7CB342" }, ...over,
});

const today: TripPillView = { mode: "expanded", line1: "A bordo", line2: "x 08:30", a11y: "a", quarters: 2, line: null };
const line1 = (over: Partial<JourneyPillViewInput>) => journeyPillView(null, input(over))?.line1 ?? null;

describe("sem Jornada a pílula é a de sempre (C1)", () => {
  it.each([null, journey({ plan: null }), journey({ plan: null, state: "riding" })])("devolve o mesmo objeto, ou null: %#", (j) => {
    for (const kind of ["records", "trip", "home", "lineDetail", "alarmIntro"] as const) {
      for (const openRide of [false, true]) {
        const over = { journey: j, kind, openRide, keyboardOpen: openRide, sheetOpen: openRide };
        expect(journeyPillView(today, input(over))).toBe(today);
        expect(journeyPillView(null, input(over))).toBeNull();
      }
    }
  });
});

describe("um texto por momento (C2)", () => {
  it("Planejada: só nos 15 minutos antes de sair", () => {
    expect(line1({ now: at("07:44") })).toBeNull();
    expect(line1({ now: at("07:45") })).toBe("Sair às 08:00 · em 15 min");
    expect(line1({ now: at("08:00") })).toBe("Sair agora");
  });

  it("A caminho, No ponto e atrasado", () => {
    const walking = journey({ state: "walking_to_stop", leftOriginAt: at("08:00") });
    expect(line1({ journey: walking, now: at("08:02") })).toBe("no ponto às 08:05");
    const waiting = journey({ state: "at_stop", stopArrivedAt: at("08:05") });
    expect(line1({ journey: waiting, now: at("08:08") })).toBe("passa em ~4 min");
    expect(line1({ journey: waiting, now: at("08:14") })).toBe("atrasado 2 min · até 08:16");
    expect(line1({ journey: waiting, now: at("08:17") })).toBe("já deveria ter passado");
    expect(line1({ journey: waiting, now: at("08:46") })).toBeNull();
  });

  it("A bordo, Descendo e A pé", () => {
    const riding = journey({ state: "riding", rideId: "r" });
    const onBus = { journey: riding, openRide: true, now: at("08:20"), progress: 0.5 };
    expect(journeyPillView(null, input({ ...onBus, ride: { lineCode: "1", stops: stops(false) } }))).toMatchObject({
      line1: "Campus Exemplo ~08:30", line2: null, quarters: 2, wrap: true, a11y: "Jornada. Campus Exemplo 08:30",
    });
    expect(line1({ ...onBus, ride: { lineCode: "1", stops: stops(true) } })).toBe("a próxima deve ser a sua");
    expect(line1(onBus)).toBe("A bordo");
    const walk = journey({ state: "walking_to_place", arriveExpectedAt: at("08:36") });
    expect(journeyPillView(null, input({ journey: walk, now: at("08:32") }))).toMatchObject({
      line1: "Escola Exemplo às 08:36", quarters: 0, target: "home",
    });
  });

  it("a viagem aberta ganha do plano; a bordo sem viagem aberta não mostra nada", () => {
    expect(line1({ openRide: true, now: at("08:20") })).toBe("A bordo");
    expect(line1({ journey: journey({ state: "riding" }), now: at("08:20") })).toBeNull();
  });

  it("some na Concluída, e a viagem que fechou não deixa a de sempre no lugar", () => {
    const done = journey({ state: "done", outcome: "arrived", arrivedAt: at("08:36") });
    expect(journeyPillView(today, input({ journey: done, now: at("08:40") }))).toBeNull();
  });
});

describe("onde e como aparece (C3)", () => {
  it.each(["home", "trip", "alarmIntro"] as const)("nunca em %s", (kind) => {
    expect(journeyPillView(today, input({ kind }))).toBeNull();
  });

  it("some com o teclado; recolhe com folha por cima ou pelo arrasto", () => {
    expect(journeyPillView(today, input({ keyboardOpen: true }))).toBeNull();
    expect(journeyPillView(null, input({}))?.mode).toBe("expanded");
    expect(journeyPillView(null, input({ sheetOpen: true }))?.mode).toBe("collapsed");
    expect(journeyPillView(null, input({ userCollapsed: true }))?.mode).toBe("collapsed");
    expect(journeyPillView(null, input({ kind: "lineDetail", sheetOpen: true }))?.mode).toBe("collapsed");
  });

  it("antes e depois do ônibus o toque segue o padrão, fora a A pé; o selo é o que veio", () => {
    const view = journeyPillView(null, input({}));
    expect(view?.target).toBeUndefined();
    expect(view?.line).toEqual({ code: "1", color: "#7CB342" });
    expect(view?.quarters).toBe(0);
    // Antes do ônibus o anel não anda, mesmo que sobre um progresso de outra viagem.
    expect(journeyPillView(null, input({ progress: 0.75 }))?.quarters).toBe(0);
  });

  it("hasPlannedJourney: só com plano e sem ter acabado", () => {
    expect([null, journey({ plan: null }), journey({ state: "done" }), journey()].map(hasPlannedJourney)).toEqual([false, false, false, true]);
  });
});

const read = (rel: string) => readFileSync(join(__dirname, "..", rel), "utf8").replace(/\r\n/g, "\n").replace(/\s+/g, " ");

describe("ligações (C4)", () => {
  const tela = read("nav/TelaScreen.tsx");
  const pill = read("ui/TripPill.tsx");

  it("a TelaScreen desenha o que journeyPillView devolve, com a viagem aberta pelo registro", () => {
    expect(tela).toContain("? journeyPillView(today, {");
    expect(tela).toContain('openRide: tripCard !== null || rides.some((r) => r.status === "open"),');
    expect(tela).toContain("journeyStops({ rows, board, chosenPosition: choice.position, nowMinute })");
    expect(tela).not.toContain("Date.now(");
  });

  it("o toque na A pé volta ao Início e baixa a gaveta", () => {
    expect(tela).toContain('if (target !== "home") {');
    expect(tela).toContain("StackActions.popToTop()");
    expect(tela).toContain("collapseHome();");
    expect(pill).toContain('view.target === "home" ? undefined : t("trip_pill.a11y.hint")');
  });

  it("o texto da Jornada pode ocupar duas linhas; o de sempre, uma", () => {
    expect(pill).toContain("numberOfLines={view.wrap ? (stacked ? 3 : 2) : 1}");
  });

  it("a gaveta Linha reserva o espaço da bolinha também antes do embarque", () => {
    expect(read("sheets/LineDetailSheet.tsx")).toContain("const pillInset = tripCard || hasPlannedJourney(journey) ? PILL_BUBBLE + space.sm : 0;");
  });
});
