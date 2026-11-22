/**
 * Persistência local e exportação do Roteiro no aparelho (v1-e2-34).
 * Fino de propósito: a lógica pura está em `roteiro.ts` e o compartilhamento em `nativeExportIO`.
 */
import { lisbonWallClock } from "@notebus/domain";
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { nativeExportIO } from "../data/backupNative";
import { realNow } from "../data/clock";
import {
  type Resultados,
  type Roteiro,
  exportar,
  lerResultados,
  serializarResultados,
} from "./roteiro";

function resultadosFileName(build: string): string {
  return `roteiro-${build}.json`;
}

function exportFileName(build: string): string {
  return `roteiro-${build}-resultado.json`;
}

/** Hora atual de Lisboa em HH:MM:SS a partir de realNow(). */
export function horaAgora(): string {
  const ms = realNow();
  const wall = lisbonWallClock(ms);
  const hh = String(Math.floor(wall.minute / 60)).padStart(2, "0");
  const mm = String(wall.minute % 60).padStart(2, "0");
  const ss = String(Math.floor(ms / 1000) % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

/** Carrega os resultados salvos da build em Paths.document; devolve `{}` se ausente ou inválido. */
export async function carregar(build: string): Promise<Resultados> {
  try {
    const file = new File(Paths.document, resultadosFileName(build));
    if (!file.exists) return {};
    const texto = await file.text();
    return lerResultados(texto, build);
  } catch {
    return {};
  }
}

/** Grava os resultados da build em Paths.document com `serializarResultados`. */
export function guardar(build: string, resultados: Resultados): void {
  try {
    const file = new File(Paths.document, resultadosFileName(build));
    const texto = serializarResultados(build, resultados);
    if (file.exists) file.delete();
    file.create();
    file.write(texto);
  } catch {
    // Mantém os resultados em memória sem lançar no manipulador da UI.
  }
}

/** Monta o JSON com `exportar(...)`, grava no cache e abre a folha de compartilhar pelo `nativeExportIO`. */
export async function exportarParaArquivo(
  roteiro: Roteiro,
  resultados: Resultados,
): Promise<{ ok: true } | { ok: false }> {
  try {
    const ms = realNow();
    const payload = exportar(roteiro, resultados, {
      aparelho: `${Platform.OS} ${String(Platform.Version)}`,
      feitoEm: new Date(ms).toISOString(),
    });
    const json = JSON.stringify(payload, null, 2);
    const uri = await nativeExportIO.write(exportFileName(roteiro.build), json);
    await nativeExportIO.share(uri);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
