/**
 * As paragens a bordo (D-570, D-571, D-576), só para olhar: `StopLine` é a linha do cartão, do embarque à descida, com o selo
 * da linha na posição provável; `StopRows` são as quatro linhas da tela cheia, que nunca se expandem ("mais N paragens" abre a
 * gaveta "Descer em"). Sem `onLayout`: a largura chega por prop.
 */
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { JourneyStopsView, StopLineRow } from "../data/journeyStops";
import { stopLineLayout } from "../data/stopLineLayout";
import { minTouch, space, type, useTheme } from "../theme";
import { ChevronRightGlyph } from "./Glyphs";
import { LineBadge } from "./LineBadge";
import { pressedStyle } from "./pressed";

const TRACK = 32;
const RAIL = 4;
const DOT = 8;
const ALIGHT_DOT = 16;
/** Caixa onde o selo da linha se centra, qualquer que seja o número. */
const BADGE_BOX = 80;
const COLUMN = 20;

/** O VoiceOver lê o cartão inteiro (`JourneyCardView.a11y`), por isso aqui dentro nada é lido à parte. */
export function StopLine({ stops, lineCode, lineColor, width }: { stops: JourneyStopsView; lineCode: string | null; lineColor: string; width: number }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const at = stopLineLayout(stops, width);
  const track = Math.round(TRACK * Math.max(1, fontScale));
  const centered = (size: number) => ({ width: size, height: size, borderRadius: size / 2, top: Math.round((track - size) / 2) });

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{ width, height: track }}>
      <View style={[styles.rail, { left: at.board, width: at.end - at.board, top: (track - RAIL) / 2, backgroundColor: colors.grab }]} />
      <View style={[styles.rail, { left: at.board, width: Math.max(0, at.badge - at.board), top: (track - RAIL) / 2, backgroundColor: colors.tripAccent }]} />
      <View style={[styles.dot, centered(DOT), { left: at.board - DOT / 2, backgroundColor: colors.tripAccent, borderColor: colors.tripAccent }]} />
      {at.dots.map((dot) => {
        const size = dot.isAlight ? ALIGHT_DOT : DOT;
        return (
          <View
            key={dot.x}
            style={[
              styles.dot,
              centered(size),
              {
                left: dot.x - size / 2,
                borderWidth: dot.isAlight ? 4 : 2,
                borderColor: dot.isAlight ? colors.accent : dot.passed ? colors.tripAccent : colors.grab,
                backgroundColor: dot.passed ? colors.tripAccent : colors.trip,
              },
            ]}
          />
        );
      })}
      {lineCode !== null ? (
        <View style={[styles.badge, { left: at.badge - BADGE_BOX / 2, height: track }]}>
          <LineBadge code={lineCode} color={lineColor} />
        </View>
      ) : null}
    </View>
  );
}

export function StopRows({ rows, lineColor, onMore }: { rows: readonly StopLineRow[]; lineColor: string; onMore: () => void }) {
  const { colors } = useTheme();
  return (
    <View>
      {rows.map((row, i) => {
        const strong = row.kind === "alight";
        const body = (
          <>
            <View style={styles.column}>
              {i > 0 ? <View style={[styles.railUp, { backgroundColor: lineColor }]} /> : null}
              {i < rows.length - 1 ? <View style={[styles.railDown, { backgroundColor: lineColor }]} /> : null}
              {row.kind === "more" ? null : (
                <View style={[styles.rowDot, { borderColor: strong ? colors.accent : lineColor, backgroundColor: strong ? colors.accent : colors.trip }]} />
              )}
            </View>
            <Text style={[strong ? type.bodyStrong : type.body, styles.name, { color: row.kind === "more" ? colors.tripAccent : colors.text }]}>{row.text}</Text>
            {row.time !== null ? <Text style={[type.timeMd, { color: colors.text }]}>{row.time}</Text> : <ChevronRightGlyph color={colors.tripAccent} />}
          </>
        );
        return row.kind === "more" ? (
          <Pressable key={row.kind} accessibilityRole="button" accessibilityLabel={row.a11y} onPress={onMore} style={({ pressed }) => [styles.row, pressedStyle(pressed)]}>
            {body}
          </Pressable>
        ) : (
          <View key={row.kind} accessible accessibilityRole="text" accessibilityLabel={row.a11y} style={styles.row}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  rail: { position: "absolute", height: RAIL, borderRadius: RAIL / 2 },
  dot: { position: "absolute", borderWidth: 2 },
  badge: { position: "absolute", width: BADGE_BOX, alignItems: "center", justifyContent: "center" },
  row: { minHeight: minTouch, flexDirection: "row", alignItems: "center", gap: space.sm },
  column: { width: COLUMN, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
  railUp: { position: "absolute", top: 0, bottom: "50%", width: RAIL },
  railDown: { position: "absolute", top: "50%", bottom: 0, width: RAIL },
  rowDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3 },
  name: { flex: 1 },
});
