/**
 * O porta a porta da Concluída (D-573, D-574): `DoorToDoorBar` é o resumo do cartão (o total, a barra dividida em a pé, esperando
 * e no ônibus, os minutos de cada parte e a diferença para a tabela); `LegRows` são os trechos da tela cheia, um por linha, com
 * início e fim. Todo texto vem pronto de `journeySummary`. Sem `onLayout`: a largura chega por prop.
 */
import { StyleSheet, Text, View } from "react-native";
import { doorToDoorLayout } from "../data/doorToDoorLayout";
import type { DoorToDoorView, SummaryLeg, SummarySegment } from "../data/journeySummary";
import { minTouch, space, type, useTheme } from "../theme";

const BAR = 14;
const SWATCH = 10;

/** O VoiceOver lê o cartão inteiro (`JourneyCardView.a11y`), por isso aqui dentro nada é lido à parte. */
export function DoorToDoorBar({ summary, width }: { summary: DoorToDoorView; width: number }) {
  const { colors } = useTheme();
  // A cor nunca está sozinha: cada parte tem o texto dela embaixo.
  const paint = (kind: SummarySegment["kind"]) =>
    kind === "wait" ? { borderWidth: 2, borderColor: colors.textSecondary } : { backgroundColor: kind === "bus" ? colors.accent : colors.textSecondary };
  const parts = doorToDoorLayout(summary.segments.map((s) => s.minutes), width);
  // Só o ônibus: o total já diz tudo, e a barra não teria o que dividir.
  const split = summary.segments.length > 1;

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.box}>
      <Text style={[type.title, styles.num, { color: colors.text }]}>{summary.headline}</Text>
      {split ? (
        <>
          <View style={{ width, height: BAR }}>
            {summary.segments.map((segment, i) =>
              segment.minutes > 0 ? <View key={segment.kind} style={[styles.part, parts[i], paint(segment.kind)]} /> : null,
            )}
          </View>
          <View style={styles.legend}>
            {summary.segments.map((segment) => (
              <View key={segment.kind} style={styles.item}>
                <View style={[styles.swatch, paint(segment.kind)]} />
                <Text style={[type.caption, styles.num, { color: colors.tripText2 }]}>{segment.text}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
      {summary.table !== null ? <Text style={[type.caption, styles.num, { color: colors.tripText2 }]}>{summary.table}</Text> : null}
    </View>
  );
}

export function LegRows({ legs }: { legs: readonly SummaryLeg[] }) {
  const { colors } = useTheme();
  return (
    <View>
      {legs.map((leg) => (
        <View key={leg.kind} accessible accessibilityRole="text" accessibilityLabel={`${leg.text}, ${leg.hours}`} style={styles.leg}>
          <Text style={[type.body, styles.legText, { color: colors.text }]}>{leg.text}</Text>
          <Text style={[type.timeMd, { color: colors.text }]}>{leg.hours}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  part: { position: "absolute", top: 0, height: BAR, borderRadius: 4 },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: space.md, rowGap: space.xs },
  item: { flexDirection: "row", alignItems: "center", gap: space.xs },
  swatch: { width: SWATCH, height: SWATCH, borderRadius: 3 },
  leg: { minHeight: minTouch, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.sm },
  legText: { flexGrow: 1 },
  num: { fontVariant: ["tabular-nums"] },
});
