/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.env.NB_WIRING_ROOT ?? join(__dirname, "..");
const read = (rel: string) =>
  readFileSync(join(root, rel), "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[\s;{(,])\/\/.*$/gm, "$1")
    .replace(/\s+/g, " ");

const TELAS = [
  "sheets/SettingsSheet.tsx",
  "sheets/AlarmsSheet.tsx",
  "sheets/PlacesSheet.tsx",
  "sheets/VerifySheet.tsx",
  "sheets/OverrideSheet.tsx",
  "sheets/PastOverridesSheet.tsx",
  "sheets/HolidaySheet.tsx",
  "sheets/RepeatSheet.tsx",
  "sheets/AlarmIntroSheet.tsx",
  "sheets/NetworkInfoSheet.tsx",
  "sheets/AlightPickerSheet.tsx",
  "sheets/RecordSheet.tsx",
  "sheets/NetworkSheet.tsx",
  "sheets/StopEditSheet.tsx",
  "sheets/PlaceSheet.tsx",
  "sheets/RouteSheet.tsx",
  "sheets/OptionSheet.tsx",
  "sheets/RecordTripScreen.tsx",
  "sheets/PendingAllScreen.tsx",
  "sheets/LineEditSheet.tsx",
  "sheets/RecordsScreen.tsx",
  "sheets/TripScreen.tsx",
] as const;

describe("screenScrollArea wiring (v1-e2-21)", () => {
  for (const rel of TELAS) {
    it(`${rel} usa useScreenScrollAreaHeight e não chama mais detentMetrics nem containerHeightOf`, () => {
      const code = read(rel);
      expect(code).toContain("useScreenScrollAreaHeight(DETENTS.snapPoints, handleHeight)");
      expect(code).not.toContain("detentMetrics");
      expect(code).not.toContain("containerHeightOf");
    });
  }

  it("useScreenScrollAreaHeight usa useScreenEntry para escolher entre tela cheia e detentMetrics", () => {
    const hook = read("nav/useScreenScrollAreaHeight.ts");
    expect(hook).toContain("useScreenEntry()");
    expect(hook).toContain("useWindowDimensions()");
    expect(hook).toContain("useSafeAreaInsets()");
    expect(hook).toContain("useTripPillInset()");
    expect(hook).toContain("screenScrollAreaHeight(");
    expect(hook).toContain("detentMetrics(");
  });

  it("PlacesSheet usa ScreenTopBar com voltar, mantém places.order_hint e remove CrossGlyph", () => {
    const places = read("sheets/PlacesSheet.tsx");
    expect(places).toContain("<ScreenTopBar");
    expect(places).toContain('title={t("places.title")}');
    expect(places).toContain("onBack={onClose}");
    expect(places).toContain('t("places.order_hint")');
    expect(places).not.toContain("CrossGlyph");
    expect(places).not.toContain("SheetHandle");
    expect(places).not.toContain("closeHitTarget");
    expect(places).not.toContain("closeIconCircle");
  });
});
