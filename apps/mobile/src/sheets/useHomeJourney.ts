/**
 * A Jornada na gaveta do Início e na tela cheia (D-564 a D-577): o cartão do momento, a cor da linha, o que cada botão faz, a
 * gaveta "Descer em" e o teto do detent pequeno. Fica fora da `HomeSheet` e da `TripScreen` para elas só desenharem. Só gravam no
 * caderno "Registrar embarque" (o `board` de sempre), "Desci aqui" (em `useAlightHere`), "Não embarquei" e "Dispensar"; "Cheguei" e
 * "Fechar" mudam só a Jornada.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { realNow } from "../data/clock";
import { type CardTarget, afterRide, boardChoiceOf, cardTarget, homeJourneyCard, journeySmallMax } from "../data/homeJourney";
import type { JourneyButtonId, JourneyCardView } from "../data/journeyView";
import { useNow } from "../data/NowProvider";
import { useRegistro } from "../data/RegistroProvider";
import { useSchedule } from "../data/ScheduleProvider";
import { useTripAlightChoice } from "../data/tripAlightChoice";
import { type TripRide, tripRide } from "../data/tripRide";
import { useNowTick } from "../data/useNowTick";
import { alightStopIdOf, walkDirectionsUrl } from "../data/walkRoute";
import { lineColors, space, useTheme } from "../theme";
import type { AlightChoiceProps } from "./AlightChoiceModal";
import { holdCard } from "../ui/cardTaps";
import { DIAG_SCROLL, recordDiagEvent } from "./diagScroll";
import { containerHeightOf, snapHeight } from "./scrollInset";
import { useSheets } from "./SheetsContext";
import { useAlightHere } from "./useAlightHere";

/** O embarque não é repetível: o segundo toque seguido não conta. */
const DOUBLE_TAP_MS = 2000;

export interface HomeJourney {
  card: JourneyCardView | null;
  lineCode: string | null;
  lineColor: string;
  /** A viagem aberta com as paragens dela; `null` sem viagem aberta ou fora da tabela. */
  trip: TripRide | null;
  /** O que a gaveta "Descer em" recebe. */
  drawer: AlightChoiceProps;
  /** "Desci aqui" está gravando: a tela cheia não fecha antes da resposta. */
  isAlighting: () => boolean;
  onButton: (id: JourneyButtonId) => void;
  /** O que tocar no cartão do Início abre; `null` = nada. */
  target: CardTarget | null;
  /** O teto do detent pequeno; `null` sem Jornada (a conta de sempre). */
  smallMax: number | null;
}

