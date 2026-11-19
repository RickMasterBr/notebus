// Aceite do v1-e2-25: `distM` em patternStops (formato 2). Semente inventada (D-091).
import { describe, expect, it } from "vitest";
import { officialId } from "./ids.ts";
import { parseSeedFile } from "./seedFormat.ts";

const row = (key: string) => ({ id: officialId(key), key });

function seed(version: number, dists: (unknown | undefined)[]) {
  const stop = (n: number) => ({ ...row(`t/stop/${n}`), name: `Ponto ${n}`, aliases: [], externalId: null });
  return {
    format: "notebus.mobilis-seed",
    formatVersion: version,
    network: { name: "Rede Inventada", timezone: "Europe/Lisbon" },
    dataset: { name: "teste", version: "2026-09-01" },
    stops: [stop(1), stop(2), stop(3)],
    lines: [{ ...row("t/line/1"), code: "1", name: "Linha 1", color: "#112233" }],
    patterns: [{ ...row("t/pat/1"), code: "1a", lineId: officialId("t/line/1"), label: "ida", isCircular: false }],
    patternStops: [1, 2, 3].map((n) => ({
      ...row(`t/ps/${n}`), patternId: officialId("t/pat/1"), position: n, stopId: officialId(`t/stop/${n}`), isTimepoint: false, timepointLabel: null,
      ...(dists[n - 1] === undefined ? {} : { distM: dists[n - 1] }),
    })),
    timetables: [{ ...row("t/tt/1"), patternId: officialId("t/pat/1"), validFrom: "2026-09-01", validTo: null }],
    trips: [{
      ...row("t/trip/1"), timetableId: officialId("t/tt/1"), firstPosition: 1, lastPosition: 3,
      dayTypes: ["sunday_holiday"], season: null, sourceTable: 1,
    }],
    stopTimes: [1, 3].map((n) => ({
      ...row(`t/st/${n}`), tripId: officialId("t/trip/1"), patternStopId: officialId(`t/ps/${n}`), serviceMinute: 500 + n,
    })),
  };
}

const refused = (s: unknown) => expect(() => parseSeedFile(s)).toThrow();

describe("seedFormat: distM nas paragens do percurso", () => {
  it("aceita distM inteiro, não negativo e não decrescente no formato 2 (inclusive repetido)", () => {
    expect(parseSeedFile(seed(2, [0, 500, 1200])).patternStops.map((p) => p.distM)).toEqual([0, 500, 1200]);
    expect(parseSeedFile(seed(2, [0, 0, 300])).patternStops).toHaveLength(3);
  });

  it("arquivo sem distM continua válido, nos formatos 1 e 2", () => {
    expect(parseSeedFile(seed(2, [undefined, undefined, undefined])).patternStops[0]!.distM).toBeUndefined();
    expect(parseSeedFile(seed(1, [undefined, undefined, undefined])).formatVersion).toBe(1);
  });

  it("recusa distM no formato 1, negativo, fracionário, texto, decrescente ou só em parte do percurso", () => {
    refused(seed(1, [0, 500, 1200]));
    refused(seed(2, [-1, 500, 1200]));
    refused(seed(2, [0, 500.5, 1200]));
    refused(seed(2, [0, "500", 1200]));
    refused(seed(2, [0, 1200, 500]));
    refused(seed(2, [0, undefined, 1200]));
  });
});
