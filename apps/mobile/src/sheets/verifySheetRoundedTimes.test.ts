/// <reference types="node" />
/**
 * "Ou foi outra linha?" mostra as horas da base e de saída em minutos inteiros (P0-8 da P0): confere o USO no
 * texto-fonte. A hora que o iPhone mostra com a base interpolada só o aparelho decide
 * [hipótese, só o aparelho decide].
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

const folha = read("sheets/VerifySheet.tsx");

describe("as oito horas passam por displayCenter (C2)", () => {
  it("importa displayCenter de @notebus/domain", () => {
    expect(folha).toMatch(/import \{[^}]*\bdisplayCenter\b[^}]*\} from "@notebus\/domain";/);
  });

  it("nenhuma hora da base ou de saída vai crua ao hhmm", () => {
    expect(folha).not.toMatch(/hhmm\(c\.base\.minute\)/);
    expect(folha).not.toMatch(/hhmm\(c\.departureMinute/);
  });

  it("seis horas da base e duas de saída, todas com displayCenter", () => {
    expect(folha.split("hhmm(displayCenter(c.base.minute))").length - 1).toBe(6);
    expect(folha.split("hhmm(displayCenter(c.departureMinute ?? 0))").length - 1).toBe(2);
  });
});

describe("o atraso e os textos do catálogo ficam intactos (C2)", () => {
  it("arredonda o atraso como antes", () => {
    expect(folha).toContain("const d = Math.round(c.deviation);");
  });

  it("usa as mesmas quatro chaves de texto", () => {
    expect(folha).toContain('t("sheet_verify.trip.late"');
    expect(folha).toContain('t("sheet_verify.trip.early"');
    expect(folha).toContain('t("sheet_verify.trip.on_time"');
    expect(folha).toContain('t("sheet_verify.trip.detail"');
  });
});
