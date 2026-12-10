import type { ConfigContext, ExpoConfig } from "expo/config";
import { execSync } from "node:child_process";
import { applyVariant, locationPluginOptions, parseVariant, spikePlugins } from "./appVariant.ts";

let gitSha = "N/D";
try {
  const sha = execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  const dirty = execSync("git status --porcelain", { encoding: "utf8" }).trim() ? "-dirty" : "";
  gitSha = `${sha}${dirty}`;
} catch {
  gitSha = process.env.NOTEBUS_GIT_SHA || process.env.BUILD_SHA || "N/D";
}
process.env.EXPO_PUBLIC_BUILD_SHA = gitSha;

const variant = parseVariant(process.env.NOTEBUS_VARIANT);

/** O `app.json` continua sendo a fonte; aqui só se aplica a variante (`NOTEBUS_VARIANT=dev` ou `spike`). */
export default ({ config }: ConfigContext): ExpoConfig =>
  applyVariant(
    {
      ...config,
      plugins: [
        ...(config.plugins ?? []),
        "expo-notifications",
        "@maplibre/maplibre-react-native",
        ["expo-location", locationPluginOptions(variant)],
        ...spikePlugins(variant),
      ],
      extra: {
        ...(config.extra as Record<string, unknown> | undefined),
        buildSha: gitSha,
      },
    } as ExpoConfig,
    variant
  );
