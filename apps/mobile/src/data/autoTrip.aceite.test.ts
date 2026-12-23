/// <reference types="node" />
// Aceite do contrato v1-e4-07, parte 1: a posição da viagem automática e as permissões (D-561, D-562).
// Escrito pela coordenação; o worker não o altera.
import { BACKUP_SETTING_KEYS } from "@notebus/domain";
import { describe, expect, it } from "vitest";
import { setting } from "../db/schema";
import { testDb } from "../db/testing/drizzleTestDb";
import { AUTO_TRIP_POSITION, type AutoTripPort, createAutoTrip, detectionSettingOf, readAutoTripPosition, writeAutoTripPosition } from "./autoTrip";

function phone(over: Partial<AutoTripPort> = {}) {
  const calls: string[] = [];
  let on = false;
  const base: AutoTripPort = {
    askLocation: async () => true,
    askMotion: async () => true,
    stillAllowed: async () => true,
    running: async () => on,
    start: async () => void (on = true),
    stop: async () => void (on = false),
  };
  const merged = { ...base, ...over };
  const port = Object.fromEntries(
    Object.entries(merged).map(([name, fn]) => [name, async () => (calls.push(name), (fn as () => Promise<unknown>)())]),
  ) as unknown as AutoTripPort;
  return { port, calls, isOn: () => on, set: (v: boolean) => void (on = v) };
}
function app(over: Partial<AutoTripPort> = {}) {
  const db = testDb(), p = phone(over);
  return { db, ...p, auto: createAutoTrip({ port: p.port, getDb: () => db, now: () => 1000 }) };
}

describe("posição da viagem automática", () => {
  it("nasce Desligada: abrir o app não pergunta, não liga e não grava nada", async () => {
    const a = app();
    await a.auto.reconcile();
    expect(a.auto.snapshot()).toEqual({ position: "off", refusal: null, busy: false });
    expect(a.calls).toEqual(["running"]);
    expect(await a.db.select().from(setting)).toEqual([]);
  });

  it("passar para Observando pergunta localização e movimento, nesta ordem, e só então liga a tarefa", async () => {
    const a = app();
    await a.auto.choose("watching");
    expect(a.calls).toEqual(["askLocation", "askMotion", "start"]);
    expect(await readAutoTripPosition(a.db)).toBe("watching");
    expect(a.auto.snapshot()).toEqual({ position: "watching", refusal: null, busy: false });
  });

  it.each([
    ["location", { askLocation: async () => false }],
    ["motion", { askMotion: async () => false }],
    ["failed", { start: async () => { throw new Error("x"); } }],
    ["failed", { askLocation: async () => { throw new Error("x"); } }],
  ] as [string, Partial<AutoTripPort>][])("sem %s volta a Desligada, com o motivo e sem tarefa", async (refusal, over) => {
    const a = app(over);
    await a.auto.choose("watching");
    expect(a.auto.snapshot()).toEqual({ position: "off", refusal, busy: false });
    expect(await readAutoTripPosition(a.db)).toBe("off");
    expect(a.isOn()).toBe(false);
  });

  it("Ligada não pode ser escolhida nem lida do banco", async () => {
    const a = app();
    await a.auto.choose("on");
    expect(a.calls).toEqual([]);
    expect(a.auto.snapshot().position).toBe("off");
    await writeAutoTripPosition(a.db, "on" as "off", 5);
    expect(await readAutoTripPosition(a.db)).toBe("off");
    expect(detectionSettingOf("on").position).toBe("off");
    expect(detectionSettingOf("watching")).toEqual({ position: "watching", live: {} });
  });

  it("desligar para a tarefa; se parar falhar, a posição gravada já é Desligada e a próxima abertura tenta de novo", async () => {
    let broken = true;
    const a = app();
    await a.auto.choose("watching");
    await a.auto.choose("off");
    expect(a.isOn()).toBe(false);

    const b = app({ stop: async () => { if (broken) throw new Error("x"); b.set(false); } });
    await b.auto.choose("watching");
    await b.auto.choose("off");
    expect(await readAutoTripPosition(b.db)).toBe("off");
    expect(b.auto.snapshot().position).toBe("off");
    expect(b.isOn()).toBe(true);
    broken = false;
    await b.auto.reconcile();
    expect(b.isOn()).toBe(false);
  });

  it("ao voltar ao app: religa a tarefa que sumiu, e volta a Desligada se a permissão foi retirada; nunca pergunta", async () => {
    const a = app();
    await writeAutoTripPosition(a.db, "watching", 5);
    await a.auto.reconcile();
    expect(a.isOn()).toBe(true);
    expect(a.auto.snapshot().position).toBe("watching");
    expect(a.calls).not.toContain("askLocation");

    const b = app({ stillAllowed: async () => false });
    await writeAutoTripPosition(b.db, "watching", 5);
    b.set(true);
    await b.auto.reconcile();
    expect(b.auto.snapshot()).toMatchObject({ position: "off", refusal: "location" });
    expect(b.isOn()).toBe(false);
    expect(b.calls).not.toContain("askLocation");
  });

  it("toques seguidos entram em fila: vale o último", async () => {
    const a = app();
    await Promise.all([a.auto.choose("watching"), a.auto.reconcile(), a.auto.choose("off")]);
    expect(a.auto.snapshot().position).toBe("off");
    expect(a.isOn()).toBe(false);
  });

  it("a posição é do aparelho: fica fora do backup", () => {
    expect(BACKUP_SETTING_KEYS).not.toContain(AUTO_TRIP_POSITION);
  });
});
