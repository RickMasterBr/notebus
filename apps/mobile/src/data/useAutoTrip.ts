/** A viagem automática na árvore de telas: o estado do controle e o acerto da tarefa ao abrir e ao voltar ao app (D-561). */
import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import type { AutoTripState } from "./autoTrip";
import { autoTrip, refreshAutoTripSchedule } from "./autoTripNative";

export const useAutoTrip = (): AutoTripState => useSyncExternalStore(autoTrip.subscribe, autoTrip.snapshot);

/** Nunca pergunta nada nem atrasa a abertura; o erro vira log dentro do `reconcile`. */
export function useAutoTripLifecycle(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const run = () => {
      refreshAutoTripSchedule();
      void autoTrip.reconcile();
    };
    run();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") run();
    });
    return () => sub.remove();
  }, [enabled]);
}
