/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.env.NB_WIRING_ROOT ?? join(__dirname, "..");
const repoRoot = process.env.NB_REPO_ROOT ?? join(root, "..", "..", "..");

const read = (rel: string) =>
  readFileSync(join(root, rel), "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[\s;{(,])\/\/.*$/gm, "$1");

const squash = (text: string) => text.replace(/\s+/g, " ");

describe("Ligação do Dynamic Type AX4–AX5 no Início e no fluxo Maestro (v1-e2-08, D-398)", () => {
  it("HomeSheet.tsx chama homeAxLayout(, empilha atalhos com minTouch e usa variant=\"bar\" no lugar do flutuante", () => {
    const home = squash(read("sheets/HomeSheet.tsx"));
    expect(home).toContain("homeAxLayout(");
    expect(home).toContain('variant="bar"');
    expect(home).toContain('ax.shortcuts === "list"');
    expect(home).toContain('ax.register === "bar"');
    expect(home).toContain('ax.register === "floating"');
    expect(home).toMatch(/shortcutRow:\s*\{[^}]*minHeight:\s*minTouch/);
    expect(home).toMatch(/shortcutsList:\s*\{[^}]*flexDirection:\s*"column"/);
  });

  it("RegisterButton.tsx aceita variant e define REGISTER_BAR_MIN_HEIGHT = 52", () => {
    const btn = squash(read("ui/RegisterButton.tsx"));
    expect(btn).toContain("variant");
    expect(btn).toContain("REGISTER_BAR_MIN_HEIGHT = 52");
    expect(btn).toContain('alignSelf: "stretch"');
    expect(btn).toContain("minHeight: REGISTER_BAR_MIN_HEIGHT");
    expect(btn).toContain("borderRadius: radius.md");
  });

  it("e2e.yml lista accessibility-extra-extra-large entre AX3 e AX5 e renomeia o passo para 6 tamanhos", () => {
    const e2e = readFileSync(join(repoRoot, ".github", "workflows", "e2e.yml"), "utf8");
    expect(e2e).toContain("Dynamic Type (T-95) em 6 tamanhos");
    expect(e2e).toContain('"accessibility-extra-extra-large"');
    const ax3 = e2e.indexOf('"accessibility-extra-large"');
    const ax4 = e2e.indexOf('"accessibility-extra-extra-large"');
    const ax5 = e2e.indexOf('"accessibility-extra-extra-extra-large"');
    expect(ax3).toBeGreaterThan(-1);
    expect(ax4).toBeGreaterThan(ax3);
    expect(ax5).toBeGreaterThan(ax4);
  });

  it("dynamic-type.yaml inclui 06-registros e 07-viagem condicional", () => {
    const flow = readFileSync(join(repoRoot, ".maestro", "dynamic-type.yaml"), "utf8");
    expect(flow).toContain("06-registros");
    expect(flow).toContain("07-viagem");
    expect(flow).toContain('visible: "Em viagem.*"');
  });
});
