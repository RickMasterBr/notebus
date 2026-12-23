/** A trava do toque duplo (`data/tapGuard.ts`) ligada aos cartões. Quem desenha botão que troca de função usa daqui. */
import { useLayoutEffect, useRef } from "react";
import { realNow } from "../data/clock";
import { cardGuard } from "../data/tapGuard";

/**
 * No cartão da Jornada: a espera recomeça quando ele entra ou sai e quando um lugar dele troca de botão (`buttonPlaces`).
 * `covered`: há tela ou folha por cima; o que muda nele ninguém vê, e não segura os botões da que está à vista.
 */
export function useCardHold(places: string, covered = false): void {
  const coveredRef = useRef(covered);
  coveredRef.current = covered;
  useLayoutEffect(() => {
    const hold = () => {
      if (!coveredRef.current) cardGuard.hold(realNow());
    };
    hold();
    return hold;
  }, [places]);
}

/** Algo fechou por cima do cartão (a gaveta "Descer em"): o segundo toque de um duplo não pode cair nele. */
export function holdCard(): void {
  cardGuard.hold(realNow());
}

/** Um toque no cartão da Jornada. */
export function guarded(run: () => void): void {
  if (cardGuard.take(realNow())) run();
}

/** Um toque no cartão da viagem, que entra no lugar do da Jornada: espera a trava, mas não a aciona (sem Jornada, tudo como sempre). */
export function afterCardChange(run: () => void): void {
  if (cardGuard.free(realNow())) run();
}
