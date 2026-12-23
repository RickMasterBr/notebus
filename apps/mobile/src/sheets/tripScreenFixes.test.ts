/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const MOBILE_SRC = join(__dirname, "..");

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
}

function read(rel: string): string {
  return stripComments(readFileSync(join(MOBILE_SRC, rel), "utf8")).replace(/\s+/g, " ");
}

describe("tripScreenFixes (D-444, achado 10, achado 12)", () => {
  it("C1: ui/TripStopRow.tsx desenha a linha da paragem no padrão de Daqui para a frente", () => {
    const row = read("ui/TripStopRow.tsx");

    expect(row).toContain("AHEAD_TIME_WIDTH");
    expect(row).toContain("borderWidth: 3");
    expect(row).toContain("width: 14");
    expect(row).toContain("height: 14");
    expect(row).toContain("width: 4");
    expect(row).toContain("fontSize: 15");
    expect(row).toContain("TargetGlyph");
    expect(row).toContain("pressedStyle(");
    expect(row).toContain('accessibilityRole="button"');
    expect(row).not.toContain("borderColor: colors.accent");
    expect(row).not.toContain("borderWidth: 1.5");
  });

  it("C2: a gaveta Descer em desenha cada paragem com TripStopRow no lugar de RouteStopRow", () => {
    const screen = read("sheets/AlightChoiceModal.tsx");

    expect(screen).toContain("<TripStopRow");
    expect(screen).not.toContain("<RouteStopRow");
    expect(screen).not.toContain("routeStopVariant");
    expect(screen).toContain("approximate={row.approximate}");
    expect(screen).toContain("passLabel={passLabel}");
    expect(screen).toContain("externalId={extId}");
    expect(screen).toContain("highlighted={row.position === position}");
    expect(screen).toContain("accessibilityLabel={[row.name, passLabel, row.time, extId,");
    expect(screen).toContain("onPress={() => choose(row.position)}");
  });

  it("C3: TripStopRow empilha a hora sobre o nome ao lado da bolinha com fontScale >= STACK_FONT_SCALE", () => {
    const row = read("ui/TripStopRow.tsx");

    expect(row).toContain("STACK_FONT_SCALE");
    expect(row).toContain("useWindowDimensions");
    expect(row).toMatch(/fontScale\s*>=\s*STACK_FONT_SCALE/);
    expect(row).toMatch(/dotNode[\s\S]*timeNode[\s\S]*nameRow/);
  });

  it("C4: TripScreen.tsx usa ScreenTopBar sem variant='modal' mantendo o toque para fechar", () => {
    const screen = read("sheets/TripScreen.tsx");

    expect(screen).toContain("<ScreenTopBar");
    expect(screen).not.toMatch(/ScreenTopBar[\s\S]*?variant="modal"/);
    expect(screen).toContain("onBack={onClose ?? close}");
  });

  it("C5: descer não limpa a descida escolhida e mantém o resto do fluxo", () => {
    const screen = read("sheets/TripScreen.tsx");
    const alight = read("sheets/useAlightHere.ts");

    expect(alight).not.toMatch(/choose\(/);
    expect(read("sheets/AlightChoiceModal.tsx")).toContain("choose(row.position)");
    expect(screen).toContain("setDoneText(text)");
    expect(screen).toContain("Haptics.notificationAsync");
    expect(screen).toContain("setTimeout(");
    expect(alight).toContain("realNow() < blockedUntil.current");
  });
});
