/**
 * Constrói o GeoJSON de pontos com localização para a camada do mapa (E-07 Bloco 5, Item 1, D-051).
 * Puro: sem React e sem biblioteca nativa.
 */
import { validateLocation, type GeoPoint } from "@notebus/domain";

export interface MapPointProperties {
  id: string;
  name: string;
  filled: boolean;
  mine: boolean;
  focus: boolean;
}

export interface BuildMapPointsInput {
  locations: readonly { id: string; lat: number; lon: number }[];
  names: ReadonlyMap<string, string>;
  stopsWithRecords: ReadonlySet<string>;
  optionStopIds?: ReadonlySet<string>;
  focusStopIds?: ReadonlySet<string> | null;
}

export function buildMapPoints(
  input: BuildMapPointsInput,
): GeoJSON.FeatureCollection<GeoJSON.Point, MapPointProperties> {
  const features: GeoJSON.Feature<GeoJSON.Point, MapPointProperties>[] = [];
  const hasFocus = input.focusStopIds !== undefined && input.focusStopIds !== null;

  for (const loc of input.locations) {
    const point: GeoPoint = { lat: loc.lat, lon: loc.lon };
    if (!validateLocation(point, null, "suggested").ok) {
      continue;
    }

    const name = input.names.get(loc.id) ?? "";
    const filled = input.stopsWithRecords.has(loc.id);
    const mine = filled || Boolean(input.optionStopIds?.has(loc.id));
    const focus = hasFocus ? input.focusStopIds!.has(loc.id) : false;

    // Com uma linha em foco, paragens neutras fora da linha saem do mapa, mantendo as suas.
    if (hasFocus && !mine && !focus) {
      continue;
    }

    features.push({
      type: "Feature",
      id: loc.id,
      geometry: {
        type: "Point",
        coordinates: [loc.lon, loc.lat],
      },
      properties: {
        id: loc.id,
        name,
        filled,
        mine,
        focus,
      },
    });
  }

  return {
    type: "FeatureCollection",
    features,
  };
}

/**
 * Helper puro: devolve os stopIds usados como embarque ou descida nas opções vivas (deletedAt nulo).
 */
export function optionStopIdsOf(
  options: readonly {
    boardPatternStopId?: string | null;
    alightPatternStopId?: string | null;
    deletedAt?: number | null;
  }[],
  patternStopById: ReadonlyMap<string, { stopId: string }>,
): Set<string> {
  const result = new Set<string>();
  for (const opt of options) {
    if (opt.deletedAt !== null && opt.deletedAt !== undefined) continue;
    if (opt.boardPatternStopId) {
      const boardStop = patternStopById.get(opt.boardPatternStopId);
      if (boardStop) result.add(boardStop.stopId);
    }
    if (opt.alightPatternStopId) {
      const alightStop = patternStopById.get(opt.alightPatternStopId);
      if (alightStop) result.add(alightStop.stopId);
    }
  }
  return result;
}

/**
 * Helper puro: calcula o conjunto de stopIds com ao menos um registro seu, vivo (deletedAt nulo).
 */
export function collectStopsWithRecords(
  observations: readonly { stopId?: string | null; deletedAt?: number | null }[],
): Set<string> {
  const result = new Set<string>();
  for (const obs of observations) {
    if (obs.stopId && (obs.deletedAt === null || obs.deletedAt === undefined)) {
      result.add(obs.stopId);
    }
  }
  return result;
}
