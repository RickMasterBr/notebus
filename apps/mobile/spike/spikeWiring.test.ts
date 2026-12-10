/**
 * SPK-10 (v1-e4-00-spike-build): guarda de ligação do NoteBus Spike, por leitura de texto.
 * O ios.yml troca a entrada só com a variante spike; o app.config.ts usa as opções da variante;
 * a entrada do spike define as tarefas antes de registrar a tela.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ler = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const juntar = (t: string) => t.replace(/\s+/g, " ");

describe("SPK-10: ligação do spike", () => {
  const ios = ler("../../../.github/workflows/ios.yml");
  const config = juntar(ler("../app.config.ts"));
  const entrada = ler("./index.ts");

  it("ios.yml oferece a variante spike e troca a entrada só com ela, depois do npm ci e antes do prebuild", () => {
    expect(ios).toContain("options: [normal, dev, spike]");
    expect(juntar(ios)).toContain(
      "- name: Entrada do spike if: ${{ inputs.variante == 'spike' }} working-directory: apps/mobile run: npm pkg set main=spike/index.ts",
    );
    const ci = ios.indexOf("- run: npm ci");
    const troca = ios.indexOf("npm pkg set main=spike/index.ts");
    const prebuild = ios.indexOf("npx expo prebuild --platform ios");
    expect(ci).toBeGreaterThan(-1);
    expect(troca).toBeGreaterThan(ci);
    expect(prebuild).toBeGreaterThan(troca);
    expect(ios).toContain("env.NOTEBUS_VARIANT == 'spike' && '-spike'");
  });

  it("app.config.ts usa as opções de localização e os plugins da variante", () => {
    expect(config).toContain('["expo-location", locationPluginOptions(variant)]');
    expect(config).toContain("...spikePlugins(variant)");
    expect(config).toContain("const variant = parseVariant(process.env.NOTEBUS_VARIANT);");
    expect(config).not.toContain("locationWhenInUsePermission:");
  });

  it("a entrada do spike importa as tarefas antes de registrar a tela", () => {
    const tarefas = entrada.indexOf('import "./tarefas";');
    const registro = entrada.indexOf("registerRootComponent(SpikeApp);");
    expect(tarefas).toBeGreaterThan(-1);
    expect(registro).toBeGreaterThan(tarefas);
  });

  it("as duas tarefas são definidas no escopo do módulo, com os nomes que a tela liga", () => {
    const t = ler("./tarefas.ts");
    expect(t).toContain('export const TAREFA_CONTINUO = "spk10-continuo";');
    expect(t).toContain('export const TAREFA_GEOCERCA = "spk10-geocerca";');
    expect(t).toMatch(/^TaskManager\.defineTask<[^\n]*>\(TAREFA_CONTINUO,/m);
    expect(t).toMatch(/^TaskManager\.defineTask<[^\n]*>\(\n\s+TAREFA_GEOCERCA,/m);
    const tela = ler("./SpikeApp.tsx");
    expect(tela).toContain("Location.startLocationUpdatesAsync(TAREFA_CONTINUO,");
    expect(tela).toContain('distanceInterval: modo === "continuo30" ? 30 : 150,');
    expect(tela).toContain("pausesUpdatesAutomatically: false,");
  });
});
