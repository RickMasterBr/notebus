/**
 * Traçado de um percurso com a distância acumulada (D-493): a geometria oficial da linha vira uma lista de vértices com os
 * metros desde o início. Puro, sem banco nem relógio. Quem projeta um ponto de GPS na linha (ideia 317) parte daqui.
 */
import { distanceM } from "./geo.ts";

/** Um vértice do traçado: coordenada (WGS84) e metros desde o início do percurso. */
export interface TrackPoint {
  lat: number;
  lon: number;
  distM: number;
}

/** Vértices na ordem do percurso; `distM` começa em 0 e nunca diminui. */
export type PatternTrack = readonly TrackPoint[];

/**
 * Soma as distâncias entre vértices. O traçado é simplificado (corta curvas) e sai um pouco mais curto que o percurso real;
 * com `lengthM` (a distância da última paragem, `pattern_stop_dist`), a soma é esticada por igual para terminar nele, e o
 * traçado e as paragens ficam na mesma escala. Sem `lengthM`, ou com 0, fica a soma crua.
 */
export function buildPatternTrack(points: readonly (readonly [lat: number, lon: number])[], lengthM?: number): PatternTrack {
  let sum = 0;
  const raw = points.map(([lat, lon], i) => {
    const before = points[i - 1];
    if (before) sum += distanceM({ lat: before[0], lon: before[1] }, { lat, lon });
    return { lat, lon, distM: sum };
  });
  if (!lengthM || sum === 0) return raw;
  return raw.map((p, i) => ({ ...p, distM: i === raw.length - 1 ? lengthM : (p.distM / sum) * lengthM }));
}
