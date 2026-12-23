/// <reference types="node" />
// Só teste: roda no Node, não no app.
/** Aceite do contrato v1-e4-09, parte do banco: a migração 0008 (a nona) só acrescenta cinco colunas em `journey`. Falha na base. */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BACKUP_FORMAT_VERSION, BACKUP_TABLES } from "@notebus/domain";
import { describe, expect, it } from "vitest";
import { type Migration, migrateProtected } from "./migrate";
import { migrations } from "./migrations";
import { fixtures } from "./testing/fixtures";
import { NodeSqlite, nodeBackupStore } from "./testing/nodeSqlite";

describe("migração 0008: o plano na Jornada", () => {
  it("é a nona, depois da do traçado, e só faz ALTER TABLE journey ADD", () => {
    expect(migrations[7]?.sql).toContain("CREATE TABLE `pattern_shape`");
    const statements = (migrations[8]?.sql ?? "").split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
    expect(statements.map((s) => /^ALTER TABLE `journey` ADD `(\w+)`/.exec(s)?.[1])).toEqual(["trip_id", "service_date", "plan_json", "arrival_estimated", "closed_at"]);
  });
  it("v8 → v9: nenhum registro, viagem ou Jornada muda; a Jornada antiga fica sem plano", async () => {
    const dir = mkdtempSync(join(tmpdir(), "notebus-plan-"));
    const conn = new NodeSqlite(join(dir, "notebus.db"));
    let t = Date.UTC(2026, 11, 23, 8, 0);
    const migrate = (list: readonly Migration[]) => migrateProtected({ db: conn, backups: nodeBackupStore(conn, join(dir, "backups")), migrations: list, now: () => (t += 60_000) });
    await migrate(migrations.slice(0, 8));
    for (const sql of fixtures[8]!) conn.db.exec(sql);
    const read = () => ["observation", "ride", "stop_visit"].map((n) => conn.all(`SELECT * FROM ${n} ORDER BY id`));
    const before = read();
    const journeys = conn.all("SELECT * FROM journey ORDER BY id");
    expect(await migrate(migrations.slice(0, 9))).toMatchObject({ status: "migrated", from: 8, to: 9 });
    expect(read()).toEqual(before);
    expect(conn.all("SELECT * FROM journey ORDER BY id")).toEqual(journeys.map((j) => ({ ...j, trip_id: null, service_date: null, plan_json: null, arrival_estimated: 0, closed_at: null })));
    conn.db.close();
  });
  it("o backup segue no formato 5, sem a Jornada", () => {
    expect(BACKUP_FORMAT_VERSION).toBe(5);
    expect(BACKUP_TABLES as readonly string[]).not.toContain("journey");
  });
});
