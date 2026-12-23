/**
 * A ligação da viagem automática com o iPhone (D-561, ADR-0006): permissões, tarefa de localização e passos.
 * Os módulos nativos entram por `require` dentro das funções, como em `devicePosition.ts`: se um faltar, o app abre igual.
 * A tarefa usa as opções provadas no SPK-10 (contínuo, um ponto a cada 30 m).
 */
import { getSharedDb } from "../db/sharedDb";
import { createAutoTrip, type AnyDb, type AutoTripPort } from "./autoTrip";
import { receiveGuesses } from "./autoTripGuesses";
import { createAutoTripWatcher } from "./autoTripWatch";
import { realNow } from "./clock";
import type { RawFix } from "./devicePosition";
import { loadSchedule } from "./schedule";

export const AUTO_TRIP_TASK = "notebus-viagem-automatica";
/** a calibrar (ADR-0006): 30 m é o único valor provado em viagem longa. */
export const AUTO_TRIP_DISTANCE_M = 30;

export interface NativeModules {
  location: () => typeof import("expo-location");
  sensors: () => typeof import("expo-sensors");
  tasks: () => typeof import("expo-task-manager");
}
/* eslint-disable @typescript-eslint/no-require-imports */
const nativeModules: NativeModules = {
  location: () => require("expo-location") as typeof import("expo-location"),
  sensors: () => require("expo-sensors") as typeof import("expo-sensors"),
  tasks: () => require("expo-task-manager") as typeof import("expo-task-manager"),
};
/* eslint-enable @typescript-eslint/no-require-imports */
const log = (message: string, error: unknown) => console.warn(`[viagem automática] ${message}`, error);

export function createAutoTripPort(m: NativeModules = nativeModules): AutoTripPort {
  return {
    async askLocation() {
      const Location = m.location();
      // O iOS só aceita o pedido de "Sempre" depois do "Ao usar o app".
      if ((await Location.requestForegroundPermissionsAsync()).status !== "granted") return false;
      return (await Location.requestBackgroundPermissionsAsync()).status === "granted";
    },
    async askMotion() {
      const { Pedometer } = m.sensors();
      if (!(await Pedometer.isAvailableAsync())) return true;
      return (await Pedometer.requestPermissionsAsync()).status === "granted";
    },
    stillAllowed: async () => (await m.location().getBackgroundPermissionsAsync()).status === "granted",
    running: () => m.location().hasStartedLocationUpdatesAsync(AUTO_TRIP_TASK),
    async start() {
      const Location = m.location();
      await Location.startLocationUpdatesAsync(AUTO_TRIP_TASK, {
        accuracy: Location.Accuracy.BestForNavigation,
        distanceInterval: AUTO_TRIP_DISTANCE_M,
        activityType: Location.ActivityType.OtherNavigation,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
      });
    },
    stop: () => m.location().stopLocationUpdatesAsync(AUTO_TRIP_TASK),
  };
}

export async function stepsBetween(fromMs: number, toMs: number, m: NativeModules = nativeModules): Promise<number | null> {
  try {
    return (await m.sensors().Pedometer.getStepCountAsync(new Date(fromMs), new Date(toMs))).steps;
  } catch {
    return null;
  }
}

type TaskBody = { data?: { locations?: { coords: { latitude: number; longitude: number; accuracy: number | null }; timestamp: number }[] } | null; error?: unknown };

/** Define a tarefa no escopo do módulo de `index.ts`: o iOS pode acordar o app sem tela. Definir não liga nada. Nunca lança. */
export function registerAutoTripTask(getDb: () => Promise<AnyDb | null>, m: NativeModules = nativeModules): void {
  try {
    const port = createAutoTripPort(m);
    const watcher = createAutoTripWatcher({ getDb, loadSnapshot: loadSchedule, stepsBetween: (a, b) => stepsBetween(a, b, m), sink: receiveGuesses, stop: () => port.stop(), log });
    refreshSchedule = () => watcher.refreshSchedule();
    m.tasks().defineTask(AUTO_TRIP_TASK, async ({ data, error }: TaskBody) => {
      if (error) return log("tarefa", error);
      await watcher.feed((data?.locations ?? []).map((l): RawFix => ({ ...l.coords, timestamp: l.timestamp })));
    });
  } catch (error) {
    log("registro da tarefa", error);
  }
}

let refreshSchedule: () => void = () => {};
export const refreshAutoTripSchedule = (): void => refreshSchedule();

/** O controle único do app: a tela e a abertura falam com ele. */
export const autoTrip = createAutoTrip({ port: createAutoTripPort(), getDb: getSharedDb, now: realNow, log });
