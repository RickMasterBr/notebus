/// <reference types="node" />
// Só teste: roda no Node, não no app.
/**
 * Aceite do contrato v1-e4-02, parte do app (ADR-0010 §2.2, D-491, D-550): a migração 0006 (a sétima), as quatro tabelas da
 * Jornada, as duas colunas novas de `observation` e a ida e volta do backup v5. Escrito pela coordenação antes do despacho
 * (D-456); tem de falhar na base e passar depois.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { BACKUP_V5_COLUMNS, serializeBackup } from "@notebus/domain";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { prepareImport } from "../data/backupFlow";
import { type Fixture, fixture } from "../data/registroFixture";
import { importBackup, readBackupInput } from "./backup";
import { type BackupStore, type Migration, migrateProtected } from "./migrate";
import { migrations } from "./migrations";
import { journey, journeyEvent, observation, shadowGuess, stopVisit, tables } from "./schema";
import { backupScenario } from "./testing/backupScenario";
import { NodeSqlite, nodeBackupStore } from "./testing/nodeSqlite";

const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "notebus-journey-"));
  const conn = new NodeSqlite(join(dir, "notebus.db"));
  const backups = nodeBackupStore(conn, join(dir, "backups"));
  let t = Date.UTC(2026, 11, 11, 8, 0);
  const migrate = (list: readonly Migration[]) => migrateProtected({ db: conn, backups, migrations: list, now: () => (t += 60_000) });
  return { conn, backups, migrate };
}
const memoryBackups = (): BackupStore => ({ create: async () => {}, restore: async () => {}, list: async () => [], remove: async () => {} });

describe("migração 0006: a Jornada no banco", () => {
  it("é a sétima migração: cria journey, journey_event, stop_visit, shadow_guess e acrescenta origin e uncertainty_s em observation", () => {
    expect(migrations).toHaveLength(9);
    const statements = migrations[6]!.sql.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
    const created = statements.filter((s) => s.startsWith("CREATE TABLE")).map((s) => /^CREATE TABLE `(\w+)`/.exec(s)![1]);
    expect(created.sort()).toEqual(["journey", "journey_event", "shadow_guess", "stop_visit"]);
    const alters = statements.filter((s) => s.startsWith("ALTER TABLE"));
    expect(alters).toHaveLength(2);
    expect(alters.every((s) => s.startsWith("ALTER TABLE `observation` ADD"))).toBe(true);
    expect(migrations[6]!.sql).not.toMatch(/DROP|DELETE|UPDATE/);
  });

  it("v6 → v7: o registro que já existia vira origin 'tap' e incerteza nula; as tabelas novas nascem vazias; a cópia foi feita", async () => {
    const { conn, backups, migrate } = setup();
    expect(await migrate(migrations.slice(0, 6))).toMatchObject({ status: "migrated", to: 6 });
    conn.db.exec(
      "INSERT INTO observation (id, created_at, updated_at, source, stop_id, line_id, observed_at, kind, mode, recorded_at) VALUES ('o1', 1, 1, 'user', 's1', 'l1', 1000, 'boarded', 'live', 1000)",
    );
    const before = conn.all("SELECT * FROM observation");

    const result = await migrate(migrations.slice(0, 7));

    expect(result).toMatchObject({ status: "migrated", from: 6, to: 7 });
    expect(await conn.userVersion()).toBe(7);
    expect(await backups.list()).toContain((result as { backupName: string }).backupName);
    const after = conn.all("SELECT * FROM observation");
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ ...before[0], origin: "tap", uncertainty_s: null });
    for (const t of ["journey", "journey_event", "stop_visit", "shadow_guess"]) expect(conn.all(`SELECT * FROM ${t}`)).toEqual([]);
  });

  it("as quatro tabelas estão em `tables` e as colunas do banco são as do schema.ts, na ordem do backup", async () => {
    const { conn, migrate } = setup();
    await migrate(migrations);
    for (const t of [journey, journeyEvent, stopVisit, shadowGuess]) {
      expect(Object.values(tables)).toContain(t);
      const { name, columns } = getTableConfig(t);
      expect(conn.all(`PRAGMA table_info(\`${name}\`)`).map((c) => c.name)).toEqual(columns.map((c) => c.name));
    }
    expect(getTableConfig(stopVisit).columns.map((c) => c.name)).toEqual(BACKUP_V5_COLUMNS.stop_visit);
    expect(getTableConfig(shadowGuess).columns.map((c) => c.name)).toEqual(BACKUP_V5_COLUMNS.shadow_guess);
    expect(getTableConfig(observation).columns.map((c) => c.name)).toEqual(BACKUP_V5_COLUMNS.observation);
  });

  it("a Jornada guarda o destino que a pessoa escreveu (nome, latitude e longitude), vazio por padrão", async () => {
    const { conn, migrate } = setup();
    await migrate(migrations);
    conn.db.exec("INSERT INTO journey (id, created_at, updated_at, source, state, entered_at) VALUES ('j1', 1, 1, 'user', 'planned', 1)");
    conn.db.exec("INSERT INTO journey (id, created_at, updated_at, source, state, entered_at, destination_name, destination_lat, destination_lon) VALUES ('j2', 1, 1, 'user', 'planned', 1, 'Facul', 39.7347, -8.8215)");
    const rows = conn.all("SELECT id, destination_name, destination_lat, destination_lon, board_provisional FROM journey ORDER BY id");
    expect(rows[0]).toMatchObject({ destination_name: null, destination_lat: null, destination_lon: null, board_provisional: 0 });
    expect(rows[1]).toMatchObject({ destination_name: "Facul", destination_lat: 39.7347, destination_lon: -8.8215 });
  });
});

describe("backup v5: ida e volta", () => {
  it("exporta stop_visit, shadow_guess e a origem do registro; journey e journey_event não saem; importa num banco novo com as mesmas linhas", async () => {
    const src = await backupScenario();
    const run = async (sql: string, params: (string | number | null)[] = []) => void (await src.raw.run(sql, params));
    await run("UPDATE observation SET origin = 'track', uncertainty_s = 12 WHERE id = (SELECT id FROM observation ORDER BY id LIMIT 1)");
    await run("INSERT INTO stop_visit (id, created_at, updated_at, deleted_at, source, stop_id, pattern_stop_id, arrived_at, left_at, outcome, origin, journey_id) VALUES ('sv1', 1, 1, NULL, 'user', 'stp1', 'ps1', 1000, 2000, 'missed', 'tap', 'j1')");
    await run("INSERT INTO shadow_guess (id, created_at, updated_at, deleted_at, source, transition, at, pattern_stop_id, would_be_state, evidence_json, answer, answered_at, journey_id) VALUES ('sg1', 1, 1, NULL, 'user', 'board', 3000, 'ps1', 'riding', '{\"m\":1}', 'yes', 4000, 'j1')");
    await run("INSERT INTO journey (id, created_at, updated_at, source, state, entered_at) VALUES ('j1', 1, 1, 'user', 'done', 1)");
    await run("INSERT INTO journey_event (id, created_at, updated_at, source, journey_id, at, type, payload_json) VALUES ('je1', 1, 1, 'user', 'j1', 1, 'leave', NULL)");

    const text = await serializeBackup(await readBackupInput(src.raw, { now: Date.UTC(2026, 11, 11, 9, 0), appVersion: "1.0.0" }), sha256);
    const file = JSON.parse(text) as { formatVersion: number; tables: Record<string, Record<string, unknown>[]> };
    expect(file.formatVersion).toBe(5);
    expect(file.tables.stop_visit).toHaveLength(1);
    expect(file.tables.shadow_guess).toHaveLength(1);
    expect(file.tables).not.toHaveProperty("journey");
    expect(file.tables).not.toHaveProperty("journey_event");
    expect((file.tables.observation ?? []).some((r) => r.origin === "track" && r.uncertainty_s === 12)).toBe(true);

    const dst = await fixture();
    const preview = await prepareImport(dst.raw, text, sha256);
    if (!preview.ok) throw new Error(`${preview.problem}: ${preview.detail}`);
    await dst.registro.exclusive(() => importBackup(dst.raw, preview.file, { backups: memoryBackups(), now: Date.UTC(2026, 11, 11, 9, 5) }));

    const rows = (db: Fixture, t: string) => db.raw.all(`SELECT * FROM \`${t}\` ORDER BY id`, []) as Record<string, unknown>[];
    expect(rows(dst, "stop_visit")).toEqual(rows(src, "stop_visit"));
    expect(rows(dst, "shadow_guess")).toEqual(rows(src, "shadow_guess"));
    // O importador zera `match_rule_version` para o app recalcular a dedução: por isso a comparação é só da origem e da incerteza.
    const origem = (db: Fixture) => rows(db, "observation").map((r) => ({ id: r.id, origin: r.origin, uncertainty_s: r.uncertainty_s }));
    expect(origem(dst)).toEqual(origem(src));
    expect(origem(dst).filter((r) => r.origin === "track")).toEqual([{ id: expect.any(String), origin: "track", uncertainty_s: 12 }]);
    expect(rows(dst, "journey")).toEqual([]);
    expect(rows(dst, "journey_event")).toEqual([]);
  });
});
