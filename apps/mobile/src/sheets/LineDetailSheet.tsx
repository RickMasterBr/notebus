/**
 * TL-11 Detalhe da linha (E-08 Bloco 1c, Item 4).
 * Exibição só de leitura dos percursos e horários-base da linha.
 * Moldura D-150 (altura fixa, BottomSheetScrollView, sem constante nova).
 */
import { BottomSheetScrollView, useBottomSheet } from "@gorhom/bottom-sheet";
import { type DayTypeCode, dayTypeOf, lisbonWallClock } from "@notebus/domain";
import { createContext, memo, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNow } from "../data/NowProvider";
import { useRegistro } from "../data/RegistroProvider";
import { useSchedule } from "../data/ScheduleProvider";
import { lineProfile, lineProfileText } from "../data/lineProfile";
import { baseTimes, controlPositions, officialTag, validFromText } from "../data/networkView";
import {
  type NetworkLineItem,
  type NetworkPatternItem,
  listLines,
  listPatternsOfLine,
} from "../db/networkList";
import { getSharedDb } from "../db/sharedDb";
import { t } from "../i18n";
import { minTouch, radius, space, type, useTheme } from "../theme";
import { Chip } from "../ui/Chip";
import { LineBadge } from "../ui/LineBadge";
import { Skeleton } from "../ui/Skeleton";
import { PILL_BUBBLE } from "../ui/TripPill";
import { hasPlannedJourney } from "../data/journeyPillView";
import { HiddenBelowSpacer } from "./HiddenBelowSpacer";
import { SheetHandle } from "./SheetHandle";
import { useSheets } from "./SheetsContext";
import { type StackedDetents, StackedSheet } from "./StackedSheet";
import { containerHeightOf, detentMetrics } from "./scrollInset";
import type { Detent } from "./stack";
import { pressedStyle } from "../ui/pressed";

const LineDetailContext = createContext<{ detent: Detent; setHandleHeight: (height: number) => void }>({
  detent: 1,
  setHandleHeight: () => {},
});

function LineDetailHandle({ onClose }: { onClose: () => void }) {
  const { detent, setHandleHeight } = useContext(LineDetailContext);
  const { snapToIndex } = useBottomSheet();
  return (
    <View collapsable={false} onLayout={(e) => setHandleHeight(e.nativeEvent.layout.height)}>
      <SheetHandle
        kind="adjustable"
        detent={detent}
        onIncrement={() => snapToIndex(Math.min(detent + 1, 2))}
        onDecrement={() => snapToIndex(Math.max(detent - 1, 0))}
        onClose={onClose}
      />
    </View>
  );
}

const DAY_TYPES: readonly DayTypeCode[] = ["weekday", "saturday", "sunday_holiday"];

