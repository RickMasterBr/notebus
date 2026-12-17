/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");
const read = (rel: string): string =>
  readFileSync(join(SRC, rel), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "").replace(/\s+/g, " ");

describe("aceite: o toque na paragem só escolhe a descida (D-557)", () => {
  it("handleStopPress escolhe e não regista", () => {
    const body = /const handleStopPress = useCallback\((.*?)\[choice\]/.exec(read("sheets/TripScreen.tsx"))?.[1] ?? "";
    expect(body).toContain("choice.choose(row.position)");
    expect(body).not.toContain("handleAlightRow");
  });

  it("Desci aqui regista a paragem destacada, sem modo escolher", () => {
    const screen = read("sheets/TripScreen.tsx");
    expect(screen).toContain("rows.find((r) => r.position === highlightedPosition)");
    expect(screen).toContain("onPress={handleAlightHere}");
    expect(screen).not.toContain("setChoosing");
    expect(screen).not.toContain("trip.change_alight");
  });

  it("o cartão da viagem mostra a dica no lugar do botão de escolher", () => {
    const card = read("ui/TripLegCard.tsx");
    expect(card).not.toContain("onChooseAlight");
    expect(card).toContain('t("trip.choose.hint")');
  });
});
