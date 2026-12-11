/// <reference types="node" />
// Aceite do contrato v1-e2-33 (ideia 310, parte 2): o importador grava a distância de cada paragem do percurso na tabela
// pattern_stop_dist, loadSchedule a entrega em cada viagem e baseTimeAt a usa. Dados inventados (D-091).
// Escrito pela coordenação; o worker não o altera.
import { type SeedFile, baseTimeAt } from "@notebus/domain";
import { describe, expect, it } from "vitest";
import { type ImportDb, importMobilis } from "../db/importMobilis";
import { migrations } from "../db/migrations";
import { exampleSeed } from "../db/testing/exampleSeed";
import { testDbWithSqlite } from "../db/testing/drizzleTestDb";
import { loadSchedule } from "./schedule";

const DISTS = [0, 120, 900];

function open() {
  const { db, sqlite } = testDbWithSqlite();
  const importDb: ImportDb = {
    exec: async (sql) => sqlite.exec(sql),
    run: async (sql, params) => ({ changes: Number(sqlite.prepare(sql).run(...params).changes) }),
    all: (sql, params) => sqlite.prepare(sql).all(...params) as Record<string, unknown>[],
  };
  return { db, sqlite, importDb };
}

/** Formato 2; com `dists`, cada paragem do percurso ganha `distM` na ordem das posições. */
function seed(dists?: number[]): SeedFile {
  const s = structuredClone(exampleSeed());
  s.formatVersion = 2;
  if (dists) s.patternStops.forEach((p, i) => (p.distM = dists[i]));
  return s;
}

const rows = (sqlite: ReturnType<typeof open>["sqlite"]) =>
  sqlite
    .prepare(
      "SELECT ps.position AS position, d.dist_m AS dist_m, d.source AS source FROM pattern_stop_dist d JOIN pattern_stop ps ON ps.id = d.pattern_stop_id ORDER BY ps.position",
    )
    .all()
    .map((r) => ({ ...(r as { position: number; dist_m: number; source: string }) }));

describe("pattern_stop_dist: migração, importador, carregamento (ideia 310, parte 2)", () => {
  it("a migração nova só cria pattern_stop_dist e seus índices únicos", () => {
    const last = migrations[5]!; // a sexta migração (pattern_stop_dist); a última deixou de ser ela com a sétima
    const sql = last.sql;
    expect(sql).toContain("CREATE TABLE `pattern_stop_dist`");
    expect(sql).not.toMatch(/ALTER TABLE|DROP /);
    expect(sql.match(/CREATE TABLE/g)).toHaveLength(1);
    expect(sql).toContain("`dist_m` integer NOT NULL");
    expect(sql).toContain("`pattern_stop_id` text NOT NULL");
  });

  it("grava uma linha por paragem do percurso, oficial, com a distância do arquivo", async () => {
    const { sqlite, importDb } = open();
    const report = await importMobilis(importDb, seed(DISTS));
    expect(report.tables.pattern_stop_dist).toEqual({ total: 3, inserted: 3 });
    expect(rows(sqlite)).toEqual([
      { position: 1, dist_m: 0, source: "official" },
      { position: 2, dist_m: 120, source: "official" },
      { position: 3, dist_m: 900, source: "official" },
    ]);
  });

  it("arquivo sem distM não grava nada", async () => {
    const { sqlite, importDb } = open();
    const report = await importMobilis(importDb, seed());
    expect(report.tables.pattern_stop_dist).toEqual({ total: 0, inserted: 0 });
    expect(rows(sqlite)).toEqual([]);
  });

  it("reimportar não duplica; arquivo novo com distância sobre percurso já importado sem ela preenche", async () => {
    const { sqlite, importDb } = open();
    await importMobilis(importDb, seed());
    expect(rows(sqlite)).toEqual([]);

    const first = await importMobilis(importDb, seed(DISTS));
    expect(first.tables.pattern_stop_dist).toEqual({ total: 3, inserted: 3 });
    const again = await importMobilis(importDb, seed(DISTS));
    expect(again.tables.pattern_stop_dist).toEqual({ total: 3, inserted: 0 });
    expect(rows(sqlite).map((r) => r.dist_m)).toEqual(DISTS);
  });

  it("outra distância para a mesma paragem não sobrescreve a que já está gravada", async () => {
    const { sqlite, importDb } = open();
    await importMobilis(importDb, seed(DISTS));
    await importMobilis(importDb, seed([0, 500, 900]));
    expect(rows(sqlite).map((r) => r.dist_m)).toEqual(DISTS);
  });

  it("loadSchedule põe stopDistances em cada viagem do percurso; sem distâncias, a viagem fica como hoje", async () => {
    const a = open();
    await importMobilis(a.importDb, seed(DISTS));
    const withDist = await loadSchedule(a.db);
    expect(withDist.trips.length).toBe(2);
    for (const t of withDist.trips) expect(t.stopDistances).toEqual({ 1: 0, 2: 120, 3: 900 });

    const b = open();
    await importMobilis(b.importDb, seed());
    const without = await loadSchedule(b.db);
    for (const t of without.trips) expect(t.stopDistances).toBeUndefined();
  });

  it("ponta a ponta: sem horário na posição 2, o horário-base sai pela distância (120 de 900), não pela contagem", async () => {
    const s = seed(DISTS);
    const middle = s.patternStops[1]!.id;
    s.stopTimes = s.stopTimes.filter((st) => st.patternStopId !== middle);
    const { db, importDb } = open();
    await importMobilis(importDb, s);
    const snap = await loadSchedule(db);
    const trip = snap.trips.find((t) => t.stopTimes.some((st) => st.serviceMinute === 490))!;
    // 490 na posição 1 e 504 na 3: 490 + 14 * (120 / 900) = 491,8667; pela contagem seria 497.
    expect(baseTimeAt(trip, 2)?.minute).toBeCloseTo(490 + 14 * (120 / 900), 6);
  });
});
