// Aceite do v1-e2-25: o importador do GTFS grava a distancia de cada paragem do percurso (`distM`, em metros inteiros).
// Feed inventado (A13), sem dado real da MOBILIS e sem relogio real.
import { describe, expect, it } from "vitest";
import { parseSeedFile } from "@notebus/domain/src/seedFormat.ts";
import { serialize } from "../build.ts";
import { generateSeed } from "./generate.ts";
import type { GtfsFeed, NetworkConfig } from "./types.ts";

const CUT = "2026-11-01";
const WEEK = ["1", "1", "1", "1", "1", "0", "0"];
const STOPS = ["s1", "s2", "s3", "s4", "s5"];
type Dist = (number | null)[];

function feed(dists: Record<string, Dist>, stopsOf: Record<string, string[]> = {}): GtfsFeed {
  const trips = Object.keys(dists);
  return {
    info: { versao: "t", inicio: "20260101", fim: "20270131" },
    rotas: [{ id: "R1", nomeCurto: "1" }],
    viagens: trips.map((id) => ({ id, rota: "R1", servico: "A-U", direcao: "0" })),
    horarios: trips.flatMap((viagem, n) => {
      const stops = stopsOf[viagem] ?? STOPS;
      return stops.map((parada, i) => ({
        viagem,
        parada,
        sequencia: i + 1,
        hora: `0${8 + n}:${String(i * 5).padStart(2, "0")}:00`,
        controle: i === 0 || i === Math.floor(stops.length / 2) || i === stops.length - 1,
        distancia: dists[viagem]![i] ?? null,
      }));
    }),
    paradas: [...STOPS, "s9"].map((id, i) => ({ id, codigo: `G${i + 1}`, nome: `Parada ${id}`, lat: 39.7 + i / 100, lon: -8.8 - i / 100 })),
    calendario: [{ servico: "A-U", dias: WEEK, inicio: "20260101", fim: "20270131" }],
    excecoes: [],
  } as GtfsFeed;
}

const config: NetworkConfig = {
  network: { name: "Rede Exemplo", timezone: "Europe/Lisbon" },
  datasetName: "exemplo",
  lines: [{ number: "1", name: "Linha Um", color: "#111111" }],
  patterns: [{ routeId: "R1", code: "L1-s1", line: "1", label: "Ida", isCircular: false }],
  stops: [{ stopId: "s1", key: "mobilis/stop/EXT1", name: "Praça", aliases: [], externalId: "EXT1" }],
  holidays: [],
};

function run(f: GtfsFeed) {
  const r = generateSeed(f, config, CUT);
  if (!r.ok) throw new Error(r.errors.map((e) => `${e.code} ${e.items.join(",")}`).join("; "));
  return r;
}
const distOf = (r: ReturnType<typeof run>) => r.seed.patternStops.map((p) => p.distM);

describe("importador: distância de cada paragem do percurso", () => {
  it("grava distM em metros inteiros, na ordem do percurso", () => {
    const r = run(feed({ t1: [0, 400, 1000, 1300, 2000], t2: [0, 400, 1000, 1300, 2000] }));
    expect(distOf(r)).toEqual([0, 400, 1000, 1300, 2000]);
  });

  it("arredonda para o metro mais próximo", () => {
    const r = run(feed({ t1: [0, 670.55, 770.24, 1300.6, 2000.4] }));
    expect(distOf(r)).toEqual([0, 671, 770, 1301, 2000]);
  });

  it("uma viagem que pula paragens não muda as distâncias do percurso", () => {
    const r = run(feed(
      { t1: [0, 400, 1000, 1300, 2000], t2: [0, 400, 1300, 2000] },
      { t2: ["s1", "s2", "s4", "s5"] },
    ));
    expect(distOf(r)).toEqual([0, 400, 1000, 1300, 2000]);
  });

  it("sem distância no feed (ou com uma lacuna): arquivo válido, sem distM e com aviso DISTANCIA_AUSENTE", () => {
    for (const dists of [[null, null, null, null, null], [0, 400, null, 1300, 2000]] as Dist[]) {
      const r = run(feed({ t1: dists }));
      expect(distOf(r).every((d) => d === undefined)).toBe(true);
      const w = r.warnings.find((x) => x.code === "DISTANCIA_AUSENTE");
      expect(w?.items).toEqual(["L1-s1"]);
    }
  });

  it("o arquivo gerado passa parseSeedFile, continua no formato 2 e guarda distM", () => {
    const r = run(feed({ t1: [0, 400, 1000, 1300, 2000] }));
    const back = parseSeedFile(JSON.parse(serialize(r.seed)));
    expect(back.formatVersion).toBe(2);
    expect(back.patternStops.map((p) => p.distM)).toEqual([0, 400, 1000, 1300, 2000]);
  });
});
