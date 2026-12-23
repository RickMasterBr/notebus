/**
 * Projeção de pontos de GPS no traçado de um percurso (ideia 317). Puro: porta do `trackProjection.ts` do Fable (13/11/2026)
 * sobre o `PatternTrack` do banco (D-493). A viagem vira um número que só cresce: metros desde o início do percurso.
 */
import { DETECTION_CONFIG, type ProjectionConfig } from "./detectionConfig.ts";
import type { GeoPoint } from "./geo.ts";
import type { StopRef } from "./journey.ts";
import type { PatternTrack } from "./patternTrack.ts";

export interface XY { x: number; y: number }
/** Uma paragem do percurso e a distância dela ao início (`pattern_stop_dist`), na mesma escala do traçado. */
export interface RouteStop extends StopRef { distM: number }
export interface Route {
  /** Vértices do traçado num plano local, em metros. */
  xy: readonly XY[];
  /** Distância acumulada até cada vértice, em metros. */
  cum: readonly number[];
  stops: readonly RouteStop[];
  /** Leva uma coordenada ao mesmo plano. */
  toXY: (p: GeoPoint) => XY;
}
export interface Projection { progress: number; lateralM: number }

const M_PER_DEGREE = (6_371_008.8 * Math.PI) / 180;

/** Põe o traçado num plano em metros à volta do primeiro vértice (erro desprezível no tamanho de uma cidade). */
export function buildRoute(track: PatternTrack, stops: readonly RouteStop[]): Route {
  const o = track[0] ?? { lat: 0, lon: 0 };
  const k = Math.cos((o.lat * Math.PI) / 180);
  const toXY = (p: GeoPoint): XY => ({ x: (p.lon - o.lon) * M_PER_DEGREE * k, y: (p.lat - o.lat) * M_PER_DEGREE });
  return { xy: track.map(toXY), cum: track.map((p) => p.distM), stops, toXY };
}

/** O ponto do plano a `distM` do início do percurso. */
export function pointAt(route: Route, distM: number): XY {
  const { xy, cum } = route;
  let i = 0;
  while (i < cum.length - 2 && cum[i + 1]! < distM) i++;
  const a = xy[i]!, b = xy[i + 1] ?? a, len = (cum[i + 1] ?? cum[i]!) - cum[i]!;
  const f = len <= 0 ? 0 : Math.max(0, Math.min(1, (distM - cum[i]!) / len));
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

/** Janela à frente: limitada pela velocidade máxima E pelo deslocamento no plano (parado não abre a janela). */
export function forwardWindowM(dtS: number, movedM: number, cfg: ProjectionConfig = DETECTION_CONFIG.projection): number {
  return Math.min(cfg.maxSpeedMs * dtS + cfg.speedSlackM, Math.max(cfg.minWindowM, cfg.movedFactor * movedM + cfg.movedSlackM));
}

/**
 * Projeta `p` só no trecho [prev − backM, prev + fwdM]. Se a linha passa mais de uma vez pela mesma rua dentro da janela,
 * vale a passagem de MENOR progresso que esteja quase tão perto quanto a melhor (até `tolM` a mais).
 */
export function project(route: Route, p: XY, prevProgress: number, fwdM: number, cfg: ProjectionConfig = DETECTION_CONFIG.projection): Projection {
  const { xy, cum } = route;
  const lo = prevProgress - cfg.backM, hi = prevProgress + fwdM;
  const cands: { e: number; d: number }[] = [];
  for (let i = 0; i < xy.length - 1; i++) {
    if (cum[i + 1]! < lo || cum[i]! > hi) continue;
    const a = xy[i]!, b = xy[i + 1]!, dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
    const f = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    cands.push({ e: Math.hypot(p.x - (a.x + dx * f), p.y - (a.y + dy * f)), d: cum[i]! + (cum[i + 1]! - cum[i]!) * f });
  }
  if (cands.length === 0) return { progress: prevProgress, lateralM: Number.POSITIVE_INFINITY };
  cands.sort((m, n) => m.d - n.d);
  const bests: { e: number; d: number }[] = [];
  let cur = cands[0]!, last = cands[0]!.d;
  for (const c of cands.slice(1)) {
    if (c.d - last > cfg.passGapM) { bests.push(cur); cur = c; } else if (c.e < cur.e) cur = c;
    last = c.d;
  }
  bests.push(cur);
  const eMin = Math.min(...bests.map((c) => c.e));
  const pick = bests.find((c) => c.e <= eMin + cfg.tolM)!;
  return { progress: pick.d, lateralM: pick.e };
}

/** Onde a viagem está: progresso (m), instante e lugar do último ponto. */
export interface TrackCursor { progress: number; atMs: number; xy: XY }
/** Uma paragem cruzada, com a hora interpolada e a incerteza (metade do intervalo entre os dois pontos). */
export interface Crossing { stop: RouteStop; atMs: number; halfWindowMs: number }

/** Avança o cursor com um ponto novo: progresso monótono e as paragens cruzadas, com a hora interpolada. */
export function advance(route: Route, cursor: TrackCursor, fix: { atMs: number; xy: XY }, cfg: ProjectionConfig = DETECTION_CONFIG.projection): { cursor: TrackCursor; lateralM: number; crossings: Crossing[] } {
  const dtS = (fix.atMs - cursor.atMs) / 1000;
  if (dtS <= 0) return { cursor, lateralM: 0, crossings: [] };
  const moved = Math.hypot(fix.xy.x - cursor.xy.x, fix.xy.y - cursor.xy.y);
  const pr = project(route, fix.xy, cursor.progress, forwardWindowM(dtS, moved, cfg), cfg);
  const next = Math.max(cursor.progress, pr.progress);
  const crossings: Crossing[] = [];
  if (next > cursor.progress) {
    for (const stop of route.stops) {
      if (cursor.progress < stop.distM && stop.distM <= next) {
        const f = (stop.distM - cursor.progress) / (next - cursor.progress);
        crossings.push({ stop, atMs: Math.round(cursor.atMs + (fix.atMs - cursor.atMs) * f), halfWindowMs: Math.round((fix.atMs - cursor.atMs) / 2) });
      }
    }
  }
  return { cursor: { progress: next, atMs: fix.atMs, xy: fix.xy }, lateralM: pr.lateralM, crossings };
}
