import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ptBR } from "../i18n/pt-BR";

const SHEETS_DIR = __dirname;
const MOBILE_SRC = join(SHEETS_DIR, "..");

function read(relative: string): string {
  return readFileSync(join(MOBILE_SRC, relative), "utf-8");
}

describe("tripCardHomeWiring (D-413, D-570): o cartão do Início abre a tela cheia e desce num toque", () => {
  it("o cartão do Início liga a viagem, a descida escolhida e o alight do provedor, sem abrir folha", () => {
    const hook = read("sheets/useHomeJourney.ts");
    const home = read("sheets/HomeSheet.tsx");

    expect(read("data/tripRide.ts")).toContain("tripCardHome(");
    expect(read("sheets/useAlightHere.ts")).toContain("alightRecordTime(");
    expect(hook).toContain("useTripAlightChoice(");
    expect(hook).toContain("useNowTick(");
    expect(home).toContain("stops={journey.trip?.stops}");
    expect(hook).toContain("void alightHere(");
    expect(hook + home).not.toContain('kind: "alight"');
  });

  it("tocar no cartão abre a Tela de viagem com push de trip", () => {
    const code = read("sheets/HomeSheet.tsx");

    expect(code).toContain('const openTripScreen = () => dispatch({ type: "push", sheet: { kind: "trip" } });');
    expect(code).toContain("onOpen={target ? openCard : undefined}");
    expect(code).toContain("else openTripScreen();");
  });

  it("TripCard.tsx usa a prop summary e a dica nova", () => {
    const code = read("ui/TripCard.tsx");

    expect(code).toContain("summary?: { etaText: string | null; nextLine: string | null }");
    expect(code).toContain("summary.etaText");
    expect(code).toContain("summary?.nextLine");
    expect(code).toContain('t("home.trip.a11y.open_trip")');
  });

  it("a chave nova existe no catálogo e a antiga fica (o 09 limpa)", () => {
    expect(ptBR["home.trip.a11y.open_trip"]).toBe("Abre a viagem");
    expect(ptBR["home.trip.a11y.open_list"]).toBeTruthy();
  });
});
