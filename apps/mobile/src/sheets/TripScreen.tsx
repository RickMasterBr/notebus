/**
 * A tela cheia da viagem (D-574, D-576): a frase no título e o cartão do momento, com os mesmos textos e botões do Início, mais
 * os detalhes: antes do ônibus, a Régua com a tabela, o agora, os registros e as horas; a bordo, quatro linhas de paragens que
 * nunca se expandem, "Não embarquei" e "Dispensar". A bordo não rola; só com letra grande a tela rola, para nada ser cortado.
 * A descida se escolhe na gaveta "Descer em". Viagem fora da tabela: o aviso de sempre.
 * Na "A pé" quem ocupa a tela é o mapa do Início (D-577): esta tela fecha e baixa a gaveta. Na Concluída, um trecho por linha.
 */
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { journeyFullRuler } from "../data/journeyFullRuler";
import { useRegistro } from "../data/RegistroProvider";
import { requestWalkFrame } from "../data/walkFrameRequest";
import { useNowTick } from "../data/useNowTick";
import { t } from "../i18n";
import { radius, space, type, useTheme } from "../theme";
import { JourneyCard } from "../ui/JourneyCard";
import { LineBadge } from "../ui/LineBadge";
import { ScreenTopBar } from "../ui/ScreenTopBar";
import { pressedStyle } from "../ui/pressed";
import { shouldStackTripButtons } from "../ui/stackFontScale";
import { AlightChoiceModal } from "./AlightChoiceModal";
import { type StackedDetents, StackedSheet, useCloseSheet } from "./StackedSheet";
import { useSheets } from "./SheetsContext";
import { useHomeJourney } from "./useHomeJourney";
import { useScreenScrollAreaHeight } from "../nav/useScreenScrollAreaHeight";
import { ScreenBottomSpacer } from "../nav/ScreenBottomSpacer";

/** Quanto o "Viagem concluída" fica antes de a tela fechar. */
const DONE_MS = 2000;

const HeightContext = createContext<(height: number) => void>(() => {});
const TitleContext = createContext<string>("");

function TripTopBar({ onClose }: { onClose: () => void }) {
  const setHandleHeight = useContext(HeightContext);
  const title = useContext(TitleContext);
  const close = useCloseSheet();
  return (
    <View collapsable={false} onLayout={(e) => setHandleHeight(e.nativeEvent.layout.height)}>
      <ScreenTopBar
        title={title}
        onBack={onClose ?? close}
      />
    </View>
  );
}

const DETENTS: StackedDetents = { snapPoints: ["95%"], initialIndex: 0, Handle: TripTopBar };

