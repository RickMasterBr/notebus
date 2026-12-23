/**
 * O que a tela cheia acrescenta à Régua (D-574): os registros deste ônibus como pontinhos, a marca da tabela, a hora de agora e
 * as horas escritas. Fica logo abaixo da `TimeRuler`, no mesmo eixo. Sem `onLayout`: a largura chega por prop.
 */
import { StyleSheet, Text, View } from "react-native";
import type { FullRuler } from "../data/journeyFullRuler";
import { t } from "../i18n";
import { space, type, useTheme } from "../theme";

const TRACK = 16;
const DOT = 6;
const TICK = 3;

export function RulerDetails({ full, width, marks }: { full: FullRuler; width: number; marks: boolean }) {
  const { colors } = useTheme();
  const extra = full.ruler.full;
  if (!extra) return null;
  const x = (at: number, size: number): number => Math.round(at * width - size / 2);
  const legend: { key: string; color: string; round: boolean; text: string }[] = [
    { key: "table", color: colors.tripAccent, round: false, text: t("trip.table", { time: full.tableText }) },
    ...(full.nowText !== null ? [{ key: "now", color: colors.text, round: false, text: `${t("common.now")} ${full.nowText}` }] : []),
    ...(extra.records.length > 0 ? [{ key: "records", color: colors.textSecondary, round: true, text: t("sheet_records.title") }] : []),
  ];
  const mark = (round: boolean, color: string) => [round ? styles.dot : styles.tick, { backgroundColor: color }];

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={styles.box}>
      {marks ? (
        <View style={{ width, height: TRACK }}>
          {extra.records.map((at, i) => (
            <View key={`${i}-${at}`} style={[styles.at, ...mark(true, colors.textSecondary), { left: x(at, DOT), top: (TRACK - DOT) / 2 }]} />
          ))}
          <View style={[styles.at, ...mark(false, colors.tripAccent), { left: x(extra.table, TICK) }]} />
          {full.nowText !== null ? <View style={[styles.at, ...mark(false, colors.text), { left: x(extra.now, TICK) }]} /> : null}
        </View>
      ) : null}
      <View style={styles.legend}>
        {legend.map((item) => (
          <View key={item.key} style={styles.item}>
            {marks ? <View style={mark(item.round, item.color)} /> : null}
            <Text style={[type.caption, styles.num, { color: colors.tripText2 }]}>{item.text}</Text>
          </View>
        ))}
      </View>
      <Text style={[type.caption, styles.num, { color: colors.text }]}>{extra.hours}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.xs },
  at: { position: "absolute" },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  tick: { width: TICK, height: TRACK, borderRadius: TICK / 2 },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: space.md, rowGap: space.xs },
  item: { flexDirection: "row", alignItems: "center", gap: space.xs },
  num: { fontVariant: ["tabular-nums"] },
});
