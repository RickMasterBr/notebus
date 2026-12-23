/**
 * Folha inicial da TL-01 (4.4 §5.1, variante inicial): 3 detents.
 * Abre no médio se há recentes e no pequeno se não há (D-141, só na abertura a frio). Tocar fora no médio ou no grande
 * leva ao pequeno (D-145), sem repassar o toque e sem háptico.
 * Pequeno = só o handle e a pílula, medidos na tela (crescem com o Dynamic Type e nunca cortam), médio = 50%, grande = 90%.
 * Médio e grande mostram "Perto de você" (4.1 §4); o que a 4.1 lista para o grande (Trajetos, Registros recentes,
 * Rede e Ajustes) ainda não existe e não aparece.
 *
 * E-03: o cartão "Em viagem" (enquanto houver `ride` aberto) é um filho FIXO acima da pílula, e o botão flutuante
 * "Registrar" acompanha o topo da folha (`animatedPosition`), no canto de baixo à direita, em qualquer detent. O cartão
 * entra na altura pela mesma conta da pílula (medido por `onLayout`, sem constante nova, sem espaçador novo, sem estado
 * do `onChange` e sem remontar a lista): o detent pequeno cresce com ele e a lista tem a altura da folha aberta menos
 * handle, cartão e pílula.
 *
 * E-03 bloco 3: o lembrete de backup (D-088) fica logo abaixo do cartão "Em viagem", no mesmo bloco medido: o detent
 * pequeno cresce o necessário para os dois, pela mesma conta.
 */
import BottomSheet, {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetScrollView,
  useBottomSheet,
} from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBackup } from "../data/BackupProvider";
import { alightRecordTime } from "../data/alightTime";
import { realNow } from "../data/clock";
import { useNow } from "../data/NowProvider";
import { useOfflineMap } from "../data/OfflineMapProvider";
import { usePlaces } from "../data/PlacesProvider";
import { useRecentStops } from "../data/RecentStopsProvider";
import { useRegistro } from "../data/RegistroProvider";
import { serviceMinuteOn } from "../data/rideView";
import { useSchedule } from "../data/ScheduleProvider";
import { useStopIndex } from "../data/StopIndexProvider";
import { tripCardHome } from "../data/tripCardHome";
import { useTripAlightChoice } from "../data/tripAlightChoice";
import { useNowTick } from "../data/useNowTick";
import { openGotoOrNewOption } from "../data/gotoNavigation";
import { homeCardsPlan } from "../data/homeCards";
import { homeGuide } from "../data/homeGuide";
import { homePendingInfo } from "../data/homePending";
import { homeFadeHeight, homeFadeOpacity, homeFadeProgress } from "../data/homeFade";
import { homeAxLayout } from "../data/homeAxLayout";
import { nextPhraseHeight, phraseMounted, phraseVisible } from "../data/homePhraseVisible";
import { type CardKind, cardPending, homeSmallDetent, nextSnapSmall } from "../data/homeSmallDetent";
import { initialDetent } from "../data/homeStart";
import { useHomePhrase } from "../data/useHomePhrase";
import { dismissHomeGuide, isHomeGuideDismissed, readHomeGuideFacts, type HomeGuideFactsResult } from "../db/homeGuide";
import { getSharedDb } from "../db/sharedDb";
import { t } from "../i18n";
import { elevation, minTouch, radius, space, type, useTheme } from "../theme";
import { PlaceIconGlyph, PlusGlyph } from "../ui/Glyphs";
import { HomePhrase } from "../ui/HomePhrase";
import { JourneyCard, JourneyPhrase } from "../ui/JourneyCard";
import { OfflineMapCard } from "../ui/OfflineMapCard";
import { REGISTER_BUTTON_HEIGHT, RegisterButton } from "../ui/RegisterButton";
import { SearchPill } from "../ui/SearchPill";
import { BackupReminderCard, TripCard } from "../ui/TripCard";
import { HiddenBelowSpacer } from "./HiddenBelowSpacer";
import { HomeGuideCard } from "./HomeGuideCard";
import { NearbyStops } from "./NearbyStops";
import { SheetHandle } from "./SheetHandle";
import { useSheets } from "./SheetsContext";
import { DIAG_SCROLL, recordDiagEvent } from "./diagScroll";
import { containerHeightOf, detentMetrics, snapHeight } from "./scrollInset";
import { detentFromIndex } from "./stack";
import { useHomeJourney } from "./useHomeJourney";
import { useReduceMotion } from "./useReduceMotion";
import { pressedStyle } from "../ui/pressed";

