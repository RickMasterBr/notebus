import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ptBR } from "../i18n/pt-BR";

const SHEETS_DIR = __dirname;
const MOBILE_SRC = join(SHEETS_DIR, "..");

describe("tripScreenWiring (D-392, D-393)", () => {
  it("SheetHost.tsx desenha trip com TripScreen e não importa mais TripSheet", () => {
    const sheetHostPath = join(SHEETS_DIR, "SheetHost.tsx");
    const code = readFileSync(sheetHostPath, "utf-8");

    expect(code).not.toContain("TripSheet");
    expect(code).toContain("TripScreen");
    expect(code).toMatch(/case\s+"trip":\s*return\s*<TripScreen/);
  });

  it("a tela cheia e os hooks dela chamam as funções da viagem e usam ScreenTopBar sem variant='modal'", () => {
    const tripScreenPath = join(SHEETS_DIR, "TripScreen.tsx");
    const code = readFileSync(tripScreenPath, "utf-8");
    const hook = readFileSync(join(SHEETS_DIR, "useHomeJourney.ts"), "utf-8");
    const alight = readFileSync(join(SHEETS_DIR, "useAlightHere.ts"), "utf-8");
    const ride = readFileSync(join(MOBILE_SRC, "data", "tripRide.ts"), "utf-8");

    expect(code).toContain("useHomeJourney(");
    expect(code).toContain("journeyFullRuler(");
    expect(ride).toContain("buildAlightList(");
    expect(ride).toContain("journeyStops(");
    expect(alight).toContain("tripDone(");
    expect(alight).toContain("alightRecordTime(");
    expect(hook).toContain("useTripAlightChoice(");
    expect(code).toMatch(/<ScreenTopBar/);
    expect(code).not.toMatch(/ScreenTopBar[\s\S]*?variant="modal"/);
  });

  it("Home.tsx chama presentationOf(", () => {
    const homePath = join(MOBILE_SRC, "screens", "Home.tsx");
    const code = readFileSync(homePath, "utf-8");

    expect(code).toContain("presentationOf(");
  });

  it("todas as 15 chaves do item 9 existem em pt-BR.ts", () => {
    const requiredKeys = [
      "trip.title.arrives",
      "trip.title.ongoing",
      "trip.next_stop",
      "trip.remaining.a11y",
      "trip.choose_alight",
      "trip.change_alight",
      "trip.choose.hint",
      "trip.alight_here",
      "trip.search.placeholder",
      "trip.done",
      "trip.done.late",
      "trip.done.early",
      "trip.boarded",
      "trip.table",
      "trip.usual",
    ];

    for (const key of requiredKeys) {
      expect(key in ptBR).toBe(true);
    }
  });
});
