/// <reference types="node" />
/**
 * Aceite do contrato v1-e4-02, parte do domínio (ADR-0010 §2.2, D-491, D-550): o backup formatVersion 5.
 * Escrito pela coordenação antes do despacho (D-456); tem de falhar na base e passar depois.
 * A 5 acrescenta `observation.origin` e `observation.uncertainty_s` (no fim da tabela), as tabelas `stop_visit` e
 * `shadow_guess`; `journey` e `journey_event` ficam FORA (estado transitório). O formato 4 sobe para o 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BACKUP_FORMAT_VERSION,
  BACKUP_TABLES,
  BACKUP_V4_COLUMNS,
  BACKUP_V5_COLUMNS,
  OFFICIAL_EDIT_TABLES,
  migrateBackup,
} from "./backup.ts";

const readFixture = (name: string) => JSON.parse(readFileSync(join(__dirname, "../fixtures/backup", name), "utf8")) as Record<string, unknown>;
const COMMON = ["id", "created_at", "updated_at", "deleted_at", "source"];

describe("contrato da formatVersion 5", () => {
  it("a versão é 5 e a 5 só acrescenta o que a ADR-0010 decide, no fim; o contrato da 4 está intacto", () => {
    expect(BACKUP_FORMAT_VERSION).toBe(5);
    expect(BACKUP_V5_COLUMNS.observation).toEqual([...BACKUP_V4_COLUMNS.observation, "origin", "uncertainty_s"]);
    expect(BACKUP_V5_COLUMNS.stop_visit).toEqual([...COMMON, "stop_id", "pattern_stop_id", "arrived_at", "left_at", "outcome", "origin", "journey_id"]);
    expect(BACKUP_V5_COLUMNS.shadow_guess).toEqual([
      ...COMMON, "transition", "at", "pattern_stop_id", "would_be_state", "evidence_json", "answer", "answered_at", "journey_id",
    ]);
    for (const t of Object.keys(BACKUP_V4_COLUMNS) as (keyof typeof BACKUP_V4_COLUMNS)[]) {
      if (t !== "observation") expect(BACKUP_V5_COLUMNS[t]).toEqual(BACKUP_V4_COLUMNS[t]);
    }
    expect(Object.keys(BACKUP_V5_COLUMNS)).toEqual([...Object.keys(BACKUP_V4_COLUMNS), "stop_visit", "shadow_guess"]);
  });

  it("stop_visit e shadow_guess entram no backup; journey e journey_event ficam de fora (estado transitório)", () => {
    expect(BACKUP_TABLES).toEqual(expect.arrayContaining(["stop_visit", "shadow_guess"]));
    expect(BACKUP_TABLES).not.toContain("journey");
    expect(BACKUP_TABLES).not.toContain("journey_event");
    expect(OFFICIAL_EDIT_TABLES).not.toContain("stop_visit");
    expect(OFFICIAL_EDIT_TABLES).not.toContain("shadow_guess");
  });
});

describe("4 → 5: cada registro vira origin 'tap' com incerteza nula; as tabelas novas entram vazias", () => {
  const OBS_V4 = BACKUP_V4_COLUMNS.observation as readonly string[];
  const obs = (id: string): Record<string, string | number | null> => Object.fromEntries(OBS_V4.map((c) => [c, c === "id" ? id : c === "source" ? "user" : null]));

  it("o objeto lido não muda; a ordem das colunas é a do contrato; counts ganha as duas tabelas novas com zero", () => {
    const raw = { formatVersion: 4, counts: { observation: 2 }, tables: { observation: [obs("o1"), obs("o2")], official_edits: {} } };
    const before = JSON.stringify(raw);
    const up = migrateBackup(raw);
    expect(JSON.stringify(raw)).toBe(before);
    if (!up.ok) throw new Error(up.detail);
    expect(up.backup.formatVersion).toBe(5);
    const rows = up.backup.tables.observation;
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(Object.keys(r)).toEqual([...OBS_V4, "origin", "uncertainty_s"]);
      expect(r.origin).toBe("tap");
      expect(r.uncertainty_s).toBeNull();
    }
    expect(up.backup.tables.stop_visit).toEqual([]);
    expect(up.backup.tables.shadow_guess).toEqual([]);
    expect(up.backup.counts).toMatchObject({ observation: 2, stop_visit: 0, shadow_guess: 0 });
  });

  it("arquivo v4 sem registro nenhum também sobe (listas vazias)", () => {
    const up = migrateBackup({ formatVersion: 4, tables: { observation: [] } });
    if (!up.ok) throw new Error(up.detail);
    expect(up.backup.formatVersion).toBe(5);
    expect(up.backup.tables.observation).toEqual([]);
  });
});

describe("arquivos publicados e versões vizinhas", () => {
  it.each(["format-v1.json", "format-v2.json", "format-v3.json", "format-v4.json"])("%s sobe até a 5 sem perder registro e com origin 'tap'", (name) => {
    const file = readFixture(name);
    const n = ((file.tables as Record<string, unknown[]>).observation ?? []).length;
    const up = migrateBackup(file);
    if (!up.ok) throw new Error(`${up.problem}: ${up.detail}`);
    expect(up.backup.formatVersion).toBe(5);
    expect(up.backup.tables.observation).toHaveLength(n);
    for (const r of up.backup.tables.observation) {
      expect(r.origin).toBe("tap");
      expect(r.uncertainty_s).toBeNull();
    }
    expect(up.backup.tables.stop_visit).toEqual([]);
    expect(up.backup.tables.shadow_guess).toEqual([]);
  });

  it("formatVersion 6 (mais nova que o app) → format_newer; a 5 passa direto", () => {
    const newer = migrateBackup({ formatVersion: 6, tables: {} });
    expect(newer.ok).toBe(false);
    if (!newer.ok) expect(newer.problem).toBe("format_newer");
    const same = migrateBackup({ formatVersion: 5, tables: {} });
    expect(same.ok).toBe(true);
  });
});
