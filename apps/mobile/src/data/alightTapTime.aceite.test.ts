// Aceite do v1-e4-15b (D-578, D-579): "Desci aqui", com a viagem aberta, grava a hora do toque. Valores calculados à mão.
// Escrito pela coordenação; o worker não o altera.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { alightRecordTime } from "./alightTime";

const NOW = Date.parse("2026-10-08T10:00:00Z");
const read = (file: string) => readFileSync(join(__dirname, "..", file), "utf-8").replace(/\s+/g, " ");

describe("D-578: a hora da descida", () => {
  it("viagem aberta, 6, 10 e 75 min depois da hora esperada: a hora do toque, como later (sem GPS e fora da média)", () => {
    for (const late of [6, 10, 75]) {
      expect(alightRecordTime({ expectedMinute: 492, nowMinute: 492 + late, now: NOW, tripOpen: true })).toEqual({ observedAt: NOW, mode: "later" });
    }
  });

  it("viagem aberta, até 5 min ou adiantado: igual a antes (hora do toque, ao vivo)", () => {
    for (const nowMinute of [480, 492, 497]) {
      expect(alightRecordTime({ expectedMinute: 492, nowMinute, now: NOW, tripOpen: true })).toEqual({ observedAt: NOW, mode: "live" });
    }
  });

  it('viagem já fechada ("Onde você desceu?"): continua com a hora esperada', () => {
    expect(alightRecordTime({ expectedMinute: 492, nowMinute: 567, now: NOW })).toEqual({ observedAt: NOW - 75 * 60_000, mode: "later" });
  });

  it("as telas: viagem aberta em Desci aqui e em Desci em…; Onde você desceu? manda o modo e não diz que está aberta", () => {
    const here = read("sheets/useAlightHere.ts");
    expect(here).toContain("tripOpen: true");
    // A hora do toque é uma só, do cálculo à gravação: `isLateAlightTap` compara as duas.
    expect(here).toContain("const time = { ...recorded, at: tapNow }; ok = await alight(card, row, time);");
    expect(read("data/RegistroProvider.tsx")).toContain("const at = opts?.at ?? nowRef.current();");
    const board = read("sheets/BoardSheet.tsx");
    expect(board).toMatch(/const \{ mode \} = alightRecordTime\(\{ expectedMinute: row\.minute, nowMinute: serviceMinuteOn\(trip\.serviceDate, step\.tapAt\), tripOpen: true, now: step\.tapAt, \}\);/);
    expect(board).toMatch(/choice: "descida", stopId: row\.stopId, patternId: trip\.patternId, position: row\.position, mode, \}/);
    const later = read("sheets/RecordTripScreen.tsx");
    expect(later).not.toContain("tripOpen");
    expect(later).toMatch(/alightLater\(\{[^}]*observedAt, mode, at: tapNow, \}\)/);
  });
});
