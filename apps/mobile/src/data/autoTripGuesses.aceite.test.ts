// Aceite do contrato v1-e4-08b, parte 1: cada palpite vira uma linha de `shadow_guess`, sem repetir e sem tocar no caderno.
// Tudo inventado (D-091). Escrito pela coordenação; o worker não o altera.
import type { Guess } from "@notebus/domain";
import { describe, expect, it } from "vitest";
import { testDbWithSqlite } from "../db/testing/drizzleTestDb";
import { SAME_FACT_MS, evidenceOf, onGuesses, receiveGuesses } from "./autoTripGuesses";

const vehicle = { boardStop: { patternStopId: "ps2", position: 2 }, boardDistM: 300, onsetAtMs: 1000.4, onsetProgressM: 300, gates: {} } as unknown as Guess["vehicle"];
const guess = (over: Partial<Guess> = {}): Guess => ({
  routeId: "p1", ambiguous: false, transition: "board", atMs: 1000.4, detectedAtMs: 61_000.7,
  stop: { patternStopId: "ps2", position: 2 }, wouldBe: "riding", vehicle, ...over,
});
function setup() {
  const { db, sqlite } = testDbWithSqlite();
  const all = (table: string) => sqlite.prepare(`SELECT * FROM "${table}"`).all() as Record<string, unknown>[];
  const names = (sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((x) => x.name);
  return { db, sqlite, rows: () => all("shadow_guess"), others: () => names.filter((n) => n !== "shadow_guess").map((n) => [n, all(n).length]) };
}
const send = (db: ReturnType<typeof setup>["db"], ...guesses: Guess[]) => receiveGuesses(db, { guesses, watchingSinceMs: 5 });
const options = (row: Record<string, unknown>) => evidenceOf({ evidenceJson: row.evidence_json as string })!.options.map((o) => o.routeId);

describe("receber palpites", () => {
  it("grava uma linha por palpite, com hora inteira, sem resposta e com os números que o decidiram; o caderno não muda", async () => {
    const a = setup(), before = a.others();
    await send(a.db, guess(), guess({ transition: "alight", atMs: 900_000, wouldBe: "walking_to_place", stop: { patternStopId: "ps9", position: 9 } }));
    expect(a.rows()).toMatchObject([
      { transition: "board", at: 1000, pattern_stop_id: "ps2", would_be_state: "riding", answer: null, answered_at: null, created_at: 61_001, deleted_at: null, source: "user" },
      { transition: "alight", at: 900_000, pattern_stop_id: "ps9", would_be_state: "walking_to_place", answer: null },
    ]);
    expect(evidenceOf({ evidenceJson: a.rows()[0]!.evidence_json as string })).toEqual({
      options: [{ routeId: "p1", patternStopId: "ps2", atMs: 1000, onsetAtMs: 1000 }], ambiguous: false, detectedAtMs: 61_001, watchingSinceMs: 5, vehicle,
    });
    expect(a.others()).toEqual(before);
  });

  it("linhas de mesmo caminho ficam numa linha só, juntas ou uma depois da outra; ponto repetido não repete", async () => {
    const a = setup();
    const l9 = guess({ routeId: "p9", ambiguous: true, stop: { patternStopId: "ps92", position: 4 } });
    await send(a.db, guess({ ambiguous: true }), l9);
    await send(a.db, guess({ ambiguous: true }), l9);
    await send(a.db, guess({ routeId: "p7", ambiguous: true, stop: { patternStopId: "ps72", position: 1 } }));
    expect(a.rows()).toHaveLength(1);
    expect(options(a.rows()[0]!)).toEqual(["p1", "p9", "p7"]);
    await send(a.db, guess({ atMs: 700_000 }), guess({ transition: "alight" }));
    expect(a.rows()).toHaveLength(3);
  });

  it("a hora de cada linha difere: 1 ms, 2 s ou até a tolerância é o mesmo fato, no mesmo lote ou em outro, e cada opção guarda a sua", async () => {
    for (const together of [true, false]) for (const gap of [1, 300, 2000, SAME_FACT_MS]) {
      const a = setup(), first = guess({ atMs: 5_000_000, ambiguous: true }), second = guess({ routeId: "p9", ambiguous: true, atMs: 5_000_000 + gap, vehicle: { ...vehicle!, onsetAtMs: 4_000_000 + gap } });
      if (together) await send(a.db, first, second);
      else {
        await send(a.db, first);
        await send(a.db, second);
      }
      // Os dois pontos entregues de novo não repetem nada, nem o da segunda linha.
      await send(a.db, second, first);
      expect(a.rows()).toHaveLength(1);
      expect(a.rows()[0]).toMatchObject({ at: 5_000_000 });
      expect(evidenceOf({ evidenceJson: a.rows()[0]!.evidence_json as string })!.options).toMatchObject([
        { routeId: "p1", atMs: 5_000_000, onsetAtMs: 1000 }, { routeId: "p9", atMs: 5_000_000 + gap, onsetAtMs: 4_000_000 + gap },
      ]);
    }
  });

  it("a segunda linha pode ter a hora mais cedo, e a terceira só estar perto da segunda", async () => {
    const a = setup();
    await send(a.db, guess({ atMs: 5_000_000 }), guess({ routeId: "p9", atMs: 4_950_000 }), guess({ routeId: "p7", atMs: 4_900_000 }));
    expect(a.rows()).toHaveLength(1);
    expect(options(a.rows()[0]!)).toEqual(["p1", "p9", "p7"]);
  });

  it("dois fatos de verdade não viram um: a troca mais rápida medida (82 s), a mesma linha 2 min depois e embarque com descida", async () => {
    expect(SAME_FACT_MS).toBe(60_000);
    const a = setup();
    await send(a.db, guess({ atMs: 5_000_000 }), guess({ routeId: "p9", atMs: 5_082_000 }), guess({ atMs: 5_204_000 }));
    expect(a.rows().map((r) => options(r))).toEqual([["p1"], ["p9"], ["p1"]]);
    await send(a.db, guess({ routeId: "p7", transition: "alight", atMs: 5_000_000 }), guess({ routeId: "p7", atMs: 5_000_000 - SAME_FACT_MS - 1 }));
    expect(a.rows()).toHaveLength(5);
  });

  it("entre dois fatos perto, entra no mais perto; palpite sem paragem não grava", async () => {
    const a = setup();
    await send(a.db, guess({ atMs: 5_000_000 }), guess({ atMs: 5_100_000 }), guess({ routeId: "p9", atMs: 5_055_000 }), guess({ atMs: 9_000_000, stop: null }));
    expect(a.rows().map((r) => options(r))).toEqual([["p1"], ["p1", "p9"]]);
  });

  it("palpite já respondido não ganha opção nem volta a aparecer", async () => {
    const a = setup();
    await send(a.db, guess());
    a.sqlite.exec("UPDATE shadow_guess SET answer = 'no', answered_at = 9");
    await send(a.db, guess(), guess({ routeId: "p9", atMs: 3000 }));
    expect(a.rows()).toHaveLength(1);
    expect(a.rows()[0]).toMatchObject({ answer: "no", answered_at: 9 });
    expect(options(a.rows()[0]!)).toEqual(["p1"]);
  });

  it("funciona no meio de uma transação de outra gravação e avisa a tela aberta", async () => {
    const a = setup();
    let told = 0;
    const stop = onGuesses(() => told++);
    a.sqlite.exec("BEGIN IMMEDIATE");
    await send(a.db, guess());
    a.sqlite.exec("COMMIT");
    stop();
    await send(a.db, guess({ atMs: 700_000 }));
    expect([a.rows().length, told]).toEqual([2, 1]);
  });

  it("evidência estranha não quebra a leitura", () => {
    for (const evidenceJson of [null, "", "{", "3", "{}", '{"options":1}']) expect(evidenceOf({ evidenceJson })).toBeNull();
    for (const evidenceJson of ['{"options":[null]}', '{"options":[3,{}]}', '{"options":[{"routeId":"p1","patternStopId":"ps2"}]}']) expect(evidenceOf({ evidenceJson })!.options).toEqual([]);
  });
});
