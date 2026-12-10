/**
 * Variante do build (E-02 bloco 3a, item 9). `normal` devolve a configuração do `app.json` sem mexer em nada;
 * `dev` muda só o nome e o `bundleIdentifier`, para o iPhone tratar como outro app e instalar ao lado do normal.
 * `spike` (SPK-10, D-487, só na branch `spike/spk10`): outro app, "NoteBus Spike", com localização em segundo plano.
 */
import type { ExpoConfig } from "expo/config";

export type Variant = "normal" | "dev" | "spike";

export const DEV_BUNDLE_ID = "com.rickmasterbr.notebus.dev";
export const DEV_NAME = "NoteBus Dev";
export const SPIKE_BUNDLE_ID = "com.rickmasterbr.notebus.spike";
export const SPIKE_NAME = "NoteBus Spike";

export const LOCATION_WHEN_IN_USE =
  "O NoteBus usa a sua localização para sugerir o ponto onde você está e guardar onde ficam os seus lugares e pontos.";
const LOCATION_ALWAYS_SPIKE =
  "O NoteBus Spike grava a sua posição com o app fechado para medir o rastreio da viagem (teste SPK-10). Nada sai do aparelho sem você exportar.";
const MOTION_SPIKE = "O NoteBus Spike lê a atividade (andando, em veículo) e os passos para medir o rastreio da viagem (teste SPK-10).";

/** Só "dev" ou "spike" exatos ligam uma variante; o resto (vazio, ausente, erro de digitação) vira `normal`. */
export function parseVariant(value: string | undefined): Variant {
  return value === "dev" || value === "spike" ? value : "normal";
}

export function applyVariant(config: ExpoConfig, variant: Variant): ExpoConfig {
  if (variant === "normal") return config;
  const [name, bundleIdentifier] = variant === "dev" ? [DEV_NAME, DEV_BUNDLE_ID] : [SPIKE_NAME, SPIKE_BUNDLE_ID];
  return { ...config, name, ios: { ...config.ios, bundleIdentifier } };
}

export type LocationPluginOptions = {
  locationWhenInUsePermission: string;
  locationAlwaysAndWhenInUsePermission?: string;
  isIosBackgroundLocationEnabled?: boolean;
  motionUsagePermission?: string;
};

/** Opções do plugin `expo-location`: normal e dev como hoje; spike com "Sempre", segundo plano e movimento. */
export function locationPluginOptions(variant: Variant): LocationPluginOptions {
  if (variant !== "spike") return { locationWhenInUsePermission: LOCATION_WHEN_IN_USE };
  return {
    locationWhenInUsePermission: LOCATION_WHEN_IN_USE,
    locationAlwaysAndWhenInUsePermission: LOCATION_ALWAYS_SPIKE,
    isIosBackgroundLocationEnabled: true,
    motionUsagePermission: MOTION_SPIKE,
  };
}

/** Plugins que só o spike leva (o `expo-sensors`, para os passos). */
export function spikePlugins(variant: Variant): [string, { motionPermission: string }][] {
  return variant === "spike" ? [["expo-sensors", { motionPermission: MOTION_SPIKE }]] : [];
}
