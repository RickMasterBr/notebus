// Aceite do contrato v1-e4-13 (D-572, D-573, D-577): a reta, a câmera que volta e a barra porta a porta. Dados inventados (D-091).
// Escrito pela coordenação; o worker não o altera.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { colors } from "../theme/tokens";
import { DOOR_GAP, doorToDoorLayout } from "./doorToDoorLayout";
import type { JourneyNow, JourneyPlan } from "./journeyView";
import { type CameraSpot, IDLE_CAMERA, regionSeen, walkEnds, walkSettles, walkStarts } from "./walkCamera";
import { onWalkFrame, requestWalkFrame } from "./walkFrameRequest";
import { alightStopIdOf, walkDirectionsUrl, walkLayerSpec, walkPlaceOf, walkRoute } from "./walkRoute";

const plan = {
  destinationName: "Facul", destinationLat: 39.7341, destinationLon: -8.8207,
  board: { patternStopId: "ps2", stopId: "a", name: "A", position: 2 }, alight: { patternStopId: "ps5", stopId: "k", name: "K", position: 5 },
} as JourneyPlan;
const journey = (over: Partial<JourneyNow> = {}) => ({ id: "j", state: "walking_to_place", outcome: null, plan, alightPatternStopId: "ps5", ...over }) as JourneyNow;
const none = () => undefined;
const T = 1_800_000_000_000;
const stops = [{ id: "k", lat: 39.73, lon: -8.82 }, { id: "c", lat: 39.75, lon: -8.80 }];
const fix = (atMs: number) => ({ lat: 39.72, lon: -8.83, accuracyM: 10, atMs });
const place = walkPlaceOf(journey(), false, none)!;

describe("quando o mapa muda", () => {
  it("só na A pé, sem viagem aberta e com lugar no mapa; no resto, null", () => {
    expect(place).toEqual({ journeyId: "j", name: "Facul", to: { lat: 39.7341, lon: -8.8207 }, alightStopId: "k" });
    expect(walkPlaceOf(null, false, none)).toBeNull();
    expect(walkPlaceOf(journey(), true, none)).toBeNull();
    expect(walkPlaceOf(journey({ plan: null }), false, none)).toBeNull();
    for (const state of ["planned", "walking_to_stop", "at_stop", "riding", "alighting", "done"] as const) expect(walkPlaceOf(journey({ state }), false, none)).toBeNull();
    for (const gone of [{ destinationLat: null }, { destinationLon: null }]) expect(walkPlaceOf(journey({ plan: { ...plan, ...gone } }), false, none)).toBeNull();
  });

  it("o ponto da descida é o de verdade, e não o do plano; sem o achar, nenhum", () => {
    expect(alightStopIdOf(journey({ alightPatternStopId: "ps4" }), (id) => (id === "ps4" ? "c" : undefined))).toBe("c");
    expect(alightStopIdOf(journey({ alightPatternStopId: "ps4" }), none)).toBeNull();
    expect(alightStopIdOf(journey({ alightPatternStopId: null }), none)).toBe("k");
  });
});

describe("a reta", () => {
  const line = (r: ReturnType<typeof walkRoute>) => r.geojson.features.find((f) => f.geometry.type === "LineString")?.geometry;

  it("sai de você; sem posição, do ponto de descida; sem os dois, só o lugar", () => {
    const you = walkRoute({ place, fix: fix(T + 5_000), since: T, stops });
    expect(you.source).toBe("you");
    expect(line(you)).toEqual({ type: "LineString", coordinates: [[-8.83, 39.72], [-8.8207, 39.7341]] });
    expect(you.bounds).toEqual([-8.83, 39.72, -8.8207, 39.7341]);
    const stop = walkRoute({ place, fix: null, since: T, stops });
    expect(stop.source).toBe("stop");
    expect(line(stop)).toEqual({ type: "LineString", coordinates: [[-8.82, 39.73], [-8.8207, 39.7341]] });
    const alone = walkRoute({ place, fix: null, since: T, stops: [] });
    expect(alone.source).toBe("none");
    expect(line(alone)).toBeUndefined();
    expect(alone.geojson.features).toHaveLength(1);
  });

  it("posição de dentro do ônibus, de antes da descida, não vale", () => {
    expect(walkRoute({ place, fix: fix(T - 30_001), since: T, stops }).source).toBe("stop");
    expect(walkRoute({ place, fix: fix(T - 30_000), since: T, stops }).source).toBe("you");
  });

  it("o enquadramento contém os dois e nunca é um ponto só", () => {
    const deg = (min: number, max: number) => fc.double({ min, max, noNaN: true });
    fc.assert(fc.property(deg(-80, 80), deg(-170, 170), deg(-80, 80), deg(-170, 170), (a, b, c, d) => {
      const [w, s, e, n] = walkRoute({ place: { ...place, to: { lat: a, lon: b } }, fix: { lat: c, lon: d, accuracyM: null, atMs: T }, since: T, stops: [] }).bounds;
      expect(w).toBeLessThanOrEqual(Math.min(b, d));
      expect(e).toBeGreaterThanOrEqual(Math.max(b, d));
      expect(s).toBeLessThanOrEqual(Math.min(a, c));
      expect(n).toBeGreaterThanOrEqual(Math.max(a, c));
      expect(Math.min(e - w, n - s)).toBeGreaterThan(0.0019);
    }));
  });

  it("é pontilhada, e o lugar tem o nome", () => {
    const [dots, spot, name] = walkLayerSpec(colors.light);
    expect(dots).toMatchObject({ type: "line", layout: { "line-cap": "round" }, paint: { "line-dasharray": [0, 2] } });
    expect(spot.type).toBe("circle");
    expect(name.layout["text-field"]).toEqual(["get", "name"]);
  });

  it("Como chegar abre o caminho a pé até o lugar, sem mandar a posição da pessoa", () => {
    expect(walkDirectionsUrl("ios", place.to)).toBe("https://maps.apple.com/?daddr=39.734100,-8.820700&dirflg=w");
    expect(walkDirectionsUrl("android", place.to)).toBe("https://www.google.com/maps/dir/?api=1&destination=39.734100,-8.820700&travelmode=walking");
  });
});

