/** A rota `tela` do native stack: desenha a entrada pedida com o mesmo conteúdo da folha. */
import { StackActions } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRegistro } from "../data/RegistroProvider";
import { useSchedule } from "../data/ScheduleProvider";
import { buildAlightList } from "../data/alightList";
import { journeyPillView, type PillView } from "../data/journeyPillView";
import { journeyStops } from "../data/journeyStops";
import { serviceMinuteOn } from "../data/rideView";
import { useTripAlightChoice } from "../data/tripAlightChoice";
import { pillDragOutcome, tripPillView } from "../data/tripPillView";
import { tripProgress } from "../data/tripProgress";
import { tripSummary } from "../data/tripSummary";
import { useNowTick } from "../data/useNowTick";
import { useSheets } from "../sheets/SheetsContext";
import { DIAG_SCROLL, recordDiagEvent } from "../sheets/diagScroll";
import { StackedSheetContent } from "../sheets/SheetHost";
import { CloseSheetProvider } from "../sheets/StackedSheet";
import { type SheetKind, activeSheet } from "../sheets/stack";
import { useKeyboardHeight } from "../sheets/useKeyboardHeight";
import { lineColors, space, useTheme } from "../theme";
import { TripPill, TripPillInsetContext } from "../ui/TripPill";
import { ScreenContext } from "./ScreenContext";
import { type RootParamList, getScreenEntry, navigationRef } from "./screenEntries";

/** A pílula fica 12 pt acima da área segura de baixo. */
const PILL_BOTTOM = 12;

/** O que a pílula mostra e faz, igual na rota `tela` e sob a gaveta Linha. `kind` nulo: não há onde a mostrar. */
function useTripPill(kind: SheetKind | null, sheetOpen: boolean) {
  const { tripCard, journey, rides } = useRegistro();
  const { colors } = useTheme();
  const schedule = useSchedule();
  const choice = useTripAlightChoice(tripCard?.rideId ?? null);
  const now = useNowTick();
  const keyboardOpen = useKeyboardHeight() > 0;
  const { sheetState, dispatch, collapseHome } = useSheets();
  const [userCollapsed, setUserCollapsed] = useState(false);

  const data = schedule.status === "ready" ? schedule.data : null;

  const summary = useMemo(() => {
    if (!tripCard || !data) return null;
    return tripSummary(tripCard, data, choice.position, now);
  }, [tripCard, data, choice.position, now]);

  // A fração da viagem já feita, pelas mesmas linhas e a mesma hora que a Tela de viagem usa (D-392). Com o "Vou neste",
  // as mesmas linhas dão as paragens da Jornada (a descida e se ela é a próxima).
  const { progress, stops } = useMemo(() => {
    if (!tripCard?.trip || !data) return { progress: null, stops: null };
    const { rows } = buildAlightList(tripCard, data, now, choice.position);
    const nowMinute = serviceMinuteOn(tripCard.trip.serviceDate, now);
    const board = { position: tripCard.trip.boardPosition, name: "", time: "" };
    return {
      progress: tripProgress(rows, tripCard.trip.boardPosition, choice.position, nowMinute),
      stops: journeyStops({ rows, board, chosenPosition: choice.position, nowMinute }),
    };
  }, [tripCard, data, now, choice.position]);

  const today = kind
    ? tripPillView({
        kind,
        summary,
        hasTrip: tripCard !== null,
        keyboardOpen,
        sheetOpen,
        userCollapsed,
        progress,
        line: tripCard?.line ?? null,
      })
    : null;

  // Os momentos da Jornada (D-575); sem plano do "Vou neste" volta a mesma pílula de cima.
  const plan = journey?.plan ?? null;
  const planLine = plan
    ? { code: plan.lineCode, color: data?.lineInfo.get(plan.lineId)?.color ?? lineColors[plan.lineCode]?.color ?? colors.accent }
    : null;
  const view = kind
    ? journeyPillView(today, {
        journey,
        kind,
        now,
        openRide: tripCard !== null || rides.some((r) => r.status === "open"),
        ride: stops ? { lineCode: tripCard?.line?.code ?? null, stops } : null,
        keyboardOpen,
        sheetOpen,
        userCollapsed,
        progress,
        line: tripCard?.line ?? planLine,
      })
    : null;

  const onDrag = useCallback(
    (translationX: number) => {
      if (!view) return;
      const outcome = pillDragOutcome(view.mode, translationX);
      if (outcome === "collapse") setUserCollapsed(true);
      else if (outcome === "expand") setUserCollapsed(false);
    },
    [view],
  );

  const target = view?.target;
  const openTrip = useCallback(() => {
    if (target !== "home") {
      dispatch({ type: "push", sheet: { kind: "trip" } });
      return;
    }
    // Volta ao Início: fecha as telas, depois as folhas de cima para baixo, e baixa a gaveta para o mapa aparecer.
    if (navigationRef.isReady() && navigationRef.canGoBack()) navigationRef.dispatch(StackActions.popToTop());
    for (const entry of [...sheetState.stack.slice(1)].reverse()) dispatch({ type: "close", id: entry.id });
    collapseHome();
  }, [target, sheetState.stack, dispatch, collapseHome]);

  return { view, tripCard, onDrag, openTrip };
}

