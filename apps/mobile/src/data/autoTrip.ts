/**
 * Viagem automática (D-561, D-562): a posição do controle, guardada no aparelho, e a troca de posição com as permissões.
 * Sem React e sem módulo nativo: o iPhone entra pelo `AutoTripPort` (`autoTripNative.ts`).
 *
 * Padrão "Desligada": quem nunca abriu a tela não vê pedido de permissão, tarefa nem GPS em segundo plano. "Ligada" ainda não
 * pode ser escolhida (depende do placar). A chave fica fora do backup: a permissão é deste aparelho, não do caderno.
 */
import { DETECTION_OFF, type DetectionPosition, type DetectionSetting, uuidv7 } from "@notebus/domain";
import { eq } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { selectLive } from "../db/query";
import { setting } from "../db/schema";
import type { MessageKey } from "../i18n";

export type AnyDb = BaseSQLiteDatabase<"sync" | "async", any, any>;

export const AUTO_TRIP_POSITION = "auto_trip_position";
export const AUTO_TRIP_POSITIONS: readonly DetectionPosition[] = ["off", "watching", "on"];

export const POSITION_NAME: Record<DetectionPosition, MessageKey> = {
  off: "auto_trip.off.name",
  watching: "auto_trip.watching.name",
  on: "auto_trip.on.name",
};
export const POSITION_DETAIL: Record<DetectionPosition, MessageKey> = {
  off: "auto_trip.off.detail",
  watching: "auto_trip.watching.detail",
  on: "auto_trip.on.detail",
};

/** Só "watching" conta; ausente, estranho ou "on" (ainda bloqueada) vale "off". */
export async function readAutoTripPosition(db: AnyDb): Promise<DetectionPosition> {
  const row = (await selectLive(db, setting, eq(setting.key, AUTO_TRIP_POSITION)).limit(1))[0];
  return row?.value === "watching" ? "watching" : "off";
}

export async function writeAutoTripPosition(db: AnyDb, value: "off" | "watching", now: number): Promise<void> {
  await db
    .insert(setting)
    .values({ id: uuidv7(now), createdAt: now, updatedAt: now, source: "user", key: AUTO_TRIP_POSITION, value })
    .onConflictDoUpdate({ target: setting.key, set: { value, updatedAt: now, deletedAt: null } });
}

/** A configuração que o domínio recebe: nenhuma transição liberada. */
export const detectionSettingOf = (position: DetectionPosition): DetectionSetting =>
  position === "watching" ? { position: "watching", live: {} } : DETECTION_OFF;

/** O que o iPhone faz. As que perguntam (`ask...`) só são chamadas ao passar para "Observando". */
export interface AutoTripPort {
  askLocation(): Promise<boolean>;
  /** Aparelho sem contador de passos: `true` (segue sem passos). */
  askMotion(): Promise<boolean>;
  /** As permissões ainda valem? Só lê, nunca pergunta. */
  stillAllowed(): Promise<boolean>;
  running(): Promise<boolean>;
  start(): Promise<void>;
  stop(): Promise<void>;
}

/** Por que não ficou em "Observando": as duas primeiras se resolvem nos Ajustes do iPhone. */
export type AutoTripRefusal = "location" | "motion" | "failed";
export interface AutoTripState {
  position: DetectionPosition;
  refusal: AutoTripRefusal | null;
  busy: boolean;
}

export interface AutoTripDeps {
  port: AutoTripPort;
  getDb: () => AnyDb | null;
  now: () => number;
  log?: (message: string, error: unknown) => void;
}

export function createAutoTrip({ port, getDb, now, log = () => {} }: AutoTripDeps) {
  let state: AutoTripState = { position: "off", refusal: null, busy: false };
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<AutoTripState>) => {
    state = { ...state, ...patch };
    for (const listener of [...listeners]) listener();
  };

  // Uma troca por vez: toque repetido e volta do segundo plano (o pedido de permissão tira o app da frente) esperam a vez.
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = (job: () => Promise<void>): Promise<void> => {
    const run = queue.then(job).catch((error) => log("troca de posição", error));
    queue = run;
    return run;
  };

  const stopQuietly = async () => {
    try {
      if (await port.running()) await port.stop();
    } catch (error) {
      log("parar a tarefa", error); // a próxima abertura do app tenta de novo; a tarefa também se cala ao ler "off"
    }
  };
  /** Grava "off" antes de parar: se parar falhar, a tarefa já não observa. */
  const turnOff = async (db: AnyDb, refusal: AutoTripRefusal | null) => {
    try {
      await writeAutoTripPosition(db, "off", now());
      publish({ position: "off", refusal });
    } finally {
      await stopQuietly();
    }
  };

  async function watch(db: AnyDb): Promise<void> {
    try {
      if (!(await port.askLocation())) return await turnOff(db, "location");
      if (!(await port.askMotion())) return await turnOff(db, "motion");
      await writeAutoTripPosition(db, "watching", now());
      await port.start();
      publish({ position: "watching", refusal: null });
    } catch (error) {
      log("começar a observar", error);
      await turnOff(db, "failed");
    }
  }

  return {
    snapshot: (): AutoTripState => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** O toque numa posição da tela. "Ligada" não faz nada: está bloqueada até o placar. */
    choose(position: DetectionPosition): Promise<void> {
      if (position === "on") return Promise.resolve();
      return enqueue(async () => {
        const db = getDb();
        if (!db) return;
        publish({ busy: true });
        try {
          await (position === "watching" ? watch(db) : turnOff(db, null));
        } finally {
          publish({ busy: false });
        }
      });
    },
    /** Ao abrir o app e ao voltar para ele: põe a tarefa de acordo com a posição gravada, sem perguntar nada. */
    reconcile(): Promise<void> {
      return enqueue(async () => {
        const db = getDb();
        if (!db) return;
        const position = await readAutoTripPosition(db);
        if (position !== "watching") {
          if (state.position !== "off") publish({ position: "off" });
          return stopQuietly();
        }
        if (!(await port.stillAllowed())) return turnOff(db, "location");
        if (!(await port.running())) await port.start();
        publish({ position: "watching", refusal: null });
      });
    },
  };
}
export type AutoTrip = ReturnType<typeof createAutoTrip>;