describe("a câmera", () => {
  const spot = (w: number): CameraSpot => ({ bounds: [w, 39, w + 0.02, 39.02], bearing: 0, pitch: 0 });

  it("fora da vista, todo movimento é gravado, como sempre", () => {
    let camera = IDLE_CAMERA;
    for (const [s, user] of [[spot(1), true], [spot(2), false], [null, false]] as const) {
      const seen = regionSeen(camera, s, user);
      expect(seen.save).toBe(true);
      camera = seen.camera;
    }
    expect(camera).toEqual({ phase: "idle", before: spot(2) });
  });

  it("na vista nada é gravado, nem com o dedo, e a câmera de antes fica guardada", () => {
    let camera = walkStarts(regionSeen(IDLE_CAMERA, spot(1), true).camera);
    for (const user of [true, false]) {
      const seen = regionSeen(camera, spot(5), user);
      expect(seen.save).toBe(false);
      camera = seen.camera;
    }
    expect(camera).toEqual({ phase: "walking", before: spot(1) });
  });

  it("voltando: aviso atrasado da vista não é gravado; o dedo da pessoa retoma; o tempo também", () => {
    const back = walkEnds(walkStarts(regionSeen(IDLE_CAMERA, spot(1), true).camera));
    expect(back.before).toEqual(spot(1));
    expect(regionSeen(back, spot(5), false)).toEqual({ camera: back, save: false });
    expect(regionSeen(back, spot(6), true)).toEqual({ camera: { phase: "idle", before: spot(6) }, save: true });
    expect(walkSettles(back)).toEqual({ phase: "idle", before: spot(1) });
    expect(walkSettles(walkStarts(back))).toEqual({ phase: "walking", before: spot(1) });
  });

  it("o pedido de enquadrar chega a quem ouve, e só enquanto ouve", () => {
    let n = 0;
    const off = onWalkFrame(() => n++);
    requestWalkFrame();
    off();
    requestWalkFrame();
    expect(n).toBe(1);
  });
});

describe("a barra porta a porta", () => {
  it("soma a largura, na ordem, com espaço entre as partes, e nenhum trecho some", () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 200 }), { minLength: 1, maxLength: 3 }), fc.integer({ min: 120, max: 420 }), (minutes, width) => {
      const parts = doorToDoorLayout(minutes, width);
      const shown = parts.filter((_, i) => minutes[i]! > 0);
      parts.forEach((p, i) => minutes[i] === 0 && expect(p.width).toBe(0));
      if (shown.length === 0) return;
      expect(shown[0]!.left).toBe(0);
      shown.forEach((p, i) => {
        expect(p.width).toBeGreaterThanOrEqual(8);
        expect(p.left + p.width).toBe(i === shown.length - 1 ? width : shown[i + 1]!.left - DOOR_GAP);
      });
    }));
  });
  it("o trecho maior ocupa mais", () => {
    const [walk, wait, bus] = doorToDoorLayout([9, 3, 35], 300);
    expect(bus!.width).toBeGreaterThan(walk!.width);
    expect(walk!.width).toBeGreaterThan(wait!.width);
  });
});