function TripPillLayer({
  view,
  onPress,
  onDrag,
  onHeight,
}: {
  view: PillView | null;
  onPress: () => void;
  onDrag: (translationX: number) => void;
  onHeight?: (height: number) => void;
}) {
  const insets = useSafeAreaInsets();
  if (!view) return null;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.pillLayer, { bottom: insets.bottom + PILL_BOTTOM }, view.mode === "collapsed" && styles.pillLayerRight]}
      onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}
    >
      <TripPill view={view} onPress={onPress} onDrag={onDrag} />
    </View>
  );
}

/** A gaveta Linha vive na rota Início, que não tem a pílula: esta a põe por cima dela (DF-02, D-504). */
export function LineTripPill() {
  const { sheetState } = useSheets();
  if (activeSheet(sheetState).kind !== "lineDetail") return null;
  return <LinePill />;
}

function LinePill() {
  // Folha aberta por cima: recolhida, como nas telas (D-457).
  const { view, onDrag, openTrip } = useTripPill("lineDetail", true);
  return <TripPillLayer view={view} onPress={openTrip} onDrag={onDrag} />;
}

export function TelaScreen({ route, navigation }: NativeStackScreenProps<RootParamList, "tela">) {
  const entry = getScreenEntry(route.params.id);
  useEffect(() => {
    if (!DIAG_SCROLL) return;
    const unsubFocus = navigation.addListener("focus", () => {
      recordDiagEvent(`tela focus id=${route.params.id}`);
    });
    const unsubBlur = navigation.addListener("blur", () => {
      recordDiagEvent(`tela blur id=${route.params.id}`);
    });
    const unsubTransitionEnd = navigation.addListener("transitionEnd", (e) => {
      recordDiagEvent(`tela transitionEnd id=${route.params.id} closing=${String(e.data.closing)}`);
    });
    return () => {
      unsubFocus();
      unsubBlur();
      unsubTransitionEnd();
    };
  }, [navigation, route.params.id]);

  useEffect(() => {
    if (!entry && navigation.canGoBack()) navigation.goBack(); // o registro foi limpo
  }, [entry, navigation]);

  // A pílula da viagem a bordo (D-391, D-412, D-457) mora aqui, uma vez só, por cima do conteúdo de toda tela. Os hooks
  // novos ficam antes do `if (!entry) return null;`, para a ordem não variar entre a tela que existe e a que foi limpa.
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const { sheetState } = useSheets();
  const { view, tripCard, onDrag, openTrip } = useTripPill(entry?.kind ?? null, sheetState.stack.length > 1);
  const [pillHeight, setPillHeight] = useState(0);

  // DIAG (achados 9 e 11 da S-323): registra o que a pílula decidiu nesta tela e o fontScale real do aparelho.
  // Só na build `diag`; nada do que a pílula mostra ou faz depende desta linha.
  useEffect(() => {
    if (!DIAG_SCROLL || !entry) return;
    recordDiagEvent(
      `pilula id=${entry.id} kind=${entry.kind} modo=${view ? view.mode : "nenhuma"} viagem=${tripCard !== null ? "sim" : "nao"} pilha=${sheetState.stack.length} fontScale=${fontScale.toFixed(3)}`,
    );
  }, [entry, view?.mode, tripCard, sheetState.stack.length, fontScale]);

  // A altura que a pílula ocupa no fim do conteúdo: a dela, medida, mais a distância ao fundo (área segura + space.sm).
  const pillInset = view ? pillHeight + insets.bottom + space.sm : 0;

  if (!entry) return null;
  return (
    <TripPillInsetContext.Provider value={pillInset}>
      <ScreenContext.Provider value={entry}>
        <CloseSheetProvider id={entry.id}>
          <StackedSheetContent entry={entry} />
        </CloseSheetProvider>
      </ScreenContext.Provider>
      {view ? (
        <View
          pointerEvents="box-none"
          style={[styles.pillLayer, { bottom: insets.bottom + PILL_BOTTOM }, view.mode === "collapsed" && styles.pillLayerRight]}
          onLayout={(e) => setPillHeight(e.nativeEvent.layout.height)}
        >
          <TripPill view={view} onPress={openTrip} onDrag={onDrag} />
        </View>
      ) : null}
    </TripPillInsetContext.Provider>
  );
}

const styles = StyleSheet.create({
  // Camada da pílula: ocupa a largura toda, mas só a pílula recebe o toque; o resto segue para a tela (D-391).
  pillLayer: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  // Recolhida, a bolinha fica no canto inferior direito.
  pillLayerRight: {
    alignItems: "flex-end",
    paddingRight: space.md,
  },
});
