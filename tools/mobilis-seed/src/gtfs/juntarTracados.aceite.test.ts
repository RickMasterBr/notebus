// Aceite do contrato v1-e4-05 (D-493), parte da ferramenta: juntarTracados põe os traçados do gerarTracados no arquivo de
// importação da rede. Dados inventados (D-091). Escrito pela coordenação; o worker não o altera.
import { describe, expect, it } from "vitest";
import { officialId } from "@notebus/domain/src/ids.ts";
import { serialize } from "../build.ts";
import { runCli } from "./juntarTracados.ts";
import type { NetworkConfig, SeedFile } from "./types.ts";

const withId = <T extends { key: string }>(x: T) => ({ id: officialId(x.key), ...x });
const POINTS: [number, number][] = [[39, -8], [39.001, -8], [39.001, -8.002]]; // cerca de 284 m
const key = (code: string) => `mobilis/2026-09-01/pattern/${code}`;

/** Dois percursos: L1 (rota r1) e L2 (rota r2), com a última paragem a `last` metros. */
function seed(last = 286): SeedFile {
  const line = withId({ key: "mobilis/line/1", code: "1", name: "Linha Exemplo", color: "#7A3FF2" });
  const stops = [1, 2].map((n) => withId({ key: `mobilis/stop/900${n}`, name: `Ponto ${n}`, aliases: [], externalId: null }));
  const patterns = ["L1", "L2"].map((code) => withId({ key: key(code), code, lineId: line.id, label: "sentido Largo", isCircular: false }));
  return {
    format: "notebus.mobilis-seed", formatVersion: 2,
    network: { name: "Rede Exemplo", timezone: "Europe/Lisbon" }, dataset: { name: "exemplo", version: "2026-09-01" },
    stops, lines: [line], patterns,
    patternStops: patterns.flatMap((p) =>
      stops.map((s, i) => withId({ key: `${p.key}/pos/${i + 1}`, patternId: p.id, position: i + 1, stopId: s.id, isTimepoint: false, timepointLabel: null, distM: i * last }))),
    timetables: [], trips: [], stopTimes: [],
  };
}
const config: NetworkConfig = {
  network: { name: "Rede Exemplo", timezone: "Europe/Lisbon" }, datasetName: "exemplo",
  lines: [{ number: "1", name: "Linha Exemplo", color: "#7A3FF2" }],
  patterns: ["1", "2"].map((n) => ({ routeId: `r${n}`, code: `L${n}`, line: "1", label: "sentido Largo", isCircular: false })),
  stops: [], holidays: [],
};
const shapes = (...rotas: string[]) =>
  JSON.stringify({ versao: 1, tolerancia_m: 5, formas: rotas.map((rota) => ({ rota, linha: "1", forma: `s-${rota}`, pontos: POINTS })) });

function run(files: Record<string, string>, extra: string[] = []) {
  const fs = new Map(Object.entries({ rede: serialize(seed()), tracados: shapes("r1", "r2"), config: JSON.stringify(config), ...files }));
  const out: string[] = [];
  const err: string[] = [];
  const before = new Map(fs);
  const code = runCli(["--rede", "rede", "--tracados", "tracados", "--config", "config", "--saida", "saida", ...extra], {
    readText: (p) => {
      const t = fs.get(p);
      if (t === undefined) throw new Error(`não existe: ${p}`);
      return t;
    },
    writeText: (p, t) => void fs.set(p, t),
    exists: (p) => fs.has(p),
    out: (s) => void out.push(s),
    err: (s) => void err.push(s),
  });
  return { code, out: out.join("\n"), err: err.join("\n"), saida: fs.get("saida"), intacto: [...before].every(([k, v]) => fs.get(k) === v) };
}

describe("juntarTracados", () => {
  it("acrescenta um traçado por percurso, pela rota da configuração, e não muda mais nada no arquivo", () => {
    const r = run({});
    expect(r.code).toBe(0);
    const { patternShapes, ...rest } = JSON.parse(r.saida!) as SeedFile;
    expect(rest).toEqual(seed());
    expect(patternShapes).toEqual(["L1", "L2"].map((c) => ({ id: officialId(`${key(c)}/shape`), key: `${key(c)}/shape`, patternId: officialId(key(c)), points: POINTS })));
    expect(r.out).toContain("percurso L1: 3 pontos, 284 m");
  });

  it("percurso sem traçado vira aviso e fica fora; o arquivo é gravado", () => {
    const r = run({ tracados: shapes("r2") });
    expect(r.code).toBe(0);
    expect((JSON.parse(r.saida!) as SeedFile).patternShapes!.map((s) => s.patternId)).toEqual([officialId(key("L2"))]);
    expect(r.out).toContain("aviso: percurso L1: sem traçado");
  });

  it("traçado com mais de 5% de diferença para a última paragem é recusado, dos dois lados, sem gravar", () => {
    for (const last of [265, 305]) {
      const r = run({ rede: serialize(seed(last)) });
      expect(r.code).toBe(2);
      expect(r.err).toContain("percurso L1: traçado com 284 m");
      expect(r.saida).toBeUndefined();
    }
    for (const last of [275, 295]) expect(run({ rede: serialize(seed(last)) }).code).toBe(0);
  });

  it("arquivo inválido, de outra versão, saída que já existe ou argumento errado: 2 e nada muda", () => {
    const cases: Record<string, string>[] = [{ rede: "{}" }, { rede: "não é json" }, { config: "{}" }, { tracados: '{"versao":2,"formas":[]}' }, { saida: "antes" }];
    for (const files of cases) {
      const r = run(files);
      expect(r.code).toBe(2);
      expect(r.intacto).toBe(true);
      expect(r.err).not.toBe("");
    }
    expect(run({}, ["--outro"]).code).toBe(2);
    const over = run({ saida: "antes" }, ["--sobrescrever"]);
    expect(over.code).toBe(0);
    expect(over.saida).not.toBe("antes");
  });
});
