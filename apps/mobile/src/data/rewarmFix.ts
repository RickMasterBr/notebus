/**
 * Regra pura de quando reler a posição do aparelho (v1-e2-30, achado 14).
 * Evita que "Perto de você" suma após 2 minutos com o app aberto, respeitando a trava entre leituras e a permissão.
 */
import type { PositionFix } from "@notebus/domain";
import type { PermissionState } from "./devicePosition";

export const REWARM_FIX_AGE_MS = 90_000;
export const REWARM_MIN_INTERVAL_MS = 60_000;

/** Indica se vale pedir uma nova leitura de posição agora sem furar a trava de intervalo mínimo. */
export function shouldRewarmFix(
  fix: PositionFix | null,
  nowMs: number,
  lastWarmAtMs: number | null,
  permission: PermissionState,
): boolean {
  if (permission !== "granted") return false;
  if (lastWarmAtMs !== null && nowMs - lastWarmAtMs < REWARM_MIN_INTERVAL_MS) return false;
  if (fix === null) return true;
  return nowMs - fix.atMs > REWARM_FIX_AGE_MS;
}
