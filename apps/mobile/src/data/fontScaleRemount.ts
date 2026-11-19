/**
 * Regra pura de remontagem quando o fontScale do sistema muda (E-09 Bloco 4, FN-3; achado 10 da S-323:
 * também ao diminuir). Sem React, sem relógio.
 */

export const FONT_SCALE_EPSILON = 0.001;
const FLOAT_TOLERANCE = 1e-7;

/**
 * Calcula a próxima chave de remontagem com base na mudança de fontScale.
 * - Qualquer mudança de 0.001 ou mais, para cima ou para baixo, incrementa a chave.
 * - Diferença menor que 0.001 (ou igual) mantém currentKey.
 */
export function nextFontScaleKey(
  prevScale: number,
  nextScale: number,
  currentKey: number,
): number {
  if (Math.abs(nextScale - prevScale) >= FONT_SCALE_EPSILON - FLOAT_TOLERANCE) {
    return currentKey + 1;
  }
  return currentKey;
}
