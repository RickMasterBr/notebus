/**
 * Aceite do contrato v1-e4-09 (ideia 324, D-552): depois do "Saí agora", o aviso daquela viagem naquele dia não toca, nem pelo "Adiar".
 * Os esperados saem do domínio (`planDepartures`), nunca de números copiados. Falha na base.
 */
import { newJourney, planDepartures, type JourneyState } from "@notebus/domain";
import { describe, expect, it } from "vitest";
import { insertJourney } from "../data/journeyStore";
import { journey } from "../db/schema";
import { createFakePort } from "./fakePort";
import { alarmPlanInput } from "./planInput";
import { createScheduler, eventIdOf, snoozeIdOf } from "./scheduler";
import { WED_0700, schedulerFixture } from "./schedulerFixture";

async function setup(state: JourneyState | null, otherDay = false) {
  const fx = await schedulerFixture();
  const port = createFakePort("granted");
  const scheduler = createScheduler({ port, db: fx.db, now: () => WED_0700, loadSchedule: async () => fx.data });
  const alarm = await fx.alarmsRepo.createAlarm(fx.newAlarm(), WED_0700);
  const ctx = await alarmPlanInput(fx.db, fx.data, WED_0700);
  const { departures } = planDepartures({ alarms: [alarm], options: ctx.options, now: WED_0700, dayData: ctx.dayData });
  const first = departures[0]!;
  if (state) {
    await insertJourney(fx.db, { ...newJourney("j", WED_0700, null, null), state, outcome: state === "done" ? "gave_up" : null }, { patternId: null }, WED_0700);
    await fx.db.update(journey).set({ tripId: first.tripId, serviceDate: otherDay ? "2000-01-01" : first.serviceDate });
  }
  const all = departures.map((d) => eventIdOf(alarm.id, d.serviceDate)).sort();
  return { ...fx, port, scheduler, first: eventIdOf(alarm.id, first.serviceDate), all, ids: () => [...port.scheduled.keys()].sort() };
}

describe("scheduler.reschedule com a Jornada aberta", () => {
  it("quem já saiu não é avisado desta viagem; os outros dias continuam", async () => {
    for (const state of ["walking_to_stop", "at_stop", "riding", "walking_to_place"] as const) {
      const s = await setup(state);
      await s.scheduler.reschedule();
      expect(s.ids()).toEqual(s.all.filter((id) => id !== s.first));
    }
  });
  it("sem Jornada, só com o 'Vou neste', depois do 'Cancelar' ou noutro dia, o aviso toca como sempre", async () => {
    for (const [state, other] of [[null, false], ["planned", false], ["done", false], ["at_stop", true]] as const) {
      const s = await setup(state, other);
      await s.scheduler.reschedule();
      expect(s.ids()).toEqual(s.all);
    }
  });
  it("o 'Adiar' pendente desta viagem também cala; sem 'Saí agora', continua", async () => {
    for (const [state, kept] of [["walking_to_stop", false], ["planned", true]] as const) {
      const s = await setup(state);
      await s.scheduler.reschedule();
      const event = (await s.alarmsRepo.listEvents()).find((e) => e.id === s.first);
      if (!event) await s.alarmsRepo.upsertPlannedEvents([{ id: s.first, alarmId: s.first.split(":")[0]!, plannedAt: WED_0700, serviceDate: s.first.split(":")[1]!, tripId: (await s.db.select().from(journey))[0]!.tripId, state: "scheduled" }], WED_0700);
      const later = WED_0700 + 5 * 60_000;
      await s.alarmsRepo.updateEvent(s.first, { state: "snoozed", actedAt: WED_0700, snoozedTo: later }, WED_0700);
      await s.port.scheduleAt({ id: snoozeIdOf(s.first), at: later, title: "", body: "", categoryId: "", data: {} });
      await s.scheduler.reschedule();
      expect(s.port.scheduled.has(snoozeIdOf(s.first))).toBe(kept);
    }
  });
});
