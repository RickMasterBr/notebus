import { describe, expect, it } from "vitest";
import { distanceM, normName, resolveMapTap, twinOf } from "./mapTap";

const EARTH_RADIUS_M = 6_371_008.8;
const ORIGIN = { lat: 0, lon: 10 };

/** Ponto inventado exatamente `meters` a norte de `base` pela fórmula de haversine. */
function northOf(base: { lat: number; lon: number }, meters: number): { lat: number; lon: number } {
  let lat = base.lat + (meters * 180) / (Math.PI * EARTH_RADIUS_M);
  for (let i = 0; i < 6; i++) {
    const err = distanceM(base, { lat, lon: base.lon }) - meters;
    if (err === 0) break;
    lat -= (err * 180) / (Math.PI * EARTH_RADIUS_M);
  }
  return { lat, lon: base.lon };
}

describe("normName", () => {
  it("remove acentos, passa a minúsculas e mantém só letras e números", () => {
    expect(normName("Av. Dom João — Sentido Sul (2)")).toBe("avdomjoaosentidosul2");
    expect(normName("Praça Áurea")).toBe("pracaaurea");
  });
});

describe("resolveMapTap", () => {
  it("devolve none para lista vazia", () => {
    expect(resolveMapTap([], ORIGIN)).toEqual({ kind: "none" });
  });

  it("abre o único ponto mesmo sem coordenada do toque", () => {
    expect(
      resolveMapTap(
        [{ id: "s1", name: "Paragem Alfa", ...ORIGIN, mine: false }],
        null,
      ),
    ).toEqual({ kind: "open", id: "s1" });
  });

  it("abre a paragem sua quando há uma entre várias, mesmo mais longe do toque", () => {
    const pNear = northOf(ORIGIN, 5);
    const pMine = northOf(ORIGIN, 40);
    expect(
      resolveMapTap(
        [
          { id: "s-net", name: "Paragem Beta", ...pNear, mine: false },
          { id: "s-mine", name: "Paragem Gama", ...pMine, mine: true },
        ],
        ORIGIN,
      ),
    ).toEqual({ kind: "open", id: "s-mine" });
  });

  it("entre várias suas abre a mais perto do toque", () => {
    const p1 = northOf(ORIGIN, 10);
    const p2 = northOf(ORIGIN, 30);
    expect(
      resolveMapTap(
        [
          { id: "s2", name: "Paragem Dois", ...p2, mine: true },
          { id: "s1", name: "Paragem Um", ...p1, mine: true },
        ],
        ORIGIN,
      ),
    ).toEqual({ kind: "open", id: "s1" });
  });

  it("com vários pontos neutros próximos abre o mais perto do toque (mesmo nome a > 20 m)", () => {
    const p1 = northOf(ORIGIN, 0);
    const p2 = northOf(ORIGIN, 35);
    const tap = northOf(ORIGIN, 30);
    expect(
      resolveMapTap(
        [
          { id: "s1", name: "Avenida Norte", ...p1, mine: false },
          { id: "s2", name: "Avenida Norte", ...p2, mine: false },
        ],
        tap,
      ),
    ).toEqual({ kind: "open", id: "s2" });
  });

  it("fronteira 19, 20 e 21 m com nomes diferentes: <= 20 m abre o mais perto; > 20 m aproxima (zoomIn)", () => {
    const tap = northOf(ORIGIN, 2);

    // 19 m -> abre o mais perto
    const p19 = northOf(ORIGIN, 19);
    expect(distanceM(ORIGIN, p19)).toBeLessThan(20);
    expect(
      resolveMapTap(
        [
          { id: "s1", name: "Rua Alfa", ...ORIGIN, mine: false },
          { id: "s2", name: "Rua Beta", ...p19, mine: false },
        ],
        tap,
      ),
    ).toEqual({ kind: "open", id: "s1" });

    // 20 m -> abre o mais perto (não > 20 m)
    const p20 = northOf(ORIGIN, 20);
    expect(distanceM(ORIGIN, p20)).toBe(20);
    expect(
      resolveMapTap(
        [
          { id: "s1", name: "Rua Alfa", ...ORIGIN, mine: false },
          { id: "s2", name: "Rua Beta", ...p20, mine: false },
        ],
        tap,
      ),
    ).toEqual({ kind: "open", id: "s1" });

    // 21 m -> zoomIn no centro deles
    const p21 = northOf(ORIGIN, 21);
    expect(distanceM(ORIGIN, p21)).toBeGreaterThan(20);
    expect(
      resolveMapTap(
        [
          { id: "s1", name: "Rua Alfa", ...ORIGIN, mine: false },
          { id: "s2", name: "Rua Beta", ...p21, mine: false },
        ],
        tap,
      ),
    ).toEqual({
      kind: "zoomIn",
      lat: (ORIGIN.lat + p21.lat) / 2,
      lon: (ORIGIN.lon + p21.lon) / 2,
    });
  });

  it("com três pontos de nomes diferentes onde um par está a <= 20 m, abre o mais perto em vez de zoomIn", () => {
    const p19 = northOf(ORIGIN, 19);
    const p45 = northOf(ORIGIN, 45);
    const tap = northOf(ORIGIN, 44);
    expect(
      resolveMapTap(
        [
          { id: "s1", name: "Rua Alfa", ...ORIGIN, mine: false },
          { id: "s2", name: "Rua Beta", ...p19, mine: false },
          { id: "s3", name: "Rua Gama", ...p45, mine: false },
        ],
        tap,
      ),
    ).toEqual({ kind: "open", id: "s3" });
  });
});

