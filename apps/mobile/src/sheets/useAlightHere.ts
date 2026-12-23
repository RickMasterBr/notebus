/**
 * "Desci aqui" (D-557, D-558): grava a paragem **escolhida**, com a hora do toque, e mais nada. Sem descida escolhida não faz
 * nada: quem abre a gaveta "Descer em" é o `useHomeJourney`. Um só caminho para o cartão do Início e para a tela cheia.
 */
import { useCallback, useRef } from "react";
import { alightRecordTime } from "../data/alightTime";
import { realNow } from "../data/clock";
import { useNow } from "../data/NowProvider";
import { useRegistro } from "../data/RegistroProvider";
import { type AlightRow, type TripCardModel, boardingOf, serviceMinuteOn } from "../data/rideView";
import { tripDone } from "../data/tripScreenView";
import { t } from "../i18n";

/** A descida não é repetível: o segundo toque seguido não conta. */
const DOUBLE_TAP_MS = 2000;
/** Até quando um novo toque não conta; `Infinity` enquanto grava. Uma só para o Início e a tela cheia: quem volta de uma toca na outra. */
const blockedUntil = { current: 0 };

export function useAlightHere(card: TripCardModel | null, row: AlightRow | null, onAlighted?: (text: string) => void) {
  const { alight, rides, observations } = useRegistro();
  const clock = useNow();
  const alightedRef = useRef(onAlighted);
  alightedRef.current = onAlighted;

  const alightHere = useCallback(async () => {
    if (!card?.trip || !row || realNow() < blockedUntil.current) return;
    blockedUntil.current = Infinity;
    let ok = false;
    try {
      const tapNow = clock();
      const recorded = alightRecordTime({
        expectedMinute: row.minute,
        nowMinute: serviceMinuteOn(card.trip.serviceDate, tapNow),
        tripOpen: true,
        now: tapNow,
      });
      const time = { ...recorded, at: tapNow };
      ok = await alight(card, row, time);
      if (!ok) return;
      const ride = rides.find((r) => r.id === card.rideId);
      const done = tripDone({
        boardedAt: (ride ? boardingOf(ride, observations) : undefined)?.observedAt ?? tapNow,
        alightedAt: time.observedAt,
        alightRow: row,
        rideDeviation: card.rideDeviation,
        alightedMinute: serviceMinuteOn(card.trip.serviceDate, time.observedAt),
      });
      const delta = done.delta?.direction === "late" || done.delta?.direction === "early" ? done.delta : null;
      const text = t("trip.done", { minutes: done.minutes });
      alightedRef.current?.(delta ? `${text} · ${t(delta.direction === "late" ? "trip.done.late" : "trip.done.early", { n: delta.minutes })}` : text);
    } finally {
      blockedUntil.current = ok ? realNow() + DOUBLE_TAP_MS : 0;
    }
  }, [card, row, clock, alight, rides, observations]);

  const isAlighting = useCallback(() => blockedUntil.current === Infinity, []);
  return { alightHere, isAlighting };
}
