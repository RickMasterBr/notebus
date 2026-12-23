/**
 * A gaveta "Descer em" (D-576, D-557, D-558): em cima a descida de agora; embaixo todas as paragens com as horas, aberta na
 * atual, com as que já passaram acima. Tocar numa paragem só escolhe e fecha; "Ainda não sei" limpa e fecha. Nada aqui grava a
 * descida: quem grava é o "Desci aqui".
 *
 * É um `Modal` do react-native, como o Roteiro, e não uma folha: aberta da tela cheia, uma folha ficaria por baixo dela.
 * A lista é um `ScrollView` comum (poucas dezenas de linhas), sem a biblioteca de folhas.
 */
import { useCallback, useMemo, useRef } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import type { AlightRow } from "../data/rideView";
import { useStopIndex } from "../data/StopIndexProvider";
import { t } from "../i18n";
import { minTouch, radius, space, type, useTheme } from "../theme";
import { CrossGlyph } from "../ui/Glyphs";
import { TripStopRow } from "../ui/TripStopRow";
import { pressedStyle } from "../ui/pressed";
import { DIAG_SCROLL, recordDiagEvent } from "./diagScroll";

export interface AlightChoiceProps {
  visible: boolean;
  rows: readonly AlightRow[];
  /** A descida escolhida; `null` sem escolha: nenhuma paragem aparece marcada (D-558). */
  position: number | null;
  /** A linha em que a gaveta abre. */
  openAt: number | null;
  lineColor: string;
  onChoose: (position: number | null) => void;
  onClose: () => void;
}

export function AlightChoiceModal(props: AlightChoiceProps) {
  return (
    <Modal visible={props.visible} animationType="slide" presentationStyle="pageSheet" allowSwipeDismissal onRequestClose={props.onClose}>
      <SafeAreaProvider>
        <AlightChoice {...props} />
      </SafeAreaProvider>
    </Modal>
  );
}

const shown = (row: AlightRow): string => (row.approximate ? `~${row.time}` : row.time);

/** O `Modal` fechado não desenha os filhos: cada abertura começa do zero, na descida atual. */
function AlightChoice({ rows, position, openAt, lineColor, onChoose, onClose }: AlightChoiceProps) {
  const { colors } = useTheme();
  const index = useStopIndex();
  const externalIds = useMemo(() => new Map(index.status === "ready" ? index.stops.map((s) => [s.id, s.externalId] as const) : []), [index]);
  const current = rows.find((r) => r.position === position) ?? null;

  // Abre na descida atual, uma vez só: quando a altura da linha dela e a da lista já são conhecidas.
  const target = useRef(openAt);
  const list = useRef<ScrollView>(null);
  const rowY = useRef<number | null>(null);
  const ready = useRef(false);
  const scrollToTarget = useCallback(() => {
    if (target.current === null || rowY.current === null || !ready.current) return;
    target.current = null;
    list.current?.scrollTo({ y: Math.max(0, rowY.current - 2 * minTouch), animated: false });
    if (DIAG_SCROLL) recordDiagEvent(`descer em abriu y=${Math.round(rowY.current)} linhas=${rows.length}`);
  }, [rows.length]);

  const choose = (next: number | null) => {
    onChoose(next);
    onClose();
  };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[type.title, styles.grow, { color: colors.text }]}>
          {t("journey.drawer.title")}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t("common.close")} onPress={onClose} style={({ pressed }) => [styles.close, pressedStyle(pressed)]}>
          <View style={[styles.closeCircle, { backgroundColor: colors.fill }]}>
            <CrossGlyph color={colors.textSecondary} />
          </View>
        </Pressable>
      </View>
      {current ? (
        <View
          accessible
          accessibilityLabel={`${current.name}, ${current.time}, ${t("journey.drawer.current")}`}
          style={[styles.current, { backgroundColor: colors.trip }]}
        >
          <View style={styles.grow}>
            <Text style={[type.bodyStrong, { color: colors.text }]}>{current.name}</Text>
            <Text style={[type.caption, { color: colors.tripText2 }]}>{t("journey.drawer.current")}</Text>
          </View>
          <Text style={[type.timeMd, { color: colors.text }]}>{shown(current)}</Text>
        </View>
      ) : null}
      <ScrollView
        ref={list}
        style={styles.grow}
        contentContainerStyle={styles.list}
        onContentSizeChange={() => {
          ready.current = true;
          scrollToTarget();
        }}
      >
        {rows.length === 0 ? <Text style={[type.body, { color: colors.textSecondary }]}>{t("sheet_alight.no_stops")}</Text> : null}
        {rows.map((row, i) => {
          const passLabel = row.number ? t("sheet_alight.pass_ordinal", { ordinal: `${row.number}ª` }) : null;
          const extId = externalIds.get(row.stopId) ?? null;
          return (
            <View
              key={row.position}
              collapsable={false}
              onLayout={(e) => {
                const y = e.nativeEvent.layout.y;
                if (row.position !== target.current) return;
                rowY.current = y;
                scrollToTarget();
              }}
            >
              <TripStopRow
                name={row.name}
                time={row.time}
                approximate={row.approximate}
                passLabel={passLabel}
                externalId={extId}
                lineColor={lineColor}
                highlighted={row.position === position}
                isFirst={i === 0}
                isLast={i === rows.length - 1}
                accessibilityLabel={[row.name, passLabel, row.time, extId, row.position === position ? t("journey.drawer.current") : null].filter(Boolean).join(", ")}
                onPress={() => choose(row.position)}
              />
            </View>
          );
        })}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("journey.drawer.unknown")}
        onPress={() => choose(null)}
        style={({ pressed }) => [styles.unknown, { borderTopColor: colors.divider }, pressedStyle(pressed)]}
      >
        <Text style={[type.bodyStrong, { color: colors.accent }]}>{t("journey.drawer.unknown")}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grow: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.sm },
  close: { minWidth: minTouch, minHeight: minTouch, alignItems: "center", justifyContent: "center" },
  closeCircle: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  current: { flexDirection: "row", alignItems: "center", gap: space.sm, marginHorizontal: space.md, marginBottom: space.sm, padding: space.md, borderRadius: radius.md },
  list: { paddingHorizontal: space.md, paddingBottom: space.md },
  unknown: { minHeight: 52, alignItems: "center", justifyContent: "center", borderTopWidth: StyleSheet.hairlineWidth },
});
