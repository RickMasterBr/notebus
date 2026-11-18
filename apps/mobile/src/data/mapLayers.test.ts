import { describe, expect, it } from "vitest";
import { colors } from "../theme/tokens";
import { mapLayerSpec } from "./mapLayers";

describe("mapLayerSpec", () => {
  it.each(["light", "dark"] as const)(
    "tema %s: devolve rede, suas e rótulo das suas sem cluster",
    (theme) => {
      const tokens = colors[theme];
      const layers = mapLayerSpec(tokens, theme, null);

      expect(layers.map((l) => l.id)).toEqual(["network-points", "mine-points", "mine-labels"]);
      for (const layer of layers) {
        expect(JSON.stringify(layer)).not.toContain("point_count");
        expect(JSON.stringify(layer)).not.toContain("cluster");
      }

      const net = layers.find((l) => l.id === "network-points")!;
      expect(net.type).toBe("circle");
      expect(net.minzoom).toBe(14);
      expect(net.filter).toEqual(["all", ["!", ["get", "mine"]], ["!", ["get", "focus"]]]);
      expect(net.paint).toEqual({
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 3, 17, 5],
        "circle-color": tokens.textSecondary,
        "circle-stroke-width": 1,
        "circle-stroke-color": tokens.surface,
      });

      const mine = layers.find((l) => l.id === "mine-points")!;
      expect(mine.type).toBe("circle");
      expect(mine.minzoom).toBeUndefined();
      expect(mine.filter).toEqual(["get", "mine"]);
      expect(mine.paint).toEqual({
        "circle-radius": 7,
        "circle-color": tokens.accent,
        "circle-stroke-width": 2,
        "circle-stroke-color": theme === "dark" ? tokens.surface : "#FFFFFF",
      });

      const labels = layers.find((l) => l.id === "mine-labels")!;
      expect(labels.type).toBe("symbol");
      expect(labels.minzoom).toBe(15);
      expect(labels.filter).toEqual(["get", "mine"]);
      expect(labels.layout).toEqual({
        "text-field": ["get", "name"],
        "text-size": 12,
        "text-offset": [0.9, 0],
        "text-anchor": "left",
        "text-font": ["Noto Sans Regular"],
      });
      expect(labels.paint).toEqual({
        "text-color": tokens.text,
        "text-halo-color": tokens.surface,
        "text-halo-width": 1.5,
      });
    },
  );

  it.each(["light", "dark"] as const)(
    "tema %s: com cor de linha em foco inclui focus-points com a cor da linha",
    (theme) => {
      const tokens = colors[theme];
      const lineColor = "#D32F2F";
      const layers = mapLayerSpec(tokens, theme, lineColor);

      expect(layers.map((l) => l.id)).toEqual([
        "network-points",
        "focus-points",
        "mine-points",
        "mine-labels",
      ]);

      const focus = layers.find((l) => l.id === "focus-points")!;
      expect(focus.type).toBe("circle");
      expect(focus.minzoom).toBeUndefined();
      expect(focus.filter).toEqual(["all", ["get", "focus"], ["!", ["get", "mine"]]]);
      expect(focus.paint).toEqual({
        "circle-radius": 5,
        "circle-color": lineColor,
        "circle-stroke-width": 1.5,
        "circle-stroke-color": tokens.surface,
      });
    },
  );
});
