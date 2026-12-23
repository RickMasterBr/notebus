/**
 * A viagem aberta como o cartão a bordo, a tela cheia e a gaveta "Descer em" a leem (D-570, D-571, D-576): as paragens com as
 * horas, a posição estimada pela hora e a única linha que o "Desci aqui" pode gravar (D-558). Nada é gravado aqui.
 * Puro: sem relógio (o instante vem de quem chama), sem banco e sem estado do aparelho.
 */
import { buildAlightList } from "./alightList";
import { type JourneyStopsView, journeyStops } from "./journeyStops";
import type { JourneyViewInput } from "./journeyView";
import { type AlightRow, type TripCardModel, serviceMinuteOn } from "./rideView";
import type { ScheduleSnapshot } from "./schedule";
import { tripCardHome } from "./tripCardHome";

export interface TripRide {
  /** Todas as paragens depois do embarque, na ordem do percurso (a gaveta). */
  rows: AlightRow[];
  stops: JourneyStopsView;
  /** O que `journeyCard` recebe. */
  view: NonNullable<JourneyViewInput["ride"]>;
  /** A descida escolhida; `null` sem escolha: "Desci aqui" abre a gaveta e não grava. */
  alightRow: AlightRow | null;
  /** Onde a gaveta abre: na descida atual; sem ela, na próxima paragem. */
  openAt: number | null;
}

/** `null` = viagem fora da tabela (sem percurso conhecido): o cartão e a tela dela seguem como sempre. */
export function tripRide(input: { card: TripCardModel; data: ScheduleSnapshot; chosenPosition: number | null; now: number }): TripRide | null {
  const { card, data, chosenPosition, now } = input;
  if (card.unmatched || card.trip === null) return null;
  const { rows } = buildAlightList(card, data, now, chosenPosition);
  const stops = journeyStops({
    rows,
    board: { position: card.trip.boardPosition, name: card.stopName, time: card.boardedTime },
    chosenPosition,
    nowMinute: serviceMinuteOn(card.trip.serviceDate, now),
  });
  return {
    rows,
    stops,
    view: { lineCode: card.line?.code ?? null, stops, delayMin: card.rideDeviation },
    alightRow: tripCardHome(input).alightRow,
    openAt: stops.alight?.position ?? stops.next?.position ?? null,
  };
}
