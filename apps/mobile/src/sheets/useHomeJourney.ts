/**
 * A Jornada na gaveta do Início (D-564 a D-569): o cartão do momento, a cor da linha, o que cada botão faz e o teto do detent
 * pequeno. Fica fora da `HomeSheet` para ela só desenhar. Nenhum toque daqui grava no caderno, menos "Registrar embarque", que é
 * o `board` de sempre.
 */
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { realNow } from "../data/clock";
import { boardChoiceOf, homeJourneyCard, journeySmallMax } from "../data/homeJourney";
import type { JourneyButtonId, JourneyCardView } from "../data/journeyView";
import { useNow } from "../data/NowProvider";
import { useRegistro } from "../data/RegistroProvider";
import { useSchedule } from "../data/ScheduleProvider";
import { useNowTick } from "../data/useNowTick";
import { lineColors, space, useTheme } from "../theme";
import { DIAG_SCROLL, recordDiagEvent } from "./diagScroll";
import { containerHeightOf, snapHeight } from "./scrollInset";
import { useSheets } from "./SheetsContext";

/** O embarque não é repetível: o segundo toque seguido não conta. */
const DOUBLE_TAP_MS = 2000;

export interface HomeJourney {
  card: JourneyCardView | null;
  lineCode: string | null;
  lineColor: string;
  onButton: (id: JourneyButtonId) => void;
  /** O teto do detent pequeno; `null` sem Jornada (a conta de sempre). */
  smallMax: number | null;
}

export function useHomeJourney(): HomeJourney {
  const { colors } = useTheme();
  const { journey, journeyTaps, rides, tripCard, board } = useRegistro();
  const { dispatch } = useSheets();
  const schedule = useSchedule();
  const now = useNow();
  const instant = useNowTick();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const openRide = tripCard !== null || rides.some((r) => r.status === "open");
  const card = useMemo(() => homeJourneyCard({ journey, now: instant, openRide }), [journey, instant, openRide]);
  const plan = journey?.plan ?? null;

  const info = plan && schedule.status === "ready" ? schedule.data.lineInfo.get(plan.lineId) : undefined;
  const lineColor = info?.color ?? (plan ? lineColors[plan.lineCode]?.color : undefined) ?? colors.accent;

  const moment = card?.moment ?? null;
  useEffect(() => {
    if (DIAG_SCROLL) recordDiagEvent(`home jornada ${moment ?? "nenhuma"}`);
  }, [moment]);

  const boardedAt = useRef(0);
  const onButton = useCallback(
    (id: JourneyButtonId) => {
      if (!plan) return;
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
        default:
          return; // os botões de bordo e de depois da descida chegam no v1-e4-12 e no v1-e4-13
      }
    },
    [plan, journeyTaps, dispatch, board, lineColor, now],
  );

  return {
    card,
    lineCode: plan?.lineCode ?? null,
    lineColor,
    onButton,
    smallMax: card ? journeySmallMax(snapHeight("50%", containerHeightOf(window.height, insets.top)), space.md) : null,
  };
}
