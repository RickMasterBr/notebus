// Aceite do contrato v1-e4-d8 (DF-09, D-542): o aviso aberto só para escolher dias não fica gravado como "só hoje".
// Escrito pela coordenação; o worker não o altera. Dados inventados (D-091).
import { describe, expect, it } from "vitest";
import { createAlarms, type NewAlarm } from "../db/alarms";
import { testDbWithSqlite } from "../db/testing/drizzleTestDb";
import { discardPassedDraft } from "./passedAlarm";

const T0 = 1_790_000_000_000;
let n = 0;
const newId = () => `alarm-${String(++n).padStart(3, "0")}`;

const once: NewAlarm = {
  optionId: "opt-1",
  anchorTripId: "trip-1140",
  anchorBaseMinute: 700,
  weekdays: [],
  onceDate: "2026-12-23",
  validFrom: "2026-12-23",
  validTo: null,
  enabled: true,
};

const setup = () => createAlarms(testDbWithSqlite().db, { newId });

describe("discardPassedDraft", () => {
  it("fechar a folha sem escolher dias não deixa aviso nenhum e não mexe nos outros", async () => {
    const repo = setup();
    const other = await repo.createAlarm({ ...once, anchorTripId: "trip-1500", anchorBaseMinute: 900 }, T0);
    const draft = await repo.createAlarm(once, T0 + 1);
    expect(await discardPassedDraft(repo, draft.id, T0 + 2)).toBe(true);
    expect((await repo.listAlarms()).map((a) => [a.id, a.enabled])).toEqual([[other.id, true]]);
  });

  it("com dias escolhidos o aviso fica", async () => {
    const repo = setup();
    const draft = await repo.createAlarm(once, T0);
    await repo.saveAlarm({ ...draft, weekdays: [1, 2, 3, 4, 5], onceDate: null }, T0 + 1);
    expect(await discardPassedDraft(repo, draft.id, T0 + 2)).toBe(false);
    expect((await repo.listAlarms()).map((a) => [a.id, a.weekdays])).toEqual([[draft.id, [1, 2, 3, 4, 5]]]);
  });

  it("voltar para Só hoje antes de fechar descarta", async () => {
    const repo = setup();
    const draft = await repo.createAlarm(once, T0);
    await repo.saveAlarm({ ...draft, weekdays: [3], onceDate: null }, T0 + 1);
    await repo.saveAlarm({ ...draft, weekdays: [], onceDate: "2026-12-23" }, T0 + 2);
    expect(await discardPassedDraft(repo, draft.id, T0 + 3)).toBe(true);
    expect(await repo.listAlarms()).toEqual([]);
  });

  it("aviso que já não existe: não faz nada", async () => {
    const repo = setup();
    expect(await discardPassedDraft(repo, "nao-existe", T0)).toBe(false);
  });
});
