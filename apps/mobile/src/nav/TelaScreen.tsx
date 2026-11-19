/** A rota `tela` do native stack: desenha a entrada pedida com o mesmo conteúdo da folha. */
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRegistro } from "../data/RegistroProvider";
import { useSchedule } from "../data/ScheduleProvider";
import { buildAlightList } from "../data/alightList";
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
import { useKeyboardHeight } from "../sheets/useKeyboardHeight";
import { space } from "../theme";
import { TripPill, TripPillInsetContext } from "../ui/TripPill";
import { ScreenContext } from "./ScreenContext";
import { type RootParamList, getScreenEntry } from "./screenEntries";

/** A pílula fica 12 pt acima da área segura de baixo. */
const PILL_BOTTOM = 12;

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
  const { tripCard } = useRegistro();
  const schedule = useSchedule();
  const choice = useTripAlightChoice(tripCard?.rideId ?? null);
  const now = useNowTick();
  const keyboardOpen = useKeyboardHeight() > 0;
  const { sheetState, dispatch } = useSheets();
  const sheetOpen = sheetState.stack.length > 1;
  const [userCollapsed, setUserCollapsed] = useState(false);
  const [pillHeight, setPillHeight] = useState(0);

  const data = schedule.status === "ready" ? schedule.data : null;

  const summary = useMemo(() => {
    if (!tripCard || !data) return null;
    return tripSummary(tripCard, data, choice.position, now);
  }, [tripCard, data, choice.position, now]);

  // A fração da viagem já feita, pelas mesmas linhas e a mesma hora que a Tela de viagem usa (D-392).
  const progress = useMemo(() => {
    if (!tripCard?.trip || !data) return null;
    const { rows } = buildAlightList(tripCard, data, now, choice.position);
    return tripProgress(
      rows,
      tripCard.trip.boardPosition,
      choice.position,
      serviceMinuteOn(tripCard.trip.serviceDate, now),
    );
  }, [tripCard, data, now, choice.position]);

  const view = entry
    ? tripPillView({
        kind: entry.kind,
        summary,
        hasTrip: tripCard !== null,
        keyboardOpen,
        sheetOpen,
        userCollapsed,
        progress,
        line: tripCard?.line ?? null,
      })
    : null;

  // DIAG (achados 9 e 11 da S-323): registra o que a pílula decidiu nesta tela e o fontScale real do aparelho.
  // Só na build `diag`; nada do que a pílula mostra ou faz depende desta linha.
  useEffect(() => {
    if (!DIAG_SCROLL || !entry) return;
    recordDiagEvent(
      `pilula id=${entry.id} kind=${entry.kind} modo=${view ? view.mode : "nenhuma"} viagem=${tripCard !== null ? "sim" : "nao"} pilha=${sheetState.stack.length} fontScale=${fontScale.toFixed(3)}`,
    );
  }, [entry, view?.mode, tripCard, sheetState.stack.length, fontScale]);

  const onDrag = useCallback(
    (translationX: number) => {
      if (!view) return;
      const outcome = pillDragOutcome(view.mode, translationX);
      if (outcome === "collapse") setUserCollapsed(true);
      else if (outcome === "expand") setUserCollapsed(false);
    },
    [view],
  );

  const openTrip = useCallback(() => dispatch({ type: "push", sheet: { kind: "trip" } }), [dispatch]);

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
