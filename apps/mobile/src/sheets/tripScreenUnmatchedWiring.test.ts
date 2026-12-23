/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const MOBILE_SRC = join(__dirname, "..");

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
}

function read(rel: string): string {
  return stripComments(readFileSync(join(MOBILE_SRC, rel), "utf8")).replace(/\s+/g, " ");
}

describe("tripScreenUnmatchedWiring (ideia 497)", () => {
  it("C1: ramo unmatched && card ? mostra aviso, linha/horário e próxima antes do cartão da Jornada, sem Desci aqui", () => {
    const screen = read("sheets/TripScreen.tsx");

    expect(screen).toContain("card.unmatched");
    expect(screen).toContain("card.trip === null");
    expect(screen).toContain("trip_card.unmatched");
    expect(screen).toContain("card.unmatchedNext");
    expect(screen).toContain("LineBadge");
    expect(screen).toContain("card.stopName");
    expect(screen).toContain("card.boardedTime");

    const unmatchedIdx = screen.indexOf("unmatched && card ?");
    const listIdx = screen.indexOf("shouldStackTripButtons(fontScale) ?");
    expect(unmatchedIdx).toBeGreaterThan(-1);
    expect(listIdx).toBeGreaterThan(-1);
    expect(unmatchedIdx).toBeLessThan(listIdx);

    const alightHereCalls = screen.match(/t\("trip\.alight_here"\)/g) ?? [];
    expect(alightHereCalls).toHaveLength(0);
  });

  it("C2: ramo unmatched desenha Não embarquei e Dispensar ligados a notBoarded(card) e dismiss(card)", () => {
    const screen = read("sheets/TripScreen.tsx");

    expect(screen).toContain("notBoarded");
    expect(screen).toContain("notBoarded(card)");
    expect(screen).toContain("dismiss");
    expect(screen).toContain("dismiss(card)");
    expect(screen).toContain("home.trip.not_boarded_button");
    expect(screen).toContain("home.trip.dismiss_button");
  });

  it("C4: nenhuma chave trip.unmatched foi criada em pt-BR.ts", () => {
    const pt = read("i18n/pt-BR.ts");

    expect(pt).not.toContain('"trip.unmatched"');
    expect(pt).toContain('"trip_card.unmatched"');
    expect(pt).toContain('"home.trip.not_boarded_button"');
    expect(pt).toContain('"home.trip.dismiss_button"');
  });
});
