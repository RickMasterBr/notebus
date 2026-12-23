/**
 * Põe os traçados (`mobilis-<corte>.shapes.json`, do `gerarTracados`) dentro do arquivo de importação da rede (D-493):
 *   node --experimental-strip-types tools/mobilis-seed/src/gtfs/juntarTracados.ts --rede <mobilis-corte.json> --tracados <mobilis-corte.shapes.json> --config <rede-config.json> --saida <arquivo.json> [--sobrescrever]
 * Só acrescenta `patternShapes`; o resto do arquivo sai igual. Percurso sem traçado vira aviso.
 * Código de saída: 0 gravou (mesmo com avisos); 2 uso errado, arquivo ilegível ou inválido, traçado fora de escala, ou arquivo existente (nada gravado).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { officialId } from "@notebus/domain/src/ids.ts";
import { buildPatternTrack } from "@notebus/domain/src/patternTrack.ts";
import { parseSeedFile, SeedFormatError } from "@notebus/domain/src/seedFormat.ts";
import { serialize } from "../build.ts";
import { parseNetworkConfig } from "./config.ts";
import type { CliIo } from "./gerarTracados.ts";
import type { Forma } from "./tracados.ts";
import type { NetworkConfig, SeedFile } from "./types.ts";

/** Diferença máxima entre o comprimento do traçado e a distância da última paragem; acima disso o traçado é de outro percurso. */
export const FOLGA = 0.05;

export interface Juncao {
  seed: SeedFile;
  resumo: string[];
  avisos: string[];
  erros: string[];
}

/** Pura: liga cada traçado ao percurso pelo `routeId` da configuração. */
export function juntarTracados(seed: SeedFile, formas: readonly Forma[], config: NetworkConfig): Juncao {
  const resumo: string[] = [];
  const avisos: string[] = [];
  const erros: string[] = [];
  const patternShapes: NonNullable<SeedFile["patternShapes"]> = [];
  for (const p of seed.patterns) {
    const rota = config.patterns.find((c) => c.code === p.code)?.routeId;
    const forma = rota === undefined ? undefined : formas.find((f) => f.rota === rota);
    if (!forma) {
      avisos.push(`percurso ${p.code}: sem traçado`);
      continue;
    }
    const ultima = Math.max(0, ...seed.patternStops.filter((s) => s.patternId === p.id).map((s) => s.distM ?? 0));
    const metros = buildPatternTrack(forma.pontos).at(-1)?.distM ?? 0;
    if (ultima > 0 && Math.abs(metros / ultima - 1) > FOLGA) {
      erros.push(`percurso ${p.code}: traçado com ${Math.round(metros)} m e última paragem em ${ultima} m`);
    }
    const key = `${p.key}/shape`;
    patternShapes.push({ id: officialId(key), key, patternId: p.id, points: forma.pontos });
    resumo.push(`percurso ${p.code}: ${forma.pontos.length} pontos, ${Math.round(metros)} m`);
  }
  return { seed: { ...seed, patternShapes }, resumo, avisos, erros };
}

const USAGE = "uso: --rede <arquivo.json> --tracados <arquivo.shapes.json> --config <arquivo.json> --saida <arquivo.json> [--sobrescrever]";
const VALUE_FLAGS = ["--rede", "--tracados", "--config", "--saida"];

export function runCli(args: string[], io: CliIo): number {
  const opt = new Map<string, string>();
  let overwrite = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--sobrescrever") overwrite = true;
    else if (VALUE_FLAGS.includes(a) && args[i + 1] !== undefined && !args[i + 1]!.startsWith("--")) opt.set(a, args[++i]!);
    else {
      io.err(`argumento inválido: ${a}\n${USAGE}`);
      return 2;
    }
  }
  for (const f of VALUE_FLAGS) {
    if (!opt.has(f)) {
      io.err(`falta ${f}\n${USAGE}`);
      return 2;
    }
  }
  const saida = opt.get("--saida")!;
  let text: string;
  let r: Juncao;
  try {
    const config = parseNetworkConfig(JSON.parse(io.readText(opt.get("--config")!)));
    if (!config.ok) throw new Error(`configuração inválida: ${config.problems.join("; ")}`);
    const seed = parseSeedFile(JSON.parse(io.readText(opt.get("--rede")!)));
    const shapes = JSON.parse(io.readText(opt.get("--tracados")!)) as { versao?: unknown; formas?: unknown };
    if (shapes?.versao !== 1 || !Array.isArray(shapes.formas)) throw new Error("--tracados não é um arquivo do gerarTracados (versao 1)");
    r = juntarTracados(seed, shapes.formas as Forma[], config.config);
    if (r.erros.length > 0) throw new Error(r.erros.join("; "));
    text = serialize(r.seed);
    parseSeedFile(JSON.parse(text));
  } catch (e) {
    io.err(`nada gravado: ${e instanceof SeedFormatError ? e.problems.join("; ") : (e as Error).message}`);
    return 2;
  }
  if (io.exists(saida) && !overwrite) {
    io.err(`já existe (use --sobrescrever): ${saida}`);
    return 2;
  }
  io.writeText(saida, text);
  for (const l of r.resumo) io.out(l);
  for (const a of r.avisos) io.out(`aviso: ${a}`);
  io.out(`escrito: ${saida}`);
  return 0;
}

// Entrada de verdade: não roda quando o arquivo é importado pelo teste.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = runCli(process.argv.slice(2), {
    readText: (p) => readFileSync(p, "utf8"),
    writeText: (p, t) => writeFileSync(p, t),
    exists: (p) => existsSync(p),
    out: (s) => process.stdout.write(`${s}\n`),
    err: (s) => process.stderr.write(`${s}\n`),
  });
}
