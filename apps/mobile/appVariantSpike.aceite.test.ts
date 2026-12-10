/**
 * Aceite do SPK-10 (contrato v1-e4-00-spike-build, S-340): a variante `spike` do build.
 * Escrito pela coordenação; o executor não altera este arquivo.
 */
import { readFileSync } from "node:fs";
import type { ExpoConfig } from "expo/config";
import { describe, expect, it } from "vitest";
import {
  LOCATION_WHEN_IN_USE,
  SPIKE_BUNDLE_ID,
  SPIKE_NAME,
  applyVariant,
  locationPluginOptions,
  parseVariant,
  spikePlugins,
} from "./appVariant";

const base = (JSON.parse(readFileSync(new URL("./app.json", import.meta.url), "utf8")) as { expo: ExpoConfig }).expo;

describe("variante spike", () => {
  it("só 'spike' exato liga a variante spike; 'dev' segue dev", () => {
    expect(parseVariant("spike")).toBe("spike");
    expect(parseVariant("dev")).toBe("dev");
    for (const v of [undefined, "", "SPIKE", "spik", "normal"]) expect(parseVariant(v)).toBe("normal");
  });

  it("spike muda só o nome e o bundleIdentifier do iOS", () => {
    expect(SPIKE_NAME).toBe("NoteBus Spike");
    expect(SPIKE_BUNDLE_ID).toBe("com.rickmasterbr.notebus.spike");
    const expected = structuredClone(base);
    expected.name = SPIKE_NAME;
    expected.ios = { ...expected.ios, bundleIdentifier: SPIKE_BUNDLE_ID };
    expect(applyVariant(structuredClone(base), "spike")).toEqual(expected);
  });

  it("normal e dev mantêm o plugin de localização de hoje (só 'ao usar o app') e nenhum plugin extra", () => {
    for (const v of ["normal", "dev"] as const) {
      expect(locationPluginOptions(v)).toEqual({ locationWhenInUsePermission: LOCATION_WHEN_IN_USE });
      expect(spikePlugins(v)).toEqual([]);
    }
    expect(LOCATION_WHEN_IN_USE).toBe(
      "O NoteBus usa a sua localização para sugerir o ponto onde você está e guardar onde ficam os seus lugares e pontos.",
    );
  });

  it("spike liga localização em segundo plano, 'Sempre', movimento e o plugin do expo-sensors", () => {
    const o = locationPluginOptions("spike");
    expect(o.locationWhenInUsePermission).toBe(LOCATION_WHEN_IN_USE);
    expect(o.isIosBackgroundLocationEnabled).toBe(true);
    expect(typeof o.locationAlwaysAndWhenInUsePermission).toBe("string");
    expect(o.locationAlwaysAndWhenInUsePermission).toContain("NoteBus Spike");
    expect(typeof o.motionUsagePermission).toBe("string");
    const extra = spikePlugins("spike");
    expect(extra).toHaveLength(1);
    expect(extra[0]![0]).toBe("expo-sensors");
    expect(extra[0]![1]).toEqual({ motionPermission: o.motionUsagePermission });
  });
});
