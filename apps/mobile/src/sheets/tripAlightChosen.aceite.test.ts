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

  it("Início: sem linha escolhida, Desci aqui abre a viagem", () => {
    const home = read("sheets/HomeSheet.tsx");
    const body = /onAlight=\{\(\) => \{(.*?)onNotBoarded=/.exec(home)?.[1] ?? "";
    expect(body).toContain("void alight(");
    expect(body).toMatch(/else[^}]*dispatch\(\{ type: "push", sheet: \{ kind: "trip" \} \}\)/);
  });

  it("Tela de viagem: só a paragem escolhida é marcada e registada", () => {
    const screen = read("sheets/TripScreen.tsx");
    expect(screen).toContain("highlighted={item.position === choice.position}");
    expect(screen).toContain("rows.find((r) => r.position === choice.position)");
    expect(screen).toContain('t("trip.choose.hint")');
  });

  it("a hora da descida é a do toque, não a do relógio da tela", () => {
    for (const file of ["sheets/HomeSheet.tsx", "sheets/TripScreen.tsx", "sheets/RecordTripScreen.tsx"]) {
      const code = read(file);
      const call = /alightRecordTime\(\{(.*?)\}\)/.exec(code)?.[1] ?? "";
      expect(call, file).toContain("now: tapNow");
      expect(code, file).toMatch(/const tapNow = (now|clock)\(\);/);
    }
  });
});
