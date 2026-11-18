/**
 * Desambiguação do toque no mapa e busca da paragem gêmea do outro lado da rua (D-420).
 * TypeScript puro, sem React nem biblioteca de mapa.
 */
import { distanceM, type GeoPoint } from "@notebus/domain";

export { distanceM };

export interface MapTapFeature extends GeoPoint {
  id: string;
  name: string;
  mine: boolean;
}

export interface MapStopPoint extends GeoPoint {
  id: string;
  name: string;
}

export type MapTapResolution =
  | { kind: "open"; id: string }
  | { kind: "zoomIn"; lat: number; lon: number }
  | { kind: "none" };

const ZOOM_IN_MIN_SEPARATION_M = 20;
const TWIN_SAME_NAME_MAX_M = 60;
const TWIN_ANY_NAME_MAX_M = 20;

/** Normaliza o nome da paragem: sem acento, minúsculo, só letras e números. */
export function normName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function closestByTap<T extends GeoPoint>(items: readonly T[], tap: GeoPoint | null): T {
  if (!tap) return items[0]!;
  let best = items[0]!;
  let bestDist = distanceM(best, tap);
  for (let i = 1; i < items.length; i++) {
    const candidate = items[i]!;
    const dist = distanceM(candidate, tap);
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * Decide o que o toque num ponto (ou grupo próximo no hitbox) faz:
 * - vazio → none
 * - um → open
 * - vários com algum `mine` → open do `mine` mais perto do toque
 * - vários com nomes normalizados diferentes e todos a mais de 20 m entre si → zoomIn no centro deles
 * - senão → open do mais perto do toque
 */
export function resolveMapTap(
  features: readonly MapTapFeature[],
  tap: GeoPoint | null,
): MapTapResolution {
  if (features.length === 0) return { kind: "none" };
  if (features.length === 1) return { kind: "open", id: features[0]!.id };

  const mineFeatures = features.filter((f) => f.mine);
  if (mineFeatures.length > 0) {
    return { kind: "open", id: closestByTap(mineFeatures, tap).id };
  }

  const distinctNames = new Set(features.map((f) => normName(f.name)));
  if (distinctNames.size >= 2) {
    let allFar = true;
    for (let i = 0; i < features.length && allFar; i++) {
      for (let j = i + 1; j < features.length; j++) {
        if (distanceM(features[i]!, features[j]!) <= ZOOM_IN_MIN_SEPARATION_M) {
          allFar = false;
          break;
        }
      }
    }
    if (allFar) {
      const lat = features.reduce((sum, f) => sum + f.lat, 0) / features.length;
      const lon = features.reduce((sum, f) => sum + f.lon, 0) / features.length;
      return { kind: "zoomIn", lat, lon };
    }
  }

  return { kind: "open", id: closestByTap(features, tap).id };
}

/**
 * Devolve a paragem gêmea (outro lado da rua): outra paragem com mesmo nome normalizado
 * a menos de 60 m, ou qualquer outra paragem a menos de 20 m, escolhendo a mais perto;
 * `null` se nenhuma cumprir o critério.
 */
export function twinOf<T extends MapStopPoint>(
  stop: MapStopPoint,
  stops: readonly T[],
): T | null {
  const targetName = normName(stop.name);
  let best: T | null = null;
  let bestDist = Infinity;

  for (const candidate of stops) {
    if (candidate.id === stop.id) continue;
    const dist = distanceM(stop, candidate);
    const sameName = normName(candidate.name) === targetName;
    const qualifies = (sameName && dist < TWIN_SAME_NAME_MAX_M) || dist < TWIN_ANY_NAME_MAX_M;
    if (qualifies && dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }

  return best;
}