describe("twinOf", () => {
  it("fronteira de mesmo nome normalizado: 59 m devolve gêmea; 60 m e 61 m devolvem null", () => {
    const base = { id: "s0", name: "Praça Central", ...ORIGIN };

    const at59 = { id: "s59", name: "Praca Central!", ...northOf(ORIGIN, 59) };
    expect(distanceM(base, at59)).toBeLessThan(60);
    expect(twinOf(base, [base, at59])).toEqual(at59);

    const at60 = { id: "s60", name: "Praça Central", ...northOf(ORIGIN, 60) };
    expect(distanceM(base, at60)).toBeGreaterThanOrEqual(60);
    expect(twinOf(base, [base, at60])).toBeNull();

    const at61 = { id: "s61", name: "Praça Central", ...northOf(ORIGIN, 61) };
    expect(distanceM(base, at61)).toBeGreaterThan(60);
    expect(twinOf(base, [base, at61])).toBeNull();
  });

  it("fronteira de nome diferente: 19 m devolve gêmea; 20 m e 21 m devolvem null", () => {
    const base = { id: "s0", name: "Rua Um", ...ORIGIN };

    const at19 = { id: "s19", name: "Rua Dois", ...northOf(ORIGIN, 19) };
    expect(distanceM(base, at19)).toBeLessThan(20);
    expect(twinOf(base, [base, at19])).toEqual(at19);

    const at20 = { id: "s20", name: "Rua Dois", ...northOf(ORIGIN, 20) };
    expect(distanceM(base, at20)).toBeGreaterThanOrEqual(20);
    expect(twinOf(base, [base, at20])).toBeNull();

    const at21 = { id: "s21", name: "Rua Dois", ...northOf(ORIGIN, 21) };
    expect(distanceM(base, at21)).toBeGreaterThan(20);
    expect(twinOf(base, [base, at21])).toBeNull();
  });

  it("escolhe a gêmea mais perto quando há mais de uma candidata", () => {
    const base = { id: "s0", name: "Largo Sul", ...ORIGIN };
    const farSameName = { id: "s50", name: "Largo Sul", ...northOf(ORIGIN, 50) };
    const nearOtherName = { id: "s12", name: "Rotunda Norte", ...northOf(ORIGIN, 12) };

    expect(twinOf(base, [base, farSameName, nearOtherName])).toEqual(nearOtherName);
  });

  it("ignora a própria paragem e devolve null se não há outra", () => {
    const base = { id: "s0", name: "Largo Sul", ...ORIGIN };
    expect(twinOf(base, [base])).toBeNull();
  });
});