const LAST_INDEX = 2;
/** De quanto em quanto se tenta de novo a altura recusada com a gaveta em movimento (só com a Jornada). */
const SNAP_RETRY_MS = 120;
/** Altura do detent pequeno até a primeira medida (handle + pílula + margem de baixo). */
const SMALL_FALLBACK = 120;

export function HomeSheet() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch, registerHomeCollapse } = useSheets();
  const sheetRef = useRef<BottomSheet>(null);
  const lastIndex = useRef<number | null>(null);

  useEffect(() => {
    return registerHomeCollapse(() => {
      skipHaptic.current = true;
      sheetRef.current?.snapToIndex(0);
    });
  }, [registerHomeCollapse]);
  const stopIndex = useStopIndex();
  const stops = stopIndex.status === "ready" ? stopIndex : { ...stopIndex, stops: [] };
  const schedule = useSchedule();
  const recent = useRecentStops();
  const places = usePlaces();
  const listReady = stops.status !== "loading" && schedule.status !== "loading" && recent.status !== "loading";
  const { tripCard, notBoarded, dismiss, alight, observations } = useRegistro();
  // D-413: o cartão do Início fala a mesma língua da Tela de viagem (a escolha da descida e o instante do minuto).
  const choice = useTripAlightChoice(tripCard?.rideId ?? null);
  const instant = useNowTick();
  const data = schedule.status === "ready" ? schedule.data : null;
  const home = tripCard && data ? tripCardHome({ card: tripCard, data, chosenPosition: choice.position, now: instant }) : null;
  const pendingInfo = useMemo(() => homePendingInfo(observations), [observations]);
  // O "Vou neste" (D-564): frase e cartão no bloco fixo; o lembrete, o mapa sem internet e a saudação esperam ela acabar.
  const journey = useHomeJourney();
  const inJourney = journey.card !== null;
  const backup = useBackup();
  const reminder = backup.reminder.show && !inJourney
    ? backup.reminder.daysSince === null
      ? t("home.backup_reminder.body_never")
      : t("home.backup_reminder.body", { days: backup.reminder.daysSince })
    : null;
  const offlineMap = useOfflineMap();
  const now = useNow();
  const db = getSharedDb();
  const [guideFacts, setGuideFacts] = useState<HomeGuideFactsResult | null>(null);
  const [guideDismissed, setGuideDismissed] = useState<boolean | null>(null);

  useEffect(() => {
    if (!db) return;
    let active = true;
    Promise.all([readHomeGuideFacts(db), isHomeGuideDismissed(db)])
      .then(([facts, dismissed]) => {
        if (active) {
          setGuideFacts(facts);
          setGuideDismissed(dismissed);
        }
      })
      .catch(() => {
        if (active) {
          setGuideFacts(null);
          setGuideDismissed(null);
        }
      });
    return () => {
      active = false;
    };
  }, [stops.stops.length, schedule, observations.length]);

  const guideCard = useMemo(() => {
    if (!guideFacts || guideDismissed === null) return null;
    const lineCount = schedule.status === "ready" ? schedule.data.lineInfo.size : 0;
    if (schedule.status !== "ready") return null;
    return homeGuide({
      hasDataset: guideFacts.hasDataset,
      stopCount: stops.stops.length,
      lineCount,
      recordCount: observations.length,
      dismissed: guideDismissed,
    });
  }, [guideFacts, guideDismissed, stops.stops.length, schedule, observations.length]);

  const [handleHeight, setHandleHeight] = useState(0);
  const [pillHeight, setPillHeight] = useState(0);
  // Altura medida do cartão ("Em viagem", lembrete de backup ou mapa sem internet); 0 sem nenhum.
  const [cardHeight, setCardHeight] = useState(0);
  // De que conteúdo é essa altura; sem Jornada nunca muda.
  const cardKind: CardKind = inJourney ? "journey" : "other";
  const [measuredKind, setMeasuredKind] = useState<CardKind | null>("other");
  /** Já houve cartão da Jornada desde que o Início abriu; sem isso, nada do que vem abaixo muda o Início de sempre. */
  const journeySeen = useRef(false);
  if (inJourney) journeySeen.current = true;
  const [phraseHeight, setPhraseHeight] = useState(0);
  // Altura medida do conteúdo de "Registros a conferir" (o interno, nunca o contêiner que encolhe).
  const [pendingHeight, setPendingHeight] = useState(0);
  const reduceMotion = useReduceMotion();
  const { phrase: greeting, lineColor } = useHomePhrase();
  const phrase = inJourney ? null : greeting;
  const showPhrase = phraseVisible({
    phrase,
    inTrip: Boolean(tripCard),
    detent: state.detent,
  });
  const isPhraseMounted = phraseMounted({
    phrase,
    inTrip: Boolean(tripCard),
  });

  useEffect(() => {
    if (!isPhraseMounted) {
      setPhraseHeight(0);
    }
  }, [isPhraseMounted]);

  useEffect(() => {
    if (DIAG_SCROLL) recordDiagEvent(`home frase ${showPhrase ? "mostrar" : "ocultar"}`);
  }, [showPhrase]);

  const prevPhraseHeightRef = useRef(phraseHeight);
  useEffect(() => {
    const prev = prevPhraseHeightRef.current;
    if (prev !== phraseHeight) {
      prevPhraseHeightRef.current = phraseHeight;
      if (DIAG_SCROLL) recordDiagEvent(`home phraseHeight ${prev}→${phraseHeight}`);
    }
  }, [phraseHeight]);

  const prevDetentRef = useRef(state.detent);
  useEffect(() => {
    const prev = prevDetentRef.current;
    if (prev !== state.detent) {
      prevDetentRef.current = state.detent;
      if (DIAG_SCROLL) recordDiagEvent(`home detent ${prev}→${state.detent}`);
    }
  }, [state.detent]);

  const cards = homeCardsPlan({
    hasTripCard: Boolean(tripCard) || inJourney,
    hasBackupReminder: Boolean(reminder),
    offerVisible: offlineMap.offerVisible,
    offlineStatus: offlineMap.status.kind,
    measuredHeight: cardHeight,
  });
  const waitingCard = cardPending(cards.showAny, cardKind, measuredKind);
  const small = homeSmallDetent({
    handleHeight,
    cardHeight: cards.effectiveHeight,
    pillHeight,
    insetBottom: insets.bottom,
    margin: space.md,
    fallback: SMALL_FALLBACK,
    journeyMax: journey.smallMax,
  });

  useEffect(() => {
    if (DIAG_SCROLL) recordDiagEvent(`home small=${small}`);
  }, [small]);

  // Item 0 (bloco 20b): as alturas que entram em `small`, no máximo 1 registro por 100 ms.
  const lastMeasuresAt = useRef(0);
  useEffect(() => {
    if (!DIAG_SCROLL) return;
    const at = realNow();
    if (at - lastMeasuresAt.current < 100) return;
    lastMeasuresAt.current = at;
    if (DIAG_SCROLL) recordDiagEvent(
      `home medidas handle=${handleHeight.toFixed(2)} pill=${pillHeight.toFixed(2)} card=${cardHeight.toFixed(2)} pend=${pendingHeight.toFixed(2)} inset=${insets.bottom.toFixed(2)} small=${small.toFixed(2)}`,
    );
  }, [handleHeight, pillHeight, cardHeight, pendingHeight, insets.bottom, small]);

  // Topo da folha, medido pela biblioteca (já com a área segura de cima): o botão "Registrar" sobe e desce com ele.
  // Começa fora da tela até a primeira medida.
  const window = useWindowDimensions();
  const ax = homeAxLayout(window.fontScale);
  const sheetTop = useSharedValue(window.height + 200);
  const fabStyle = useAnimatedStyle(() => ({ transform: [{ translateY: sheetTop.value - REGISTER_BUTTON_HEIGHT - space.md }] }));
  // `snapPoints` só troca de identidade com a gaveta parada: o `small` novo espera o fim do arrasto (E-09 Bloco 20b).
  const [snapSmall, setSnapSmall] = useState(small);
  const containerHeight = containerHeightOf(window.height, insets.top);
  const topAtMedium = window.height - snapHeight("50%", containerHeight);
  const topAtLarge = window.height - snapHeight("90%", containerHeight);
  useEffect(() => {
    if (waitingCard) return;
    const top = sheetTop.value;
    setSnapSmall((prev) => nextSnapSmall(prev, small, top, window.height, [topAtMedium, topAtLarge]));
  }, [small, waitingCard, state.detent, window.height, topAtMedium, topAtLarge, sheetTop]);
  // Com a Jornada a altura muda por toque e por hora, às vezes com a gaveta andando: a recusada é tentada até ela parar.
  useEffect(() => {
    if (journeySeen.current && !cards.showAny) setMeasuredKind(null);
  }, [cards.showAny]);
  const snapStale = journeySeen.current && !waitingCard && Math.abs(snapSmall - small) >= 0.5;
  useEffect(() => {
    if (!snapStale) return;
    const id = setInterval(() => {
      const position = sheetTop.value;
      setSnapSmall((prev) => nextSnapSmall(prev, small, position, window.height, [topAtMedium, topAtLarge]));
    }, SNAP_RETRY_MS);
    return () => clearInterval(id);
  }, [snapStale, small, window.height, topAtMedium, topAtLarge, sheetTop]);
  const snapPoints = useMemo(() => [snapSmall, "50%", "90%"], [snapSmall]);
  const lastSnapPoints = useRef(snapPoints);
  useEffect(() => {
    if (lastSnapPoints.current === snapPoints) return;
    lastSnapPoints.current = snapPoints;
    if (DIAG_SCROLL) recordDiagEvent(`home snapPoints novo small=${snapSmall.toFixed(2)} sheetTop=${sheetTop.value.toFixed(2)}`);
  }, [snapPoints, snapSmall, sheetTop]);
  // FN-8: a frase e "Registros a conferir" aparecem e somem junto com o arrasto, do pequeno ao médio.
  const topAtSmall = window.height - snapSmall;
  const fadeStyle = useAnimatedStyle(() => ({ opacity: homeFadeOpacity(sheetTop.value, topAtSmall, topAtMedium) }));
  // D-577: com a Jornada, a busca só aparece ao puxar (opacidade; a altura não muda). Sem ela, sempre inteira.
  const searchStyle = useAnimatedStyle(() => ({ opacity: inJourney ? homeFadeOpacity(sheetTop.value, topAtSmall, topAtMedium) : 1 }));
  // FN-15: a altura encolhe pelo mesmo progresso da opacidade; no pequeno chega a zero antes do desmonte.
  const phraseClipStyle = useAnimatedStyle(() => ({
    height: homeFadeHeight(homeFadeProgress(sheetTop.value, topAtSmall, topAtMedium), phraseHeight),
  }));
  const pendingClipStyle = useAnimatedStyle(() => ({
    height: homeFadeHeight(homeFadeProgress(sheetTop.value, topAtSmall, topAtMedium), pendingHeight),
  }));
  // Com folha empilhada por cima, a de baixo sai da leitura do VoiceOver.
  const covered = state.stack.length > 1;
  const pill = useRef<View>(null);
  const diagBoxRef = useRef<View>(null);
  const wasCovered = useRef(false);
  // D-141: o detent da abertura a frio é decidido uma vez, quando os recentes chegam (leitura local, curta). Até lá a
  // folha não é montada, para não abrir pequena e saltar para o médio; depois, fica onde o Rick a deixou.
  const [startIndex, setStartIndex] = useState<number | null>(null);
  useEffect(() => {
    if (startIndex === null && recent.status === "ready") {
      const detent = initialDetent(recent.ids.length);
      setStartIndex(detent);
      dispatch({ type: "setDetent", detent });
    }
  }, [startIndex, recent.status, recent.ids.length, dispatch]);
  // O recolher por toque fora não é um encaixe por gesto: sem háptico (D-145, 4.5 §2.6).
  const skipHaptic = useRef(false);

  // Ao fechar a Busca (a base volta a ser a do topo), o foco do VoiceOver volta para a pílula que a abriu.
  useEffect(() => {
    if (wasCovered.current && !covered && pill.current) AccessibilityInfo.sendAccessibilityEvent(pill.current, "focus");
    wasCovered.current = covered;
  }, [covered]);

  const onChange = useCallback(
    (index: number) => {
      if (DIAG_SCROLL) recordDiagEvent(`home onChange idx=${index}`);
      if (index < 0) return;
      // `selectionAsync` só quando o gesto encaixa num detent diferente (4.5 §2.6); a primeira leitura (abrir o app) não conta.
      const silent = skipHaptic.current;
      skipHaptic.current = false;
      if (!silent && lastIndex.current !== null && lastIndex.current !== index) void Haptics.selectionAsync();
      lastIndex.current = index;
      dispatch({ type: "setDetent", detent: detentFromIndex(index) });
    },
    [dispatch],
  );

  const onAnimate = useCallback((fromIndex: number, toIndex: number) => {
    if (DIAG_SCROLL) recordDiagEvent(`home anim ${fromIndex}→${toIndex}`);
  }, []);

  // Identidade estável: um `handleComponent` novo a cada troca de detent remonta o handle no fim do gesto.
  const onHandleHeight = useCallback((measured: number) => setHandleHeight((prev) => nextPhraseHeight(prev, measured)), []);
  const Handle = useCallback(() => <HomeHandle onHeight={onHandleHeight} />, [onHandleHeight]);

  // D-145, D-180: fundo transparente que só captura toque com a folha no grande (índice 2). No médio (1) e no pequeno (0),
  // o fundo desaparece (pointerEvents="none"), deixando o mapa livre para arrastar, zoom e giro (D-180).
  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={2}
        disappearsOnIndex={1}
        // Opacidade 1 e fundo transparente: a vista com opacidade 0 não recebe toque no iOS (D-145, bloco 4).
        opacity={1}
        style={[props.style, { backgroundColor: "transparent" }]}
        pressBehavior={0}
        onPress={() => {
          skipHaptic.current = true;
        }}
        accessible={false}
        accessibilityRole={null}
        accessibilityLabel={null}
        accessibilityHint={null}
      />
    ),
    [],
  );

  // Altura da lista: a da folha aberta menos handle, cartão, frase e pílula; igual em todos os detents.
  const scrollAreaHeight = Math.max(
    80,
    Math.round(
      (detentMetrics(snapPoints, containerHeightOf(window.height, insets.top), handleHeight)[0]?.scrollAreaHeight ?? 0) -
        pillHeight -
        cards.effectiveHeight -
        phraseHeight -
        space.md,
    ),
  );

  // Diagnóstico da pilha da Início (P0-1, S-315)
  useEffect(() => {
    if (!DIAG_SCROLL) return;
    if (DIAG_SCROLL) recordDiagEvent("home montou");
    return () => {
      if (DIAG_SCROLL) recordDiagEvent("home desmontou");
    };
  }, []);

  useEffect(() => {
    if (DIAG_SCROLL) recordDiagEvent(`home inicio idx=${startIndex ?? "nulo"} recent=${recent.status}`);
  }, [startIndex, recent.status]);

  const diagCoveredRef = useRef(covered);
  useEffect(() => {
    if (!DIAG_SCROLL) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const prev = diagCoveredRef.current;
    if (prev !== covered) {
      diagCoveredRef.current = covered;
      if (DIAG_SCROLL) recordDiagEvent(`home coberta=${covered}`);
      if (prev && !covered) {
        if (DIAG_SCROLL) recordDiagEvent(`home volta pos=${Math.round(sheetTop.get())} idx=${lastIndex.current ?? "nulo"} ini=${startIndex ?? "nulo"}`);
        timer = setTimeout(() => {
          if (DIAG_SCROLL) recordDiagEvent(`home volta600ms pos=${Math.round(sheetTop.get())} idx=${lastIndex.current ?? "nulo"} ini=${startIndex ?? "nulo"}`);
        }, 600);
      }
    }
    return () => {
      clearTimeout(timer);
    };
  }, [covered, sheetTop, startIndex]);

  // Diagnóstico do achado 13 (S-330): o que a Início faz depois de voltar a ficar descoberta; só com `diag`.
  const diagVoltaRef = useRef(covered);
  useEffect(() => {
    if (!DIAG_SCROLL) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (diagVoltaRef.current && !covered) {
      for (const ms of [200, 2000, 5000, 10000, 15000]) {
        timers.push(
          setTimeout(() => {
            diagBoxRef.current?.measureInWindow((x, y, w, h) => {
              if (DIAG_SCROLL) recordDiagEvent(`home volta${ms}ms pos=${Math.round(sheetTop.get())} idx=${lastIndex.current ?? "nulo"} box y=${Math.round(y)} h=${Math.round(h)}`);
            });
          }, ms),
        );
      }
    }
    diagVoltaRef.current = covered;
    return () => {
      timers.forEach(clearTimeout);
    };
  }, [covered, sheetTop]);

  if (startIndex === null) return null;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      accessibilityElementsHidden={covered}
      importantForAccessibility={covered ? "no-hide-descendants" : "auto"}
    >
      <BottomSheet
        ref={sheetRef}
        index={startIndex}
        accessible={false}
        accessibilityRole={null}
        accessibilityLabel={null}
        animateOnMount={false}
        backdropComponent={renderBackdrop}
        snapPoints={snapPoints}
        animatedPosition={sheetTop}
        enableDynamicSizing={false}
        enablePanDownToClose={false}
        topInset={insets.top}
        onChange={onChange}
        onAnimate={onAnimate}
        handleComponent={Handle}
        style={elevation.sheet}
        backgroundStyle={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg }}
      >
        {/* `View` comum, não `BottomSheetView`: ver `StackedSheet` (a lista perde a rolagem e o tamanho). */}
        <View ref={diagBoxRef} style={styles.content} collapsable={false}>
          {cards.showAny ? (
            <View key={cardKind} collapsable={false} onLayout={(e) => {
                const measured = e.nativeEvent.layout.height;
                setCardHeight((prev) => nextPhraseHeight(prev, measured));
                setMeasuredKind(cardKind);
              }} style={styles.card}>
              {journey.card?.phrase ? <JourneyPhrase text={journey.card.phrase} /> : null}
              {journey.card ? (
                <JourneyCard card={journey.card} lineCode={journey.lineCode} lineColor={journey.lineColor} onButton={journey.onButton} />
              ) : null}
              {tripCard ? (
                <TripCard
                  card={tripCard}
                  summary={home ? { etaText: home.etaText, nextLine: home.nextLine } : undefined}
                  onAlight={() => {
                    if (tripCard && home?.alightRow && tripCard.trip) {
                      const tapNow = now();
                      void alight(
                        tripCard,
                        home.alightRow,
                        alightRecordTime({
                          expectedMinute: home.alightRow.minute,
                          nowMinute: serviceMinuteOn(tripCard.trip.serviceDate, tapNow),
                          now: tapNow,
                        }),
                      );
                    } else {
                      dispatch({ type: "push", sheet: { kind: "trip" } });
                    }
                  }}
                  onNotBoarded={() => notBoarded(tripCard)}
                  onDismiss={() => dismiss(tripCard)}
                  onOpenList={() => dispatch({ type: "push", sheet: { kind: "trip" } })}
                />
              ) : null}
              {reminder ? <BackupReminderCard text={reminder} onExport={backup.exportNow} onSnooze={backup.snooze} /> : null}
              {cards.showOffline ? <OfflineMapCard /> : null}
            </View>
          ) : null}
          {isPhraseMounted && phrase ? (
            <>
              <View
                collapsable={false}
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={styles.phraseMeasure}
                onLayout={(e) => {
                  const measured = e.nativeEvent.layout.height;
                  setPhraseHeight((prev) => nextPhraseHeight(prev, measured));
                }}
              >
                <HomePhrase phrase={phrase} lineColor={lineColor} />
              </View>
              <Animated.View
                entering={reduceMotion ? undefined : FadeIn.duration(200)}
                accessibilityElementsHidden={!showPhrase}
                importantForAccessibility={showPhrase ? "auto" : "no-hide-descendants"}
                style={[styles.clip, fadeStyle, phraseHeight > 0 ? phraseClipStyle : null]}
              >
                <HomePhrase phrase={phrase} lineColor={lineColor} />
              </Animated.View>
            </>
          ) : null}
          <View
            collapsable={false}
            style={ax.register === "bar" ? styles.pillWithBar : undefined}
            onLayout={(e) => {
              const measured = e.nativeEvent.layout.height;
              setPillHeight((prev) => nextPhraseHeight(prev, measured));
            }}
          >
            <Animated.View
              style={searchStyle}
              pointerEvents={inJourney && state.detent === 0 ? "none" : "auto"}
              accessibilityElementsHidden={inJourney && state.detent === 0}
              importantForAccessibility={inJourney && state.detent === 0 ? "no-hide-descendants" : "auto"}
            >
              <SearchPill ref={pill} onPress={() => dispatch({ type: "push", sheet: { kind: "search" } })} />
            </Animated.View>
            {ax.register === "bar" ? (
              <RegisterButton
                variant="bar"
                disabled={schedule.status !== "ready"}
                onPress={() => dispatch({ type: "push", sheet: { kind: "board", stopId: null } })}
              />
            ) : null}
          </View>
          {/* Lista com altura fixa (a da folha aberta); ver o registro E-02. No detent pequeno esta parte fica abaixo da
              borda da tela: fora da leitura do VoiceOver até a folha subir. */}
          <View
            collapsable={false}
            style={{ height: scrollAreaHeight, overflow: "hidden" }}
            accessibilityElementsHidden={state.detent === 0}
            importantForAccessibility={state.detent === 0 ? "no-hide-descendants" : "auto"}
          >
            <BottomSheetScrollView
              key={listReady ? "ready" : "loading"}
              contentContainerStyle={{ paddingTop: space.md, paddingBottom: insets.bottom + space.md }}
              showsVerticalScrollIndicator={false}
            >
              {/* Faixa horizontal de atalhos de destino (E-05 §4.3, Item 3.1) ou lista vertical do AX4 em diante (D-398) */}
              {places.status === "ready" ? (() => {
                const isList = ax.shortcuts === "list";
                const items = (
                  <>
                    {places.shortcuts.map((place) => (
                      <Pressable
                        key={place.id}
                        accessibilityRole="button"
                        accessibilityLabel={place.name}
                        onPress={() => void openGotoOrNewOption(dispatch, places, place.id)}
                        style={({ pressed }) => [
                          isList ? styles.shortcutRow : styles.shortcutItem,
                          pressedStyle(pressed),
                        ]}
                      >
                        <View style={[styles.shortcutCircle, { backgroundColor: colors.fill }]}>
                          <PlaceIconGlyph icon={place.icon} color={colors.accent} size={24} />
                        </View>
                        <Text
                          numberOfLines={isList ? undefined : 1}
                          ellipsizeMode={isList ? undefined : "tail"}
                          style={[
                            type.caption,
                            isList ? styles.shortcutRowLabel : styles.shortcutItemLabel,
                            { color: colors.text },
                          ]}
                        >
                          {place.name}
                        </Text>
                      </Pressable>
                    ))}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("home.shortcut.add")}
                      onPress={() => dispatch({ type: "push", sheet: { kind: "place" } })}
                      style={({ pressed }) => [
                        isList ? styles.shortcutRow : styles.shortcutItem,
                        pressedStyle(pressed),
                      ]}
                    >
                      <View style={[styles.shortcutCircle, styles.addShortcutCircle, { borderColor: colors.textSecondary }]}>
                        <PlusGlyph color={colors.textSecondary} />
                      </View>
                      <Text
                        numberOfLines={isList ? undefined : 1}
                        style={[
                          type.caption,
                          isList ? styles.shortcutRowLabel : styles.shortcutItemLabel,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {t("home.shortcut.add")}
                      </Text>
                    </Pressable>
                  </>
                );
                return (
                  <View style={styles.shortcutsContainer}>
                    {isList ? (
                      <View style={styles.shortcutsList}>{items}</View>
                    ) : (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.shortcutsStrip}
                      >
                        {items}
                      </ScrollView>
                    )}
                  </View>
                );
              })() : null}
              {guideCard ? (
                <View style={styles.guideContainer}>
                  <HomeGuideCard
                    kind={guideCard.kind}
                    dismissible={guideCard.dismissible}
                    onAction={() => {
                      if (guideCard.kind === "line") {
                        dispatch({
                          type: "push",
                          sheet: { kind: "lineNew", ...(guideFacts?.lastStop ? { initialStop: guideFacts.lastStop } : {}) },
                        });
                      } else if (guideCard.kind === "register") {
                        if (guideFacts?.lastLineFirstStop) {
                          recent.remember(guideFacts.lastLineFirstStop.id);
                          dispatch({
                            type: "push",
                            sheet: {
                              kind: "stop",
                              stopId: guideFacts.lastLineFirstStop.id,
                              name: guideFacts.lastLineFirstStop.name,
                            },
                          });
                        } else {
                          dispatch({
                            type: "push",
                            sheet: { kind: "board", stopId: null },
                          });
                        }
                      } else if (guideCard.kind === "mobilis") {
                        dispatch({ type: "push", sheet: { kind: "search" } });
                      }
                    }}
                    onDismiss={() => {
                      setGuideDismissed(true);
                      if (db) void dismissHomeGuide(db, now());
                    }}
                  />
                </View>
              ) : null}
              {pendingInfo ? (
                <Animated.View
                  style={[styles.clip, fadeStyle, pendingHeight > 0 ? pendingClipStyle : null]}
                  pointerEvents={state.detent === 0 ? "none" : "auto"}
                  accessibilityElementsHidden={state.detent === 0}
                >
                <View collapsable={false} onLayout={(e) => setPendingHeight(e.nativeEvent.layout.height)}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={pendingInfo.text}
                  onPress={() =>
                    dispatch({
                      type: "push",
                      sheet: pendingInfo.target,
                    })
                  }
                  style={({ pressed }) => [
                    styles.pendingRow,
                    pressedStyle(pressed),
                  ]}
                >
                  <Text style={[type.body, { color: colors.textSecondary }]}>{pendingInfo.text}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 16 }}>→</Text>
                </Pressable>
                </View>
                </Animated.View>
              ) : null}
              <NearbyStops />
              {state.detent === 2 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("home.section.all_records")}
                  onPress={() =>
                    dispatch({
                      type: "push",
                      sheet: { kind: "records" },
                    })
                  }
                  style={({ pressed }) => [
                    styles.allRecordsRow,
                    pressedStyle(pressed),
                  ]}
                >
                  <Text style={[type.body, { color: colors.textSecondary }]}>{t("home.section.all_records")}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 16 }}>→</Text>
                </Pressable>
              ) : null}
              <HiddenBelowSpacer snapPoints={snapPoints} />
            </BottomSheetScrollView>
          </View>
        </View>
      </BottomSheet>
      {/* Botão flutuante (4.1 §4): acima do topo da folha, canto de baixo à direita, em qualquer detent. Depois da folha na
          ordem de desenho, para ficar por cima do fundo transparente do médio e do grande (D-145). */}
      {ax.register === "floating" ? (
        <Animated.View pointerEvents="box-none" style={[styles.fab, fabStyle]}>
          <RegisterButton
            disabled={schedule.status !== "ready"}
            onPress={() => dispatch({ type: "push", sheet: { kind: "board", stopId: null } })}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, paddingHorizontal: space.md },
  card: { paddingBottom: space.md, gap: space.sm },
  clip: { overflow: "hidden" },
  phraseMeasure: {
    position: "absolute",
    left: space.md,
    right: space.md,
    opacity: 0,
  },
  fab: { position: "absolute", top: 0, right: space.md },
  pendingRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: space.xs,
    marginBottom: space.sm,
  },
  allRecordsRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: space.xs,
    marginTop: space.sm,
  },
  shortcutsContainer: {
    marginBottom: space.sm,
  },
  pillWithBar: {
    gap: space.sm,
  },
  guideContainer: {
    marginBottom: space.sm,
  },
  shortcutsStrip: {
    flexDirection: "row",
    gap: space.sm,
    paddingVertical: space.xs,
  },
  shortcutsList: {
    flexDirection: "column",
    gap: space.xs,
    paddingVertical: space.xs,
  },
  shortcutItem: {
    width: 68,
    alignItems: "center",
    gap: 6,
  },
  shortcutRow: {
    minHeight: minTouch,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.xs,
  },
  shortcutItemLabel: {
    fontWeight: "500",
    textAlign: "center",
  },
  shortcutRowLabel: {
    flex: 1,
    fontWeight: "500",
  },
  shortcutCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  addShortcutCircle: {
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
});

/** Handle da folha inicial: o rótulo e o valor acompanham o detent; os ajustes do VoiceOver movem a folha. */
function HomeHandle({ onHeight }: { onHeight: (height: number) => void }) {
  const { state } = useSheets();
  const { snapToIndex } = useBottomSheet();
  return (
    <View collapsable={false} onLayout={(e) => onHeight(e.nativeEvent.layout.height)}>
      <SheetHandle
        kind="adjustable"
        detent={state.detent}
        onIncrement={() => snapToIndex(Math.min(state.detent + 1, LAST_INDEX))}
        onDecrement={() => snapToIndex(Math.max(state.detent - 1, 0))}
      />
    </View>
  );
}
