/** A trava do toque duplo (`data/tapGuard.ts`) ligada aos cartões. Quem desenha botão que troca de função usa daqui. */
import { useLayoutEffect } from "react";
import { realNow } from "../data/clock";
import { cardGuard } from "../data/tapGuard";

/** No cartão da Jornada: a espera recomeça quando ele entra, muda de momento ou sai. */
export function useCardHold(moment: string): void {
  useLayoutEffect(() => {
    cardGuard.hold(realNow());
    return () => cardGuard.hold(realNow());
  }, [moment]);
}

/** Um toque no cartão da Jornada. */
export function guarded(run: () => void): void {
  if (cardGuard.take(realNow())) run();
}

/** Um toque no cartão da viagem, que entra no lugar do da Jornada: espera a trava, mas não a aciona (sem Jornada, tudo como sempre). */
export function afterCardChange(run: () => void): void {
  if (cardGuard.free(realNow())) run();
}
