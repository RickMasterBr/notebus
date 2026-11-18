import { describe, expect, it } from "vitest";
import { buildMapPoints, optionStopIdsOf } from "./mapPoints";

describe("mapPoints: classes (suas, rede e linha em foco)", () => {
  const locations = [
    { id: "stop-reg", lat: 40.1, lon: -7.1 },
    { id: "stop-opt", lat: 40.2, lon: -7.2 },
    { id: "stop-focus", lat: 40.3, lon: -7.3 },
    { id: "stop-net", lat: 40.4, lon: -7.4 },
  ];
  const names = new Map([
    ["stop-reg", "Paragem Registro"],
    ["stop-opt", "Paragem Opção"],
    ["stop-focus", "Paragem Linha"],
    ["stop-net", "Paragem Rede"],
  ]);

  it("mantém filled e marca mine=true para paragem com registro vivo ou usada em opção ativa", () => {
    const geojson = buildMapPoints({
      locations,
      names,
      stopsWithRecords: new Set(["stop-reg"]),
      optionStopIds: new Set(["stop-opt"]),
    });

    const byId = new Map(geojson.features.map((f) => [f.properties.id, f.properties]));
    expect(byId.get("stop-reg")).toMatchObject({ filled: true, mine: true, focus: false });
    expect(byId.get("stop-opt")).toMatchObject({ filled: false, mine: true, focus: false });
    expect(byId.get("stop-focus")).toMatchObject({ filled: false, mine: false, focus: false });
    expect(byId.get("stop-net")).toMatchObject({ filled: false, mine: false, focus: false });
  });

  it("com focusStopIds marca focus=true nas paragens da linha e tira as da rede fora dela mantendo as suas", () => {
    const geojson = buildMapPoints({
      locations,
      names,
      stopsWithRecords: new Set(["stop-reg"]),
      optionStopIds: new Set(["stop-opt"]),
      focusStopIds: new Set(["stop-focus", "stop-opt"]),
    });

    const byId = new Map(geojson.features.map((f) => [f.properties.id, f.properties]));
    expect(byId.has("stop-net")).toBe(false);
    expect(byId.get("stop-reg")).toMatchObject({ filled: true, mine: true, focus: false });
    expect(byId.get("stop-opt")).toMatchObject({ filled: false, mine: true, focus: true });
    expect(byId.get("stop-focus")).toMatchObject({ filled: false, mine: false, focus: true });
  });

  it("focusStopIds nulo mantém todas as paragens da rede com focus=false", () => {
    const geojson = buildMapPoints({
      locations,
      names,
      stopsWithRecords: new Set(),
      optionStopIds: new Set(),
      focusStopIds: null,
    });

    expect(geojson.features).toHaveLength(4);
    for (const f of geojson.features) {
      expect(f.properties.focus).toBe(false);
    }
  });

  it("optionStopIdsOf coleta embarque e descida apenas de opções vivas", () => {
    const patternStopById = new Map([
      ["ps-1", { stopId: "stop-a" }],
      ["ps-2", { stopId: "stop-b" }],
      ["ps-3", { stopId: "stop-c" }],
      ["ps-4", { stopId: "stop-d" }],
    ]);
    const options = [
      { boardPatternStopId: "ps-1", alightPatternStopId: "ps-2", deletedAt: null },
      { boardPatternStopId: "ps-3", alightPatternStopId: "ps-4", deletedAt: 1700000000 },
      { boardPatternStopId: null, alightPatternStopId: null, deletedAt: null },
    ];

    const ids = optionStopIdsOf(options, patternStopById);
    expect(ids).toEqual(new Set(["stop-a", "stop-b"]));
  });
});