/** `onAlighted` recebe o resumo da viagem ("Viagem concluída · 32 min") quando "Desci aqui" grava. */
export function useHomeJourney(onAlighted?: (text: string) => void): HomeJourney {
  const { colors } = useTheme();
  const { journey, journeyTaps, rides, observations, tripCard, board, notBoarded, dismiss } = useRegistro();
  const { dispatch } = useSheets();
  const schedule = useSchedule();
  const now = useNow();
  const instant = useNowTick();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const openRide = tripCard !== null || rides.some((r) => r.status === "open");
  const choice = useTripAlightChoice(tripCard?.rideId ?? null);
  const data = schedule.status === "ready" ? schedule.data : null;
  const openTrip = useMemo(
    () => (tripCard && data ? tripRide({ card: tripCard, data, chosenPosition: choice.position, now: instant }) : null),
    [tripCard, data, choice.position, instant],
  );
  // Depois da descida: onde desceu, a diferença para a tabela e a viagem em Registros.
  const after = useMemo(() => afterRide(journey, rides, observations, instant), [journey, rides, observations, instant]);
  const alightName = useMemo(() => {
    if (!journey?.plan || journey.alightPatternStopId === journey.plan.alight.patternStopId) return null;
    const stopId = alightStopIdOf(journey, (id) => data?.patternStopById.get(id)?.stopId);
    return (stopId === null ? undefined : data?.stopNames.get(stopId)) ?? "";
  }, [journey, data]);
  const current = useMemo(
    () => homeJourneyCard({ journey, now: instant, openRide, ride: openTrip?.view ?? null, alightName, tableDiffMin: after.tableDiffMin }),
    [journey, instant, openRide, openTrip, alightName, after.tableDiffMin],
  );
  // Entre "Desci aqui" e o cartão seguinte o app ainda procura a paragem: o cartão a bordo fica, para a gaveta não cair e subir.
  const last = useRef<{ card: JourneyCardView | null; trip: TripRide | null }>({ card: null, trip: null });
  if (!after.settling) last.current = { card: current, trip: openTrip };
  const { card, trip } = last.current;
  const plan = journey?.plan ?? null;

  const lineId = plan?.lineId ?? after.lineId;
  const info = lineId !== null && schedule.status === "ready" ? schedule.data.lineInfo.get(lineId) : undefined;
  const planColor = info?.color ?? (plan ? lineColors[plan.lineCode]?.color : undefined) ?? colors.accent;
  // A bordo vale a linha do registro, que pode não ser a do plano.
  const lineColor = (trip ? tripCard?.line?.color : undefined) ?? planColor;

  // A gaveta "Descer em": aberta para uma viagem, e só enquanto ela durar.
  const [choosingRide, setChoosingRide] = useState<string | null>(null);
  const closeDrawer = useCallback(() => {
    holdCard();
    setChoosingRide(null);
  }, []);
  const { alightHere, isAlighting } = useAlightHere(tripCard, trip?.alightRow ?? null, onAlighted);

  const moment = card?.moment ?? null;
  useEffect(() => {
    if (DIAG_SCROLL) recordDiagEvent(`home jornada ${moment ?? "nenhuma"}`);
  }, [moment]);

  const boardedAt = useRef(0);
  const onButton = useCallback(
    (id: JourneyButtonId) => {
      if (trip && tripCard) {
        if (id === "choose_alight" || (id === "alight" && trip.alightRow === null)) setChoosingRide(tripCard.rideId); // D-558
        else if (id === "alight") void alightHere();
        else if (id === "not_boarded") notBoarded(tripCard);
        else if (id === "dismiss") dismiss(tripCard);
        return;
      }
      if (!plan) {
        if (id === "close") void journeyTaps.close(); // a Concluída de quem não usou o "Vou neste"
        return;
      }
      const openGoto = () =>
        dispatch({ type: "push", sheet: { kind: "goto", destinationPlaceId: plan.destinationPlaceId, originPlaceId: plan.originPlaceId } });
      switch (id) {
        case "leave":
          void journeyTaps.leave();
          return;
        case "reach":
          void journeyTaps.reachStop();
          return;
        case "cancel":
          void journeyTaps.cancel();
          return;
        case "change":
          openGoto(); // o plano só é trocado no próximo "Vou neste"
          return;
        case "miss":
          void journeyTaps.miss().then((changed) => {
            if (changed) openGoto();
          });
          return;
        case "board": {
          if (realNow() - boardedAt.current < DOUBLE_TAP_MS) return;
          boardedAt.current = realNow();
          void board(plan.board.stopId, boardChoiceOf(plan, lineColor, now()));
          return;
        }
        case "arrived":
          void journeyTaps.arrive();
          return;
        case "directions":
          if (plan.destinationLat === null || plan.destinationLon === null) return;
          void Linking.openURL(walkDirectionsUrl(Platform.OS, { lat: plan.destinationLat, lon: plan.destinationLon })).catch(() => {});
          return;
        case "close":
          void journeyTaps.close();
          return;
        default:
          return; // os de bordo, com a viagem já fechada
      }
    },
    [plan, journeyTaps, dispatch, board, lineColor, now, trip, tripCard, alightHere, notBoarded, dismiss],
  );

  return {
    card,
    lineCode: trip ? trip.view.lineCode : (plan?.lineCode ?? info?.code ?? null),
    lineColor,
    trip,
    drawer: {
      visible: trip !== null && choosingRide === tripCard?.rideId,
      rows: trip?.rows ?? [],
      position: trip?.stops.alight?.position ?? null,
      openAt: trip?.openAt ?? null,
      lineColor,
      onChoose: choice.choose,
      onClose: closeDrawer,
    },
    isAlighting,
    onButton,
    target: cardTarget(card, plan, after.boardingId),
    smallMax: card ? journeySmallMax(snapHeight("50%", containerHeightOf(window.height, insets.top)), space.md) : null,
  };
}
