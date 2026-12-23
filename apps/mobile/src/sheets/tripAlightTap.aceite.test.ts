/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");
const read = (rel: string): string =>
  readFileSync(join(SRC, rel), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "").replace(/\s+/g, " ");

describe("aceite: o toque na paragem só escolhe a descida (D-557)", () => {
  it("na gaveta Descer em, tocar escolhe e fecha, e não regista (D-576)", () => {
    const drawer = read("sheets/AlightChoiceModal.tsx");
    const body = /const choose = \((.*?)\};/.exec(drawer)?.[1] ?? "";
    expect(body).toContain("onChoose(next); onClose();");
    expect(drawer).toContain("onPress={() => choose(row.position)}");
    expect(drawer).not.toMatch(/useRegistro|alightRecordTime|useAlightHere|alightHere/);
    expect(read("sheets/useHomeJourney.ts")).toContain("onChoose: choice.choose,");
  });

  it("Desci aqui regista a paragem escolhida, por um só caminho, no Início e na tela cheia", () => {
    const hook = read("sheets/useHomeJourney.ts");
    expect(hook).toContain("useAlightHere(tripCard, trip?.alightRow ?? null, onAlighted)");
    expect(hook).toContain('else if (id === "alight") void alightHere();');
    expect(read("sheets/useAlightHere.ts")).toContain("ok = await alight(card, row, time);");
    for (const file of ["sheets/HomeSheet.tsx", "sheets/TripScreen.tsx"]) {
      const code = read(file);
      expect(code, file).toContain("onButton={journey.onButton}");
      expect(code, file).not.toContain("alight(");
      expect(code, file).not.toContain("trip.change_alight");
    }
  });

  it("o cartão da viagem mostra a dica no lugar do botão de escolher", () => {
    const card = read("ui/TripLegCard.tsx");
    expect(card).not.toContain("onChooseAlight");
    expect(card).toContain('t("trip.choose.hint")');
  });
});
