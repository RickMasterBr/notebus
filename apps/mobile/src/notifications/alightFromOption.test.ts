import { describe, expect, it } from "vitest";
import { createRegistro } from "../data/registro";
import { readTripAlightChoice } from "../data/tripAlightChoice";
import { observation, setting } from "../db/schema";
import { createFakePort } from "./fakePort";
import { createResponseHandler, type BoardingStore } from "./handlers";
import { readConfirm, readDeparture } from "./payload";
import type { NotificationData, NotificationResponse } from "./port";
import { alarmPlanInput } from "./planInput";
import { createScheduler } from "./scheduler";
import { WED_0700, schedulerFixture, type SchedulerFixture } from "./schedulerFixture";

// D-393: o embarque pelo aviso de saída de uma opção com ponto de descida já vem com a descida escolhida.
// Porta e banco falsos, como em `handlers.test.ts`; no iPhone real só o aparelho decide.

const TAP = WED_0700 + 600_000; // o toque, 07:10
const PLACED_AT = WED_0700; // o aviso chegou antes do toque
const ALIGHT_POSITION = 5; // a descida da opção no percurso (Campus)

async function setup() {
  const fx = await schedulerFixture([ALIGHT_POSITION]);
  const port = createFakePort();
  const logs: string[] = [];
  const scheduler = createScheduler({ port, db: fx.db, now: () => TAP, loadSchedule: async () => fx.data });
  const store = createRegistro(fx.db, { network: () => null, snapshot: () => null });
  const boardingStore: BoardingStore = {
    async board(input) {
      port.calls.push("board");
      return store.board(input);
    },
    async undoBoard(token, at) {
      port.calls.push("undoBoard");
      return store.undoBoard(token, at);
    },
  };
  const makeHandler = (db: SchedulerFixture["db"] = fx.db) =>
    createResponseHandler({
      port,
      getDb: async () => db,
      now: () => TAP,
      boardingStore: () => boardingStore,
      reschedule: async () => scheduler.reschedule(),
      log: (message) => void logs.push(message),
    });
  const alarm = await fx.alarmsRepo.createAlarm(fx.newAlarm(), WED_0700);
  await scheduler.reschedule();
  const request = port.scheduled.get(`${alarm.id}:2026-10-07`)!;
  port.calls.length = 0;
  const respond = (actionId: string, data: NotificationData = request.data): NotificationResponse => ({
    actionId,
    notification: { id: request.id, deliveredAt: PLACED_AT, data },
  });
  return { ...fx, port, request, respond, makeHandler, handler: makeHandler(), logs };
}

/** O banco de verdade, com a gravação na tabela `setting` a falhar (disco cheio, por exemplo). */
function dbThatFailsSettingInsert(db: SchedulerFixture["db"]): SchedulerFixture["db"] {
  return new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === "insert") {
        return (table: unknown) => {
          if (table === setting) throw new Error("não foi possível gravar");
          return target.insert(table as never);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

const observations = (db: SchedulerFixture["db"]) => db.select().from(observation);

describe("A descida da opção vem escolhida no embarque pelo aviso (D-393)", () => {
  it("o meta da opção e o data do aviso levam a posição da descida", async () => {
    const s = await setup();
    const ctx = await alarmPlanInput(s.db, s.data, WED_0700);
    expect(ctx.meta.get(s.optionIds[0]!)?.alightPosition).toBe(ALIGHT_POSITION);
    expect(readDeparture(s.request.data)?.alightPosition).toBe(ALIGHT_POSITION);
  });

  it("payload antigo, sem o campo, é lido com alightPosition null", async () => {
    const s = await setup();
    const { alightPosition: _omit, ...legacy } = s.request.data;
    const departure = readDeparture(legacy as NotificationData);
    expect(departure).not.toBeNull();
    expect(departure!.alightPosition).toBeNull();
  });

  it("Registrar embarque grava a descida escolhida da viagem nova", async () => {
    const s = await setup();
    await s.handler.handle(s.respond("board"));

    const rows = await observations(s.db);
    expect(rows).toHaveLength(1);
    const confirmation = [...s.port.presented.values()][0]!;
    const rideId = readConfirm(confirmation.data)!.rideId;
    expect(await readTripAlightChoice(s.db)).toEqual({ rideId, position: ALIGHT_POSITION });
  });

  it("sem alightPosition no payload não grava escolha nenhuma", async () => {
    const s = await setup();
    const { alightPosition: _omit, ...legacy } = s.request.data;
    await s.handler.handle(s.respond("board", legacy as NotificationData));

    expect(await observations(s.db)).toHaveLength(1);
    expect(s.port.presented.size).toBe(1);
    expect(await readTripAlightChoice(s.db)).toBeNull();
  });

  it("falha ao gravar a escolha não desfaz o embarque nem impede a confirmação, só vai para o log", async () => {
    const s = await setup();
    const handler = s.makeHandler(dbThatFailsSettingInsert(s.db));
    await handler.handle(s.respond("board"));

    expect(await observations(s.db)).toHaveLength(1);
    expect(s.port.presented.size).toBe(1);
    expect(await readTripAlightChoice(s.db)).toBeNull();
    expect(s.logs).toContain("a descida da opção não foi guardada");
    expect(s.logs).not.toContain("o embarque não foi gravado");
  });
});
