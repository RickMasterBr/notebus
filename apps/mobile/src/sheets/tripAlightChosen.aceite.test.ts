/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { matchNetworkOf } from "../data/records";
import { buildTripCard } from "../data/rideView";
import { THURSDAY, fixture, lineId, lisbon, stopId } from "../data/registroFixture";
import { tripCardHome } from "../data/tripCardHome";

const SRC = join(__dirname, "..");
const read = (rel: string): string =>
  readFileSync(join(SRC, rel), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "").replace(/\s+/g, " ");

describe("aceite: sem descida escolhida nada é registado (D-558)", () => {
  it("sem escolha o cartão do Início não tem linha para registar", async () => {
    const { data } = await fixture();
    const boarding = {
      stopId: stopId("A"),
      lineId: lineId("1"),
      observedAt: lisbon(THURSDAY, "08:12", "30"),
      observedEndAt: null,
      kind: "boarded" as const,
      mode: "live" as const,
    };
    const card = buildTripCard("r", boarding, data, matchNetworkOf(data), [], lisbon(THURSDAY, "08:13"))!;
    const at = lisbon(THURSDAY, "08:46");

    expect(tripCardHome({ card, data, chosenPosition: null, now: at }).alightRow).toBeNull();
    expect(tripCardHome({ card, data, chosenPosition: 99, now: at }).alightRow).toBeNull();
    expect(tripCardHome({ card, data, chosenPosition: 7, now: at }).alightRow?.position).toBe(7);
  });

  it("sem linha escolhida, Desci aqui abre a gaveta Descer em, no Início e na tela cheia, e não regista (D-576)", () => {
    const hook = read("sheets/useHomeJourney.ts");
    expect(hook).toMatch(/if \(id === "choose_alight" \|\| \(id === "alight" && trip\.alightRow === null\)\) setChoosingRide\(tripCard\.rideId\); else if \(id === "alight"\) void alightHere\(\);/);
    expect(read("sheets/useAlightHere.ts")).toContain("if (!card?.trip || !row || ");
    for (const file of ["sheets/HomeSheet.tsx", "sheets/TripScreen.tsx"]) expect(read(file), file).toContain("<AlightChoiceModal {...journey.drawer} />");
  });

  it("gaveta: só a paragem escolhida é marcada, e a que se regista é a escolhida", () => {
    const drawer = read("sheets/AlightChoiceModal.tsx");
    expect(drawer).toContain("highlighted={row.position === position}");
    expect(drawer).toContain("rows.find((r) => r.position === position) ?? null");
    expect(read("sheets/useHomeJourney.ts")).toContain("position: trip?.stops.alight?.position ?? null,");
    expect(read("data/tripRide.ts")).toContain("alightRow: tripCardHome(input).alightRow,");
  });

  it("a hora da descida é a do toque, não a do relógio da tela", () => {
    for (const file of ["sheets/useAlightHere.ts", "sheets/RecordTripScreen.tsx"]) {
      const code = read(file);
      const call = /alightRecordTime\(\{(.*?)\}\)/.exec(code)?.[1] ?? "";
      expect(call, file).toContain("now: tapNow");
      expect(code, file).toMatch(/const tapNow = (now|clock)\(\);/);
    }
  });
});
