/// <reference types="node" />
// Aceite do contrato v1-e4-07, parte 3: ligações da tela, da abertura e da build (D-561, D-562).
// Escrito pela coordenação; o worker não o altera.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ConfigContext } from "expo/config";
import { describe, expect, it } from "vitest";
import appConfig from "../../app.config";
import { t } from "../i18n";

const read = (rel: string) =>
  readFileSync(join(__dirname, "../..", rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[\s;{(,])\/\/.*$/gm, "$1").replace(/\s+/g, " ");
const settings = read("src/sheets/SettingsSheet.tsx"), modal = read("src/sheets/AutoTripModal.tsx");

describe("Ajustes e a tela Viagem automática", () => {
  it("a linha fica no grupo Geral, com a posição ao lado, e abre a tela", () => {
    const from = settings.indexOf('t("settings.group.general")'), row = settings.indexOf('title={t("auto_trip.title")}');
    expect(from).toBeGreaterThan(0);
    expect(row).toBeGreaterThan(from);
    expect(settings.slice(from, row)).not.toContain("settings.group.schedule");
    const line = settings.slice(row, settings.indexOf("/>", row));
    expect(line).toContain("value={autoTripRowValue(autoTripState.position, guesses.review)}");
    expect(line).toContain("valueRight");
    expect(line).toContain("setAutoTripOpen(true)");
    expect(settings).toContain('{page === "root" && <AutoTripModal visible={autoTripOpen}');
  });

  it("os textos decididos pelo Rick", () => {
    expect([t("auto_trip.title"), t("settings.group.general")]).toEqual(["Viagem automática", "Geral"]);
    expect([t("auto_trip.off.name"), t("auto_trip.watching.name"), t("auto_trip.on.name")]).toEqual(["Desligada", "Observando", "Ligada"]);
    expect(t("auto_trip.on.detail")).toContain("disponível depois de 30 palpites conferidos");
  });

  it("a tela troca a posição pelo controle, bloqueia Ligada, leva aos Ajustes do iPhone e não usa a pilha de folhas", () => {
    expect(modal).toMatch(/canChoose = p !== "on" && !current && !busy/);
    expect(modal).toMatch(/onPress=\{canChoose \? \(\) => void autoTrip\.choose\(p\) : undefined\}/);
    expect(modal).toContain("Linking.openSettings()");
    expect(modal).not.toMatch(/SheetsContext|StackedSheet|from "\.\/stack"/);
  });
});

describe("abertura do app", () => {
  it("a tarefa é definida em index.ts antes da tela, e o App acerta a tarefa só com a lista pronta", () => {
    const index = read("index.ts");
    expect(index.indexOf("registerAutoTripTask(")).toBeGreaterThan(0);
    expect(index.indexOf("registerAutoTripTask(")).toBeLessThan(index.lastIndexOf("registerRootComponent("));
    expect(read("App.tsx")).toContain('useAutoTripLifecycle(phase === "list")');
  });

  it("só a tela chama choose: nenhum outro lugar pede permissão", () => {
    for (const f of ["App.tsx", "index.ts", "src/data/useAutoTrip.ts", "src/sheets/SettingsSheet.tsx"]) expect(read(f)).not.toMatch(/\.choose\(|askLocation|askMotion/);
  });
});

describe("build", () => {
  const plugins = appConfig({ config: {} } as ConfigContext).plugins as [string, Record<string, unknown>][];
  const options = (name: string) => plugins.find((p) => Array.isArray(p) && p[0] === name)?.[1];
  it("localização em segundo plano, com o texto de Sempre e o de movimento", () => {
    expect(options("expo-location")).toMatchObject({ isIosBackgroundLocationEnabled: true });
    expect(options("expo-location")?.locationWhenInUsePermission).toBe("O NoteBus usa a sua localização para sugerir o ponto onde você está e guardar onde ficam os seus lugares e pontos.");
    expect(options("expo-location")?.locationAlwaysAndWhenInUsePermission).toMatch(/Observando/);
    expect(options("expo-location")?.motionUsagePermission).toMatch(/Observando/);
    expect(options("expo-sensors")).toEqual({ motionPermission: options("expo-location")?.motionUsagePermission });
  });
  it("as dependências são as do spike, em versão exata, sem a de bateria", () => {
    const deps = (JSON.parse(readFileSync(join(__dirname, "../../package.json"), "utf8")) as { dependencies: Record<string, string> }).dependencies;
    expect([deps["expo-sensors"], deps["expo-task-manager"], deps["expo-battery"]]).toEqual(["57.0.3", "57.0.21", undefined]);
  });
});
