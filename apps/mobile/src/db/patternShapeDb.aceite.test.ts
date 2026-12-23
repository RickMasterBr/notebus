/// <reference types="node" />
// Aceite do contrato v1-e4-05 (D-493), parte do app: a migração 0007 cria pattern_shape, o importador a preenche, a rede já
// importada recebe só o que falta, loadSchedule entrega o traçado com a distância acumulada e o backup não muda.
// Dados inventados (D-091). Escrito pela coordenação; o worker não o altera.
import { createHash } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BACKUP_TABLES, type SeedFile, officialId, serializeBackup } from "@notebus/domain";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { loadSchedule } from "../data/schedule";
import { readBackupInput } from "./backup";
import { type ImportDb, importMobilis } from "./importMobilis";
import { type Migration, migrateProtected } from "./migrate";
import { migrations } from "./migrations";
import { prepareNetworkImport } from "./networkImport";
import { patternShape, tables } from "./schema";
import { testDbWithSqlite } from "./testing/drizzleTestDb";
import { exampleSeed } from "./testing/exampleSeed";
import { fixtures } from "./testing/fixtures";
import { NodeSqlite, nodeBackupStore } from "./testing/nodeSqlite";

const POINTS: [number, number][] = [[39, -8], [39.001, -8], [39.001, -8.002]];
const DISTS = [0, 120, 300];

/** Formato 2; `dists` põe `distM` nas paragens e `points` põe o traçado do percurso. */
function seed({ dists, points }: { dists?: number[]; points?: [number, number][] } = {}): SeedFile {
  const s = structuredClone(exampleSeed());
  s.formatVersion = 2;
  if (dists) s.patternStops.forEach((p, i) => (p.distM = dists[i]));
  const key = `${s.patterns[0]!.key}/shape`;
  if (points) s.patternShapes = [{ id: officialId(key), key, patternId: s.patterns[0]!.id, points }];
  return s;
}
function open() {
  const { db, sqlite } = testDbWithSqlite();
  const raw: ImportDb = {
    exec: async (sql) => sqlite.exec(sql),
    run: async (sql, params) => ({ changes: Number(sqlite.prepare(sql).run(...params).changes) }),
    all: (sql, params) => sqlite.prepare(sql).all(...params) as Record<string, unknown>[],
  };
  const all = (sql: string) => sqlite.prepare(sql).all().map((r) => ({ ...(r as Record<string, unknown>) }));
  return { db, raw, all };
}
const PATTERN = exampleSeed().patterns[0]!.id;
const saved = (all: (sql: string) => Record<string, unknown>[]) =>
  all("SELECT pattern_id, points_json, source FROM pattern_shape").map((r) => ({ ...r, points_json: JSON.parse(String(r.points_json)) as unknown }));

describe("migração 0007: pattern_shape", () => {
  it("é a oitava migração e só cria a tabela e seus dois índices únicos", () => {
    const statements = (migrations[7]?.sql ?? "").split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
    expect(statements).toHaveLength(3);
    expect(statements[0]).toMatch(/^CREATE TABLE `pattern_shape`/);
    expect(statements.slice(1).every((s) => /^CREATE UNIQUE INDEX .* ON `pattern_shape`/.test(s))).toBe(true);
  });

  it("v7 → v8: nenhuma linha muda, a tabela nasce vazia e a cópia foi feita", async () => {
    const dir = mkdtempSync(join(tmpdir(), "notebus-shape-"));
    const conn = new NodeSqlite(join(dir, "notebus.db"));
    const backups = nodeBackupStore(conn, join(dir, "backups"));
    let t = Date.UTC(2026, 11, 23, 8, 0);
    const migrate = (list: readonly Migration[]) => migrateProtected({ db: conn, backups, migrations: list, now: () => (t += 60_000) });
    await migrate(migrations.slice(0, 7));
    for (const sql of fixtures[7]!) conn.db.exec(sql);
    const names = conn.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((r) => String(r.name));
    const rows = () => Object.fromEntries(names.map((n) => [n, conn.all(`SELECT * FROM \`${n}\` ORDER BY id`)]));
    const before = rows();

    const result = await migrate(migrations.slice(0, 8));

    expect(result).toMatchObject({ status: "migrated", from: 7, to: 8 });
    expect(await backups.list()).toContain((result as { backupName: string }).backupName);
    expect(rows()).toEqual(before);
    expect(conn.all("SELECT * FROM pattern_shape")).toEqual([]);
  });

  it("está em `tables`, com um traçado por percurso, e fica fora do backup", () => {
    expect(Object.values(tables)).toContain(patternShape);
    const { name, columns } = getTableConfig(patternShape);
    expect(name).toBe("pattern_shape");
    expect(columns.map((c) => c.name).slice(-2)).toEqual(["pattern_id", "points_json"]);
    const { raw, all } = open();
    expect(all("PRAGMA table_info(`pattern_shape`)")).toHaveLength(8);
    const insert = (id: string) =>
      raw.run("INSERT INTO pattern_shape (id, created_at, updated_at, source, official_key, pattern_id, points_json) VALUES (?, 1, 1, 'official', ?, 'p', '[]')", [id, id]);
    return insert("a").then(async () => {
      await expect(insert("b")).rejects.toThrow();
      expect(BACKUP_TABLES as string[]).not.toContain("pattern_shape");
    });
  });
});

