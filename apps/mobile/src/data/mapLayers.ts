/**
 * Especificação pura das camadas de paragens do mapa (ideia 253, D-419, D-422).
 * Sem React e sem importação da biblioteca de mapa.
 */
import type { ColorTokens, ThemeName } from "../theme";

export type MapFilterExpression = readonly unknown[];

export interface CircleLayerSpec {
  id: string;
  type: "circle";
  filter: MapFilterExpression;
  minzoom?: number;
  paint: {
    "circle-radius": number | readonly unknown[];
    "circle-color": string;
    "circle-stroke-width": number;
    "circle-stroke-color": string;
  };
  layout?: undefined;
}

export interface SymbolLayerSpec {
  id: string;
  type: "symbol";
  filter: MapFilterExpression;
  minzoom?: number;
  layout: {
    "text-field": readonly unknown[];
    "text-size": number;
    "text-offset": readonly [number, number];
    "text-anchor": "left";
    "text-font": string[];
  };
  paint: {
    "text-color": string;
    "text-halo-color": string;
    "text-halo-width": number;
  };
}

export type MapLayerSpec = CircleLayerSpec | SymbolLayerSpec;

/**
 * Devolve as camadas na ordem de desenho (rede -> foco -> suas -> rótulos das suas),
 * sem agrupamento (cluster).
 */
export function mapLayerSpec(
  colors: ColorTokens,
  theme: ThemeName,
  focusLineColor: string | null,
): MapLayerSpec[] {
  const networkLayer: CircleLayerSpec = {
    id: "network-points",
    type: "circle",
    filter: ["all", ["!", ["get", "mine"]], ["!", ["get", "focus"]]],
    minzoom: 14,
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 3, 17, 5],
      "circle-color": colors.textSecondary,
      "circle-stroke-width": 1,
      "circle-stroke-color": colors.surface,
    },
  };

  const focusLayer: CircleLayerSpec | null =
    focusLineColor !== null
      ? {
          id: "focus-points",
          type: "circle",
          filter: ["all", ["get", "focus"], ["!", ["get", "mine"]]],
          paint: {
            "circle-radius": 5,
            "circle-color": focusLineColor,
            "circle-stroke-width": 1.5,
            "circle-stroke-color": colors.surface,
          },
        }
      : null;

  const mineLayer: CircleLayerSpec = {
    id: "mine-points",
    type: "circle",
    filter: ["get", "mine"],
    paint: {
      "circle-radius": 7,
      "circle-color": colors.accent,
      "circle-stroke-width": 2,
      "circle-stroke-color": theme === "dark" ? colors.surface : "#FFFFFF",
    },
  };

  const mineLabelsLayer: SymbolLayerSpec = {
    id: "mine-labels",
    type: "symbol",
    filter: ["get", "mine"],
    minzoom: 15,
    layout: {
      "text-field": ["get", "name"],
      "text-size": 12,
      "text-offset": [0.9, 0],
      "text-anchor": "left",
      "text-font": ["Noto Sans Regular"],
    },
    paint: {
      "text-color": colors.text,
      "text-halo-color": colors.surface,
      "text-halo-width": 1.5,
    },
  };

  return focusLayer
    ? [networkLayer, focusLayer, mineLayer, mineLabelsLayer]
    : [networkLayer, mineLayer, mineLabelsLayer];
}
