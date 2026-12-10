/**
 * Aceite do SPK-10 (contrato v1-e4-00-spike-build, S-340): a lógica pura do NoteBus Spike.
 * Escrito pela coordenação; o executor não altera este arquivo.
 */
import { describe, expect, it } from "vitest";
import {
  ARQUIVO_DO_LOG,
  FORMATO_PARAGENS,
  MAX_REGIOES,
  RAIO_REGIAO_M,
  atividadesDetectadas,
  distanciaM,
  lerParagens,
  linhaDoLog,
  regioesMaisProximas,
} from "./logica";

const arquivo = (paragens: unknown, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ formato: FORMATO_PARAGENS, versao: 1, fonte: "teste", linhas: ["L1"], paragens, ...extra });

// Coordenadas inventadas (D-091: nada da MOBILIS em teste), numa grade perto de 39.75, -8.81.
const grade = Array.from({ length: 30 }, (_, i) => ({
  id: `p${String(i).padStart(2, "0")}`,
  nome: `Paragem ${i}`,
  lat: 39.75 + i * 0.001,
  lon: -8.81,
  linhas: ["L1"],
}));

describe("constantes", () => {
  it("valores fixos do spike", () => {
    expect(FORMATO_PARAGENS).toBe("notebus.spk10-paragens");
    expect(MAX_REGIOES).toBe(20);
    expect(RAIO_REGIAO_M).toBe(100);
    expect(ARQUIVO_DO_LOG).toBe("spk10-log.jsonl");
  });
});

describe("lerParagens", () => {
  it("lê o arquivo válido e devolve as paragens na mesma ordem", () => {
    const lidas = lerParagens(arquivo(grade.slice(0, 3)));
    expect(lidas).toEqual(grade.slice(0, 3));
  });

  it("recusa formato ou versão diferentes", () => {
    expect(() => lerParagens(arquivo(grade, { formato: "outro" }))).toThrow();
    expect(() => lerParagens(arquivo(grade, { versao: 2 }))).toThrow();
  });

  it("recusa JSON quebrado, lista vazia e paragem sem coordenada numérica", () => {
    expect(() => lerParagens("{")).toThrow();
    expect(() => lerParagens(arquivo([]))).toThrow();
    expect(() => lerParagens(arquivo([{ ...grade[0], lat: "39.7" }]))).toThrow();
    expect(() => lerParagens(arquivo([{ ...grade[0], lon: null }]))).toThrow();
    expect(() => lerParagens(arquivo([{ ...grade[0], id: "" }]))).toThrow();
  });
});

describe("distanciaM", () => {
  it("0 no mesmo ponto e ~111 m por 0,001 grau de latitude", () => {
    expect(distanciaM({ lat: 39.75, lon: -8.81 }, { lat: 39.75, lon: -8.81 })).toBe(0);
    const d = distanciaM({ lat: 39.75, lon: -8.81 }, { lat: 39.751, lon: -8.81 });
    expect(d).toBeGreaterThan(110);
    expect(d).toBeLessThan(112);
  });
});

describe("regioesMaisProximas", () => {
  it("devolve no máximo 20 regiões, da mais perto para a mais longe, com raio 100 m e entrada e saída", () => {
    const r = regioesMaisProximas(grade, { lat: 39.75, lon: -8.81 });
    expect(r).toHaveLength(20);
    expect(r.map((x) => x.identifier)).toEqual(grade.slice(0, 20).map((p) => p.id));
    expect(r[0]).toEqual({ identifier: "p00", latitude: 39.75, longitude: -8.81, radius: 100, notifyOnEnter: true, notifyOnExit: true });
  });

  it("o ponto no meio da grade pega as vizinhas dos dois lados", () => {
    const r = regioesMaisProximas(grade, { lat: 39.765, lon: -8.81 }, 3);
    expect(r.map((x) => x.identifier).sort()).toEqual(["p14", "p15", "p16"]);
    expect(r[0]!.identifier).toBe("p15");
  });

  it("com menos paragens que o máximo, devolve todas; não altera a lista recebida", () => {
    const tres = grade.slice(0, 3);
    const copia = structuredClone(tres);
    expect(regioesMaisProximas(tres, { lat: 39.8, lon: -8.81 })).toHaveLength(3);
    expect(tres).toEqual(copia);
  });

  it("empate de distância desempata pelo id", () => {
    const iguais = [
      { id: "b", nome: "B", lat: 39.751, lon: -8.81, linhas: [] },
      { id: "a", nome: "A", lat: 39.749, lon: -8.81, linhas: [] },
    ];
    expect(regioesMaisProximas(iguais, { lat: 39.75, lon: -8.81 }).map((x) => x.identifier)).toEqual(["a", "b"]);
  });
});

describe("atividadesDetectadas", () => {
  it("lista em ordem alfabética só as detectadas; nulo vira lista vazia", () => {
    const off = { detected: false, confidence: 0 };
    const on = { detected: true, confidence: 2 };
    expect(atividadesDetectadas({ walking: on, automotive: on, stationary: off, running: off, cycling: off, unknown: off })).toEqual([
      "automotive",
      "walking",
    ]);
    expect(atividadesDetectadas(null)).toEqual([]);
  });
});

describe("linhaDoLog", () => {
  it("uma linha JSON terminada em \\n que volta ao mesmo objeto", () => {
    const reg = { t: "ponto", modo: "continuo30", lat: 39.75, passos: null };
    const linha = linhaDoLog(reg);
    expect(linha.endsWith("\n")).toBe(true);
    expect(linha.slice(0, -1).includes("\n")).toBe(false);
    expect(JSON.parse(linha)).toEqual(reg);
  });
});
