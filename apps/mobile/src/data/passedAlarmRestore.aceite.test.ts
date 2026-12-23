// Aceite do contrato v1-e4-11b, item 0 (DF-13): o rascunho descartado devolve o aviso repetido que ele tinha substituído.
// Escrito pela coordenação; o worker não o altera. Dados inventados (D-091).
import { describe, expect, it } from "vitest";
import { createAlarms, type NewAlarm } from "../db/alarms";
import { testDbWithSqlite } from "../db/testing/drizzleTestDb";
import { discardPassedDraft } from "./passedAlarm";

const T0 = 1_790_000_000_000;
const WEEK = [1, 2, 3, 4, 5];
const once: NewAlarm = {
  optionId: "opt-1", anchorTripId: "trip-1140", anchorBaseMinute: 700, weekdays: [], onceDate: "2026-12-23", validFrom: "2026-12-23", validTo: null, enabled: true,
};
const setup = () => {
  let n = 0;
  return createAlarms(testDbWithSqlite().db, { newId: () => `alarm-${String(++n).padStart(3, "0")}` });
};
const live = async (repo: ReturnType<typeof setup>) => (await repo.listAlarms()).map((a) => [a.id, a.weekdays, a.enabled]);

describe("discardPassedDraft com os avisos de antes (DF-13)", () => {
  it("escolher dias e voltar para Só hoje devolve o aviso que repetia", async () => {
    const repo = setup();
    const old = (await repo.saveAlarm({ ...once, weekdays: WEEK, onceDate: null }, T0)).alarm;
    const before = await repo.listAlarms();
    const draft = await repo.createAlarm(once, T0 + 1);
    await repo.saveAlarm({ ...draft, weekdays: WEEK, onceDate: null }, T0 + 2);
    await repo.saveAlarm({ ...draft, weekdays: [], onceDate: "2026-12-23" }, T0 + 3);
    expect(await live(repo)).toContainEqual([old.id, [], false]);

    expect(await discardPassedDraft(repo, draft.id, T0 + 4, before)).toBe(true);
    expect(await live(repo)).toEqual([[old.id, WEEK, true]]);
  });

  it("aviso que perdeu só parte dos dias também volta inteiro; o de outra opção não muda", async () => {
    const repo = setup();
    const old = (await repo.saveAlarm({ ...once, weekdays: WEEK, onceDate: null }, T0)).alarm;
    const other = (await repo.saveAlarm({ ...once, optionId: "opt-2", weekdays: [3], onceDate: null }, T0)).alarm;
    const before = await repo.listAlarms();
    const draft = await repo.createAlarm(once, T0 + 1);
    await repo.saveAlarm({ ...draft, weekdays: [3], onceDate: null }, T0 + 2);
    await repo.saveAlarm({ ...draft, weekdays: [], onceDate: "2026-12-23" }, T0 + 3);
    await discardPassedDraft(repo, draft.id, T0 + 4, before);
    expect(await live(repo)).toEqual([[old.id, WEEK, true], [other.id, [3], true]]);
    expect((await repo.getAlarm(other.id))?.updatedAt).toBe(T0);
  });

  it("com dias escolhidos o rascunho fica e a substituição vale", async () => {
    const repo = setup();
    const old = (await repo.saveAlarm({ ...once, weekdays: WEEK, onceDate: null }, T0)).alarm;
    const before = await repo.listAlarms();
    const draft = await repo.createAlarm(once, T0 + 1);
    await repo.saveAlarm({ ...draft, weekdays: WEEK, onceDate: null }, T0 + 2);
    expect(await discardPassedDraft(repo, draft.id, T0 + 3, before)).toBe(false);
    expect(await live(repo)).toEqual([[old.id, [], false], [draft.id, WEEK, true]]);
  });
});
