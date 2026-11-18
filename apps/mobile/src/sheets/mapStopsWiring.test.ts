/// <reference types="node" />
/**
 * Guardas de ligação de paragens no mapa e "Do outro lado" na folha Ponto (ideia 253, D-419..D-422).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ptBR } from "../i18n/pt-BR";

const root = join(__dirname, "..");

const read = (rel: string) =>
  readFileSync(join(root, rel), "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[\s;{(,])\/\/.*$/gm, "$1");

const mapBackdrop = read("screens/MapBackdrop.tsx");
const stopSheet = read("sheets/StopSheet.tsx");

describe("ligação do mapa de paragens (MapBackdrop e StopSheet)", () => {
  it("MapBackdrop não usa cluster nem clusterMaxZoom", () => {
    expect(mapBackdrop).not.toContain("cluster={true}");
    expect(mapBackdrop).not.toContain("clusterMaxZoom");
  });

  it("MapBackdrop chama mapLayerSpec(, resolveMapTap( e optionStopIdsOf(", () => {
    expect(mapBackdrop).toContain("mapLayerSpec(");
    expect(mapBackdrop).toContain("resolveMapTap(");
    expect(mapBackdrop).toContain("optionStopIdsOf(");
  });

  it("MapBackdrop tem maxZoom={17} e hitbox de 16 nos quatro lados", () => {
    expect(mapBackdrop).toContain("maxZoom={17}");
    expect(mapBackdrop.replace(/\s+/g, " ")).toContain(
      "hitbox={{ top: 16, right: 16, bottom: 16, left: 16 }}",
    );
  });

  it("StopSheet chama twinOf(", () => {
    expect(stopSheet).toContain("twinOf(");
  });

  it("chaves stop.twin e stop.twin.a11y existem em pt-BR.ts", () => {
    expect(ptBR["stop.twin"]).toBe("Do outro lado: {{direction}}");
    expect(ptBR["stop.twin.a11y"]).toBe("Abrir a paragem do outro lado, {{direction}}");
  });
});