describe("importador", () => {
  it("grava uma linha oficial por traçado, com os pontos do arquivo; sem traçado grava zero", async () => {
    const a = open();
    expect((await importMobilis(a.raw, seed({ points: POINTS }))).tables.pattern_shape).toEqual({ total: 1, inserted: 1 });
    expect(saved(a.all)).toEqual([{ pattern_id: PATTERN, points_json: POINTS, source: "official" }]);
    const b = open();
    expect((await importMobilis(b.raw, seed())).tables.pattern_shape).toEqual({ total: 0, inserted: 0 });
  });

  it("reimportar não duplica e outro traçado para o mesmo percurso não sobrescreve o gravado", async () => {
    const { raw, all } = open();
    await importMobilis(raw, seed({ points: POINTS }));
    expect((await importMobilis(raw, seed({ points: POINTS }))).tables.pattern_shape).toEqual({ total: 1, inserted: 0 });
    await importMobilis(raw, seed({ points: [[38, -9], [38.1, -9]] }));
    expect(saved(all).map((r) => r.points_json)).toEqual([POINTS]);
  });

  it("rede já importada sem traçado: o arquivo novo é aceito, grava só o traçado e o resto fica igual", async () => {
    const { raw, all } = open();
    await importMobilis(raw, seed({ dists: DISTS }));
    const rest = () => ["stop", "line", "pattern", "pattern_stop", "timetable", "trip", "stop_time", "pattern_stop_dist"].map((t) => all(`SELECT * FROM ${t} ORDER BY id`));
    const before = rest();
    const installed = async (s: SeedFile) => {
      const r = await prepareNetworkImport(raw, s);
      return r.ok && r.jaInstalada;
    };
    expect(await installed(seed({ dists: DISTS }))).toBe(true);
    expect(await installed(seed({ dists: DISTS, points: POINTS }))).toBe(false);

    await importMobilis(raw, seed({ dists: DISTS, points: POINTS }));

    expect(saved(all)).toHaveLength(1);
    expect(rest()).toEqual(before);
    expect(await installed(seed({ dists: DISTS, points: POINTS }))).toBe(true);
    expect(await installed(seed({ dists: DISTS }))).toBe(true);
  });
});

describe("loadSchedule", () => {
  it("entrega o traçado do percurso na escala das paragens: 0 no início, a distância da última no fim", async () => {
    const { db, raw } = open();
    await importMobilis(raw, seed({ dists: DISTS, points: POINTS }));
    const snap = await loadSchedule(db);
    const track = snap.patternTracks!.get(PATTERN)!;
    expect(track.map((p) => [p.lat, p.lon])).toEqual(POINTS);
    expect(track[0]!.distM).toBe(0);
    expect(track[1]!.distM).toBeCloseTo((300 * 111.1951) / (111.1951 + 172.8199), 1);
    expect(track[2]!.distM).toBe(300);
    expect(track[2]!.distM).toBe(snap.trips[0]!.stopDistances![3]);
  });

  it("percurso com uma paragem sem distância (linha apagada depois): o traçado vem com a soma crua", async () => {
    const { db, raw } = open();
    await importMobilis(raw, seed({ dists: DISTS, points: POINTS }));
    await raw.run("DELETE FROM pattern_stop_dist WHERE dist_m = 120", []);
    const snap = await loadSchedule(db);
    expect(snap.trips[0]!.stopDistances).toBeUndefined();
    expect(snap.patternTracks!.get(PATTERN)![2]!.distM).toBeCloseTo(284.0, 0);
  });

  it("percurso sem traçado, ou com o traçado apagado, não aparece no mapa; o resto do horário fica igual", async () => {
    const a = open();
    await importMobilis(a.raw, seed({ dists: DISTS }));
    const without = await loadSchedule(a.db);
    expect(without.patternTracks!.size).toBe(0);
    const b = open();
    await importMobilis(b.raw, seed({ dists: DISTS, points: POINTS }));
    const withTrack = await loadSchedule(b.db);
    expect({ ...withTrack, patternTracks: undefined }).toEqual({ ...without, patternTracks: undefined });
    await b.raw.run("UPDATE pattern_shape SET deleted_at = 1", []);
    expect((await loadSchedule(b.db)).patternTracks!.size).toBe(0);
  });
});

describe("backup", () => {
  it("o arquivo exportado é o mesmo com e sem traçado no banco, no formato 5", async () => {
    const text = async (points?: [number, number][]) => {
      const { raw } = open();
      await importMobilis(raw, seed({ points }), { now: () => 1000 });
      return serializeBackup(await readBackupInput(raw, { now: 2000, appVersion: "1.0.0" }), (s) => createHash("sha256").update(s, "utf8").digest("hex"));
    };
    const withTrack = await text(POINTS);
    expect(withTrack).toBe(await text());
    expect(JSON.parse(withTrack)).toMatchObject({ formatVersion: 5 });
    expect(withTrack).not.toContain("pattern_shape");
  });
});
