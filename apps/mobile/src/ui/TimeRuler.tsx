/**
 * A Régua (D-565, D-568, D-569, D-577; desenho em `referencias/ux/S-344-regua-cartao-v1.svg`, com o selo da linha no fim da
 * barra cheia). Só `View` e `Text`, sem `onLayout`: a largura chega por prop e a altura depende só do tamanho do texto.
 * O VoiceOver lê o cartão inteiro (`JourneyCardView.a11y`), por isso aqui dentro nada é lido à parte.
 */
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { TimeRulerView } from "../data/timeRuler";
import { DOT, rulerLayout } from "../data/timeRulerLayout";
import { space, type, useTheme } from "../theme";
import { LineBadge } from "./LineBadge";
import { shouldStackTripButtons } from "./stackFontScale";

const TRACK = 32;
const BAR = 18;
/** Caixa onde o selo da linha se centra, qualquer que seja o número. */
const BADGE_BOX = 80;

export function TimeRuler({ ruler, lineColor, width }: { ruler: TimeRulerView; lineColor: string; width: number }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = shouldStackTripButtons(fontScale);
  const at = rulerLayout(ruler, width, fontScale);
  const track = Math.round(TRACK * Math.max(1, fontScale));
  const line = Math.ceil(17 * Math.max(1, fontScale));
  const barTop = Math.round((track - BAR) / 2);
  const noteColor = ruler.note === null || ruler.note.kind === "slack" || ruler.note.kind === "passing" || ruler.note.kind === "table_now" ? colors.tripAccent : colors.warning;
  const gray = colors.textSecondary;

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{ width }}>
      {stacked ? (
        <View style={styles.stackedLabels}>
          <Text style={[type.caption, { color: colors.tripAccent }]}>{ruler.barLabel}</Text>
          {ruler.tailLabel ? <Text style={[type.caption, { color: colors.tripText2 }]}>{ruler.tailLabel}</Text> : null}
        </View>
      ) : (
        <View style={{ height: line }}>
          <Text numberOfLines={1} style={[type.caption, styles.label, styles.center, at.barLabel, { color: colors.tripAccent }]}>{ruler.barLabel}</Text>
          {ruler.tailLabel && at.tailLabel ? (
            <Text numberOfLines={1} style={[type.caption, styles.label, at.tailLabel, { color: colors.tripText2 }]}>{ruler.tailLabel}</Text>
          ) : null}
        </View>
      )}
      <View style={{ height: track }}>
        <View style={[styles.axis, { top: track / 2 - 1, width, backgroundColor: colors.grab }]} />
        {at.path ? <View style={[styles.path, at.path, { top: track / 2 - 1.5, backgroundColor: colors.text }]} /> : null}
        <View
          style={[
            styles.bar,
            at.bar,
            { top: barTop },
            ruler.outline ? { borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.trip } : { backgroundColor: colors.accent },
          ]}
        />
        {at.grayBar ? <View style={[styles.bar, at.grayBar, { top: barTop, backgroundColor: gray }]} /> : null}
        {at.dashes.map((dash) => (
          <View key={dash.left} style={[styles.bar, { left: dash.left, width: dash.width, top: barTop, backgroundColor: dash.gray ? gray : colors.accent }]} />
        ))}
        <View style={[styles.badge, { left: at.badge - BADGE_BOX / 2, height: track }]}>
          <LineBadge code={ruler.lineCode} color={lineColor} />
        </View>
        <View
          style={[
            styles.dot,
            { left: at.you - DOT / 2, top: at.youLow ? track - DOT / 2 : track / 2 - DOT / 2, backgroundColor: colors.text, borderColor: colors.trip },
          ]}
        />
      </View>
      {stacked ? (
        <Text style={[type.label, styles.stackedNote, { color: noteColor }]}>{ruler.note?.text ?? ruler.youLabel}</Text>
      ) : (
        <View style={[styles.below, { height: line }]}>
          <Text numberOfLines={1} style={[type.caption, styles.label, styles.center, at.youLabel, { color: colors.text }]}>{ruler.youLabel}</Text>
          {ruler.note && at.note ? (
            <Text
              numberOfLines={1}
              style={[type.label, styles.label, { left: at.note.left, width: at.note.width, textAlign: at.note.side === "left" ? "right" : "left", color: noteColor }]}
            >
              {ruler.note.text}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { position: "absolute", top: 0 },
  center: { textAlign: "center" },
  stackedLabels: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: space.sm },
  axis: { position: "absolute", left: 0, height: 2 },
  path: { position: "absolute", height: 3 },
  bar: { position: "absolute", height: BAR },
  badge: { position: "absolute", width: BADGE_BOX, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2 },
  below: { marginTop: DOT / 2 },
  stackedNote: { marginTop: DOT / 2 },
});