export function TripScreen({ id }: { id: number }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { tripCard: card, status, notBoarded, dismiss, journey: saved, records } = useRegistro();
  const unmatched = card !== null && (card.unmatched || card.trip === null);
  const now = useNowTick();
  const close = useCloseSheet();
  const { collapseHome } = useSheets();

  const [doneText, setDoneText] = useState<string | null>(null);
  const [handleHeight, setHandleHeight] = useState(0);
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (doneTimerRef.current) clearTimeout(doneTimerRef.current);
    };
  }, []);

  // Com o "Vou neste", depois da descida vem a "A pé", no mapa do Início. Uma vez só: o toque e a mudança de momento chegam juntos.
  const leftRef = useRef(false);
  const plan = saved?.plan ?? null;
  const goToMap = useCallback(() => {
    if (leftRef.current) return;
    leftRef.current = true;
    close();
    if (plan === null || plan.destinationLat === null || plan.destinationLon === null) return; // sem mapa a mostrar
    collapseHome();
    requestWalkFrame();
  }, [close, collapseHome, plan]);
  const planned = plan !== null && saved?.rideId != null;

  const handleAlighted = useCallback(
    (text: string) => {
      if (planned) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        goToMap();
        return;
      }
      setDoneText(text);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      doneTimerRef.current = setTimeout(() => close(), DONE_MS);
    },
    [close, planned, goToMap],
  );
  const journey = useHomeJourney(handleAlighted);
  const view = journey.card;
  const { isAlighting } = journey;

  // Sem viagem e sem momento a mostrar (cancelou, perdeu, venceu, dispensou), a tela fecha.
  const empty = card === null && view === null;
  useEffect(() => {
    if (status === "ready" && empty && !doneText && !isAlighting()) close();
  }, [status, empty, doneText, isAlighting, close]);

  const moment = view?.moment ?? null;
  useEffect(() => {
    if (moment === "to_place" && !isAlighting()) goToMap();
  }, [moment, isAlighting, goToMap]);
  const fullRuler = useMemo(
    () => (moment === null ? null : journeyFullRuler({ journey: saved, moment, now, records })),
    [saved, moment, now, records],
  );

  const title = (doneText || unmatched ? null : view?.phrase) ?? t("home.trip.title_no_destination");
  const scrollAreaHeight = useScreenScrollAreaHeight(DETENTS.snapPoints, handleHeight);
  const body = view ? (
    <JourneyCard
      card={view}
      lineCode={journey.lineCode}
      lineColor={journey.lineColor}
      stops={journey.trip?.stops}
      full
      fullRuler={fullRuler}
      onButton={journey.onButton}
    />
  ) : null;

  return (
    <TitleContext.Provider value={title}>
      <HeightContext.Provider value={setHandleHeight}>
        <StackedSheet id={id} detents={DETENTS}>
          <View collapsable={false} style={{ height: scrollAreaHeight, overflow: "hidden" }}>
            {doneText ? (
              <View style={styles.doneContainer}>
                <Text style={[type.title, { color: colors.text, textAlign: "center" }]}>
                  {doneText}
                </Text>
              </View>
            ) : unmatched && card ? (
              <>
                <View style={styles.unmatchedBody}>
                  <View style={styles.unmatchedHead}>
                    {card.line ? <LineBadge code={card.line.code} color={card.line.color} /> : null}
                    <Text style={[type.title, styles.unmatchedTitle, { color: colors.text }]}>
                      {t("trip_card.unmatched")}
                    </Text>
                  </View>
                  <Text style={[type.body, { color: colors.text }]}>
                    {`${card.stopName} · ${card.boardedTime}`}
                  </Text>
                  {card.unmatchedNext ? (
                    <Text style={[type.caption, { color: colors.textSecondary }]}>
                      {card.unmatchedNext}
                    </Text>
                  ) : null}
                </View>
                <View
                  style={[
                    styles.footer,
                    { paddingBottom: insets.bottom + space.sm, backgroundColor: colors.surface },
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("home.trip.not_boarded_button")}
                    onPress={() => notBoarded(card)}
                    style={({ pressed }) => [
                      styles.footerBtnSecondary,
                      pressedStyle(pressed),
                    ]}
                  >
                    <Text style={[type.bodyStrong, { color: colors.accent }]}>
                      {t("home.trip.not_boarded_button")}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("home.trip.dismiss_button")}
                    onPress={() => dismiss(card)}
                    style={({ pressed }) => [
                      styles.footerBtnSecondary,
                      pressedStyle(pressed),
                    ]}
                  >
                    <Text style={[type.bodyStrong, { color: colors.accent }]}>
                      {t("home.trip.dismiss_button")}
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : shouldStackTripButtons(fontScale) ? (
              <BottomSheetScrollView showsVerticalScrollIndicator={false}>
                {body}
                <ScreenBottomSpacer />
              </BottomSheetScrollView>
            ) : (
              body
            )}
          </View>
        </StackedSheet>
        <AlightChoiceModal {...journey.drawer} />
      </HeightContext.Provider>
    </TitleContext.Provider>
  );
}

const styles = StyleSheet.create({
  doneContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: space.xl,
  },
  unmatchedBody: {
    flex: 1,
    padding: space.md,
    gap: space.md,
  },
  unmatchedHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  unmatchedTitle: {
    flex: 1,
  },
  footer: {
    paddingTop: space.sm,
    paddingHorizontal: space.md,
    gap: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "transparent",
  },
  footerBtnSecondary: {
    height: 52,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
});
