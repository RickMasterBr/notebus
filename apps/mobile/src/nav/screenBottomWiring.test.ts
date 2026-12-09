/// <reference types="node" />
/**
 * Ligação do espaço no pé das telas (D-506, DF-03): confere o uso no texto-fonte
 * em ScreenSheetFrame, useScreenScrollAreaHeight, ScreenBottomSpacer e nas 22 telas.
 */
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

const TELAS_ROLAGEM = [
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
  "sheets/StopEditSheet.tsx",
  "sheets/PlaceSheet.tsx",
  "sheets/RouteSheet.tsx",
  "sheets/OptionSheet.tsx",
  "sheets/RecordTripScreen.tsx",
  "sheets/LineEditSheet.tsx",
] as const;

const TELAS_LISTA = [
  "sheets/NetworkSheet.tsx",
  "sheets/PendingAllScreen.tsx",
  "sheets/RecordsScreen.tsx",
  "sheets/TripScreen.tsx",
] as const;

describe("screenBottom wiring (v1-e4-d2, D-506)", () => {
  it("ScreenSheetFrame usa frameBottomPadding e paddingBottom: bottomPadding", () => {
    const frame = read("nav/ScreenSheetFrame.tsx");
    expect(frame).toContain("frameBottomPadding(entry?.kind ?? null, insets.bottom, pillInset)");
    expect(frame).toContain("paddingBottom: bottomPadding");
    expect(frame).not.toContain("paddingBottom: insets.bottom + pillInset");
  });

  it("useScreenScrollAreaHeight zera o pé em modo tela e expõe useScreenBottomSpace", () => {
    const hook = read("nav/useScreenScrollAreaHeight.ts");
    expect(hook).toContain("bottomInset: 0");
    expect(hook).toContain("pillInset: 0");
    expect(hook).toContain("screenBottomSpace(entry !== null, insets.bottom, pillInset)");
  });

  it("ScreenBottomSpacer lê useScreenBottomSpace", () => {
    const spacer = read("nav/ScreenBottomSpacer.tsx");
    expect(spacer).toContain("useScreenBottomSpace()");
  });

  for (const rel of TELAS_ROLAGEM) {
    it(`${rel} põe <ScreenBottomSpacer /> no fim do BottomSheetScrollView`, () => {
      const code = read(rel);
      expect(code).toContain("<ScreenBottomSpacer /> </BottomSheetScrollView>");
    });
  }

  for (const rel of TELAS_LISTA) {
    it(`${rel} passa ListFooterComponent={ScreenBottomSpacer} na lista`, () => {
      const code = read(rel);
      expect(code).toContain("ListFooterComponent={ScreenBottomSpacer}");
    });
  }
});
