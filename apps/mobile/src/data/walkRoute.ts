/**
 * A vista "a pé" do mapa do Início (D-572, D-577): de onde até onde vai a reta pontilhada, o que ela desenha, o que a câmera
 * enquadra e o endereço do "Como chegar". É direção, não rota: o caminho pelas ruas é da E5 (ideia 524).
 * Puro: sem relógio, sem banco e sem importar a biblioteca de mapa. Nada daqui é gravado nem registrado.
 */
import type { GeoPoint, PositionFix } from "@notebus/domain";
import type { ColorTokens } from "../theme";
import type { JourneyNow } from "./journeyView";

export interface WalkPlace {
  journeyId: string;
  name: string;
  to: GeoPoint;
  /** O ponto onde desceu; `null` = não se sabe qual é. */
  alightStopId: string | null;
}

export type WalkSource = "you" | "stop" | "none";

export interface WalkRoute {
  journeyId: string;
  /** De onde sai a reta: de você; sem posição, do ponto de descida; sem os dois, não há reta. */
  source: WalkSource;
  geojson: GeoJSON.FeatureCollection;
  /** Oeste, sul, leste, norte. */
  bounds: [number, number, number, number];
}

/** Uma posição pouco mais velha que o começo da vista ainda vale; antes disso ela é de dentro do ônibus. */
export const WALK_FIX_TOLERANCE_MS = 30_000;

/** O menor trecho que a câmera enquadra, em graus (perto de 200 m): sem ele, chegar ao lugar levaria o zoom ao máximo. */
const MIN_SPAN = 0.002; // provisório

function span(a: number, b: number): [number, number] {
  const extra = Math.max(0, MIN_SPAN - Math.abs(a - b)) / 2;
  return [Math.min(a, b) - extra, Math.max(a, b) + extra];
}

/** O ponto onde a pessoa desceu, pela Jornada; `null` se a rede mudou e ele não se acha. */
export function alightStopIdOf(journey: JourneyNow, stopIdOf: (patternStopId: string) => string | undefined): string | null {
  const { plan, alightPatternStopId } = journey;
  if (plan && (alightPatternStopId === null || alightPatternStopId === plan.alight.patternStopId)) return plan.alight.stopId;
  return alightPatternStopId === null ? null : (stopIdOf(alightPatternStopId) ?? null);
}

/** `null` fora da "A pé", com viagem aberta ou com lugar sem posição no mapa: o mapa fica como sempre. */
export function walkPlaceOf(journey: JourneyNow | null, openRide: boolean, stopIdOf: (patternStopId: string) => string | undefined): WalkPlace | null {
  if (openRide || journey?.state !== "walking_to_place" || !journey.plan) return null;
  const { destinationLat: lat, destinationLon: lon, destinationName: name } = journey.plan;
  if (lat === null || lon === null) return null;
  return { journeyId: journey.id, name, to: { lat, lon }, alightStopId: alightStopIdOf(journey, stopIdOf) };
}

export function walkRoute(input: {
  place: WalkPlace;
  /** A última posição conhecida; `null` sem permissão ou sem leitura. */
  fix: PositionFix | null;
  /** Quando a vista começou, no relógio real. */
  since: number;
  stops: readonly (GeoPoint & { id: string })[];
}): WalkRoute {
  const { place, fix } = input;
  const you = fix !== null && fix.atMs >= input.since - WALK_FIX_TOLERANCE_MS ? fix : null;
  const stop = you ? null : (input.stops.find((s) => s.id === place.alightStopId) ?? null);
  const from = you ?? stop;
  const to: [number, number] = [place.to.lon, place.to.lat];
  const features: GeoJSON.Feature[] = [{ type: "Feature", properties: { name: place.name }, geometry: { type: "Point", coordinates: to } }];
  if (from) features.unshift({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[from.lon, from.lat], to] } });
  const [west, east] = span((from ?? place.to).lon, place.to.lon);
  const [south, north] = span((from ?? place.to).lat, place.to.lat);
  return {
    journeyId: place.journeyId,
    source: you ? "you" : stop ? "stop" : "none",
    geojson: { type: "FeatureCollection", features },
    bounds: [west, south, east, north],
  };
}

/** As camadas da vista, na ordem de desenho: a reta pontilhada, o lugar e o nome dele. */
export function walkLayerSpec(colors: ColorTokens) {
  return [
    {
      id: "walk-dots",
      type: "line",
      filter: ["==", ["geometry-type"], "LineString"],
      layout: { "line-cap": "round" },
      // Traço de comprimento zero com ponta redonda = bolinhas.
      paint: { "line-color": colors.accent, "line-width": 5, "line-dasharray": [0, 2] },
    },
    {
      id: "walk-place",
      type: "circle",
      filter: ["==", ["geometry-type"], "Point"],
      paint: { "circle-radius": 9, "circle-color": colors.accent, "circle-stroke-width": 3, "circle-stroke-color": colors.surface },
    },
    {
      id: "walk-place-name",
      type: "symbol",
      filter: ["==", ["geometry-type"], "Point"],
      layout: { "text-field": ["get", "name"], "text-size": 14, "text-offset": [0, 1.1], "text-anchor": "top", "text-font": ["Noto Sans Regular"] },
      paint: { "text-color": colors.text, "text-halo-color": colors.surface, "text-halo-width": 2 },
    },
  ] as const;
}

/** "Como chegar": o Mapas no caminho a pé, saindo de onde a pessoa está. No Android, o Google Maps. */
export function walkDirectionsUrl(os: string, to: GeoPoint): string {
  const place = `${to.lat.toFixed(6)},${to.lon.toFixed(6)}`;
  return os === "ios"
    ? `https://maps.apple.com/?daddr=${place}&dirflg=w`
    : `https://www.google.com/maps/dir/?api=1&destination=${place}&travelmode=walking`;
}
