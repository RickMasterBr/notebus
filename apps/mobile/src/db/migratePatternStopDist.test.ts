/// <reference types="node" />
// Só teste: roda no Node, não no app.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { type Migration, migrateProtected } from "./migrate";
import { migrations } from "./migrations";
import { patternStopDist, tables } from "./schema";
import { fixtures } from "./testing/fixtures";
import { NodeSqlite, nodeBackupStore } from "./testing/nodeSqlite";

// A migração 0005 (ideia 310) só cria `pattern_stop_dist` e os dois índices únicos.

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "notebus-psdist-"));
  const conn = new NodeSqlite(join(dir, "notebus.db"));
  const backups = nodeBackupStore(conn, join(dir, "backups"));
  let t = Date.UTC(2026, 10, 20, 8, 0);
  const migrate = (list: readonly Migration[]) => migrateProtected({ db: conn, backups, migrations: list, now: () => (t += 60_000) });
  return { conn, backups, migrate };
}

describe("migração 0005, pattern_stop_dist", () => {
  it("é a sexta migração e só cria pattern_stop_dist e seus índices únicos", () => {
    expect(migrations).toHaveLength(8);
    const statements = migrations[5]!.sql.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
    expect(statements.filter((s) => s.startsWith("CREATE TABLE"))).toHaveLength(1);
    expect(statements[0]).toMatch(/^CREATE TABLE `pattern_stop_dist`/);
    expect(statements.filter((s) => s.startsWith("CREATE UNIQUE INDEX"))).toHaveLength(2);
    expect(statements.every((s) => s.startsWith("CREATE TABLE `pattern_stop_dist`") || s.startsWith("CREATE UNIQUE INDEX"))).toBe(true);
    expect(migrations[5]!.sql).not.toMatch(/ALTER|DROP/);
  });

  it("v5 → v6: as linhas continuam, pattern_stop_dist nasce vazia e a cópia foi feita", async () => {
    const { conn, backups, migrate } = setup();
    expect(await migrate(migrations.slice(0, 5))).toMatchObject({ status: "migrated", to: 5 });
    for (const sql of fixtures[5]!) conn.db.exec(sql);
    const before = {
      trip: conn.all("SELECT * FROM trip"),
      stop: conn.all("SELECT * FROM stop ORDER BY id"),
      pattern_stop: conn.all("SELECT * FROM pattern_stop ORDER BY id"),
      trip_date: conn.all("SELECT * FROM trip_date ORDER BY id"),
    };

    const result = await migrate(migrations.slice(0, 6));

    expect(result).toMatchObject({ status: "migrated", from: 5, to: 6 });
    expect(await conn.userVersion()).toBe(6);
    expect(await backups.list()).toContain((result as { backupName: string }).backupName);
    expect(conn.all("SELECT * FROM pattern_stop_dist")).toEqual([]);
    expect(conn.all("SELECT * FROM trip")).toEqual(before.trip);
    expect(conn.all("SELECT * FROM stop ORDER BY id")).toEqual(before.stop);
    expect(conn.all("SELECT * FROM pattern_stop ORDER BY id")).toEqual(before.pattern_stop);
    expect(conn.all("SELECT * FROM trip_date ORDER BY id")).toEqual(before.trip_date);
  });

  it("pattern_stop_dist está em `tables` e as colunas do banco são as do schema.ts", async () => {
    const { conn, migrate } = setup();
    await migrate(migrations);
    expect(Object.values(tables)).toContain(patternStopDist);
    const { columns } = getTableConfig(patternStopDist);
    const inDb = conn.all("PRAGMA table_info(`pattern_stop_dist`)").map((c) => c.name);
    expect(inDb.sort()).toEqual(columns.map((c) => c.name).sort());
    expect(inDb).toHaveLength(8);
  });

  it("a chave oficial e a paragem do percurso são únicas", async () => {
    const { conn, migrate } = setup();
    await migrate(migrations);
    const insert = (id: string, key: string, psId: string) =>
      conn.db.exec(
        `INSERT INTO pattern_stop_dist (id, created_at, updated_at, source, official_key, pattern_stop_id, dist_m) VALUES ('${id}', 1, 1, 'official', '${key}', '${psId}', 100)`,
      );
    insert("a", "k1", "p1");
    expect(() => insert("b", "k1", "p2")).toThrow();
    expect(() => insert("c", "k2", "p1")).toThrow();
  });
});