export function LineDetailSheet({ id, lineId }: { id: number; lineId: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { dispatch } = useSheets();
  const scheduleState = useSchedule();
  const now = useNow();
  const db = getSharedDb();
  // A bolinha da viagem flutua sobre o canto desta folha: o fim da lista passa por cima dela.
  const { tripCard, journey } = useRegistro();
  const pillInset = tripCard || hasPlannedJourney(journey) ? PILL_BUBBLE + space.sm : 0;

  const [detent, setDetent] = useState<Detent>(1);
  const [handleHeight, setHandleHeight] = useState(0);
  const [loading, setLoading] = useState(true);
  const [line, setLine] = useState<NetworkLineItem | null>(null);
  const [patterns, setPatterns] = useState<NetworkPatternItem[]>([]);

  const snapshot = scheduleState.status === "ready" ? scheduleState.data : null;

  const nowMs = now();
  const todayLisbon = useMemo(() => lisbonWallClock(nowMs).date, [nowMs]);
  const defaultDayType: DayTypeCode = useMemo(() => {
    return snapshot ? dayTypeOf(todayLisbon, snapshot.calendar).dayType : "weekday";
  }, [snapshot, todayLisbon]);

  const [selectedDayType, setSelectedDayType] = useState<DayTypeCode>(defaultDayType);
  const [selectedPatternId, setSelectedPatternId] = useState<string>("");

  const loadData = useCallback(async () => {
    if (!db) return;
    try {
      const [lines, pts] = await Promise.all([
        listLines(db),
        listPatternsOfLine(db, lineId),
      ]);
      const current = lines.find((l) => l.id === lineId) ?? null;
      setLine(current);
      setPatterns(pts);
      if (pts.length > 0 && !selectedPatternId) {
        setSelectedPatternId(pts[0]!.id);
      }
    } catch {
      setLine(null);
    } finally {
      setLoading(false);
    }
  }, [db, lineId, selectedPatternId]);

  useEffect(() => {
    void loadData();
  }, [scheduleState, loadData]);

  const activePatternId = selectedPatternId || (patterns[0]?.id ?? "");

  const onChange = useCallback((index: number) => setDetent(index === 0 ? 0 : index === 1 ? 1 : 2), []);

  const detents = useMemo<StackedDetents>(
    () => ({
      snapPoints: ["25%", "50%", "95%"],
      initialIndex: 1,
      Handle: LineDetailHandle,
      onChange,
      enableContentPanningGesture: false,
      mapFree: true,
    }),
    [onChange],
  );
  const context = useMemo(() => ({ detent, setHandleHeight }), [detent]);

  const scrollAreaHeight = Math.max(
    80,
    Math.round(
      detentMetrics(detents.snapPoints, containerHeightOf(window.height, insets.top), handleHeight)[0]
        ?.scrollAreaHeight ?? 0,
    ),
  );

  const timesResult = useMemo(() => {
    if (!snapshot || !activePatternId) return null;
    return baseTimes({
      snapshot,
      patternId: activePatternId,
      dayType: selectedDayType,
      todayLisbon,
    });
  }, [snapshot, activePatternId, selectedDayType, todayLisbon]);

  const profile = useMemo(
    () => lineProfile({ patterns, snapshot, dayType: selectedDayType, todayLisbon }),
    [patterns, snapshot, selectedDayType, todayLisbon],
  );

  const handleStopPress = useCallback(
    (stopId: string, name: string) => {
      dispatch({ type: "push", sheet: { kind: "stop", stopId, name } });
    },
    [dispatch],
  );

  return (
    <LineDetailContext.Provider value={context}>
      <StackedSheet id={id} detents={detents}>
        <View collapsable={false} style={{ height: scrollAreaHeight, overflow: "hidden" }}>
          {/* Cabeçalho */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              {line ? <LineBadge code={line.code} color={line.color} /> : null}
              <Text
                accessibilityRole="header"
                numberOfLines={1}
                style={[type.title, { color: colors.text, flexShrink: 1 }]}
              >
                {line ? line.name : ""}
              </Text>
              {line && officialTag(line.source) && (
                <View style={[styles.officialTag, { backgroundColor: colors.fill }]}>
                  <Text style={[type.caption, { color: colors.textSecondary }]}>
                    {t("net.official")}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <Skeleton rows={8} variant="rows" />
            </View>
          ) : !line ? (
            <View style={styles.emptyContainer}>
              <Text style={[type.body, { color: colors.textSecondary }]}>
                {t("net.empty.line")}
              </Text>
            </View>
          ) : (
            <BottomSheetScrollView
              contentContainerStyle={[
                styles.scrollContent,
                { paddingBottom: insets.bottom + space.lg + pillInset },
              ]}
              showsVerticalScrollIndicator={false}
            >
              <Text style={[type.caption, { color: colors.textSecondary }]}>{lineProfileText(profile)}</Text>

              {/* Seção Percursos */}
              {patterns.map((pat) => {
                const snapPattern = snapshot?.patterns.find((p) => p.id === pat.id);
                const snapTrips = snapshot?.trips.filter((t) => t.patternId === pat.id) ?? [];
                const cSet = snapPattern
                  ? controlPositions(snapPattern, snapTrips)
                  : new Set<number>();

                const stopsCountText =
                  pat.stops.length === 1
                    ? t("net.pattern.stops_one")
                    : t("net.pattern.stops_other", { n: pat.stops.length });

                return (
                  <View key={pat.id} style={styles.patternSection}>
                    <View style={styles.patternHeader}>
                      <Text
                        accessibilityRole="header"
                        style={[type.title, { color: colors.text }]}
                      >
                        {pat.label}
                      </Text>
                      <View style={styles.patternMetaRow}>
                        {pat.isCircular && (
                          <View style={[styles.metaBadge, { backgroundColor: colors.fill }]}>
                            <Text style={[type.caption, { color: colors.textSecondary }]}>
                              {t("net.pattern.circular")}
                            </Text>
                          </View>
                        )}
                        <Text style={[type.caption, { color: colors.textSecondary }]}>
                          {stopsCountText}
                        </Text>
                      </View>
                    </View>

                    {/* Lista ordenada de paragens */}
                    <View style={styles.stopsList}>
                      {pat.stops.map((stop) => {
                        const isControl =
                          cSet.size > 0 ? cSet.has(stop.position) : stop.isTimepoint;

                        return (
                          <Pressable
                            key={`${pat.id}-${stop.position}`}
                            accessibilityRole="button"
                            accessibilityLabel={t("net.stop.a11y", { name: stop.name })}
                            onPress={() => handleStopPress(stop.stopId, stop.name)}
                            style={({ pressed }) => [styles.stopRow, { borderBottomColor: colors.divider }, pressedStyle(pressed)]}
                          >
                            <Text
                              style={[
                                type.bodyStrong,
                                { color: colors.textSecondary, minWidth: 28 },
                              ]}
                            >
                              {stop.position}
                            </Text>
                            <View style={styles.stopNameRow}>
                              <Text style={[type.body, { color: colors.text, flexShrink: 1 }]}>
                                {stop.name}
                              </Text>
                              {isControl && (
                                <Text style={[type.caption, { color: colors.textSecondary }]}>
                                  {t("net.pattern.control")}
                                </Text>
                              )}
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}

              {/* Seção Horários-base */}
              <View style={styles.timesSection}>
                <Text accessibilityRole="header" style={[type.title, { color: colors.text }]}>
                  {t("net.times.title")}
                </Text>
                {timesResult?.validFrom ? (
                  <Text style={[type.caption, { color: colors.textSecondary }]}>
                    {t("net.times.valid_from", { date: validFromText(timesResult.validFrom) ?? "" })}
                  </Text>
                ) : null}

                {/* Seletor de Tipo de Dia */}
                <View style={styles.chipsRow}>
                  <Chip
                    label={t("settings.day.weekday")}
                    selected={selectedDayType === "weekday"}
                    onPress={() => setSelectedDayType("weekday")}
                  />
                  <Chip
                    label={t("settings.day.saturday")}
                    selected={selectedDayType === "saturday"}
                    onPress={() => setSelectedDayType("saturday")}
                  />
                  <Chip
                    label={t("settings.day.sunday_holiday")}
                    selected={selectedDayType === "sunday_holiday"}
                    onPress={() => setSelectedDayType("sunday_holiday")}
                  />
                </View>

                {/* Seletor de Percurso (se houver mais de 1) */}
                {patterns.length > 1 ? (
                  <View style={styles.chipsRow}>
                    {patterns.map((p) => (
                      <Chip
                        key={p.id}
                        label={p.label}
                        selected={activePatternId === p.id}
                        onPress={() => setSelectedPatternId(p.id)}
                      />
                    ))}
                  </View>
                ) : null}

                {/* Horários em {{stop}} */}
                {timesResult?.stopName ? (
                  <Text style={[type.bodyStrong, { color: colors.text }]}>
                    {t("net.times.at", { stop: timesResult.stopName })}
                  </Text>
                ) : null}

                {/* Lista de horas com quebra de linha */}
                {!timesResult || timesResult.times.length === 0 ? (
                  <Text style={[type.body, { color: colors.textSecondary }]}>
                    {t("net.times.empty")}
                  </Text>
                ) : (
                  <View style={styles.timesWrap}>
                    {timesResult.times.map((hour, idx) => (
                      <View
                        key={`${hour}-${idx}`}
                        style={[styles.timeBadge, { backgroundColor: colors.fill }]}
                      >
                        <Text style={[type.body, { color: colors.text }]}>{hour}</Text>
                      </View>
                    ))}
                  </View>
                )}

                {/* Nota de viagens parciais */}
                {timesResult && timesResult.partialCount > 0 ? (
                  <Text style={[type.caption, { color: colors.textSecondary }]}>
                    {t("net.times.partial_note", { n: timesResult.partialCount })}
                  </Text>
                ) : null}
              </View>
              <HiddenBelowSpacer snapPoints={detents.snapPoints} />
            </BottomSheetScrollView>
          )}
        </View>
      </StackedSheet>
    </LineDetailContext.Provider>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.md,
    marginBottom: space.sm,
  },
  headerLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  scrollContent: {
    paddingHorizontal: space.md,
    gap: space.lg,
  },
  officialTag: {
    paddingHorizontal: space.xs,
    paddingVertical: 2,
    borderRadius: 4,
  },
  loadingContainer: {
    paddingHorizontal: space.md,
    paddingTop: space.sm,
  },
  emptyContainer: {
    paddingHorizontal: space.md,
    paddingTop: space.lg,
    alignItems: "center",
  },
  patternSection: {
    gap: space.xs,
  },
  patternHeader: {
    gap: 4,
    marginBottom: space.xs,
  },
  patternMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  metaBadge: {
    paddingHorizontal: space.xs,
    paddingVertical: 2,
    borderRadius: 4,
  },
  stopsList: {
    borderRadius: radius.md,
    overflow: "hidden",
  },
  stopRow: {
    minHeight: minTouch,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: space.sm,
  },
  stopNameRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.xs,
  },
  timesSection: {
    gap: space.sm,
    paddingTop: space.xs,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  timesWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  timeBadge: {
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
