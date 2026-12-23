/**
 * A frase e o cartão da Jornada (D-564 a D-569, D-577). Todo texto, número e botão vem pronto de `journeyCard`
 * (`data/journeyView.ts`): aqui só se desenha, e serve a qualquer momento da Jornada, no Início e na tela cheia.
 * A altura não muda com o encaixe da gaveta nem com o minuto: a frase reserva sempre duas linhas e a Régua tem altura fixa.
 */
import { useEffect } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import type { JourneyButton, JourneyButtonId, JourneyCardView } from "../data/journeyView";
import { t } from "../i18n";
import { minTouch, motion, radius, space, type, useTheme } from "../theme";
import { LineBadge } from "./LineBadge";
import { TimeRuler } from "./TimeRuler";
import { pressedStyle } from "./pressed";
import { AX_FONT_SCALE, shouldStackTripButtons } from "./stackFontScale";
import { guarded, useCardHold } from "./cardTaps";

const PAD = 14;
/** A frase e o número grande param de crescer aqui: maiores, empurrariam os botões para fora da gaveta aberta. */
const BIG_TEXT_MAX = 1.5; // provisório

/** A frase do momento, em cima do cartão, no lugar da saudação. Com letra grande não é cortada: o número está no fim dela. */
export function JourneyPhrase({ text }: { text: string }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={[styles.phrase, { minHeight: Math.ceil(2 * type.phrase.lineHeight * Math.min(fontScale, BIG_TEXT_MAX)) }]}>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={BIG_TEXT_MAX}
        numberOfLines={shouldStackTripButtons(fontScale) ? undefined : 2}
        style={[type.phrase, { color: colors.text }]}
      >
        {text}
      </Text>
    </View>
  );
}

export function JourneyCard({
  card,
  lineCode,
  lineColor,
  onButton,
  onOpen,
}: {
  card: JourneyCardView;
  /** `null` = sem selo no título. */
  lineCode: string | null;
  lineColor: string;
  onButton: (id: JourneyButtonId) => void;
  /** Tocar no cartão; sem a prop, o cartão não é um botão (a tela cheia chega no `v1-e4-12`). */
  onOpen?: () => void;
}) {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = shouldStackTripButtons(fontScale);

  // D-050: a mudança de momento é falada uma vez; a do minuto, não.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility([card.title, card.phrase].filter(Boolean).join(". "));
  }, [card.moment]);

  const action = (button: JourneyButton) => <ActionButton key={button.id} button={button} onPress={() => onButton(button.id)} />;
  useCardHold(card.moment);
  const head = (
    <>
      <View style={styles.titleRow}>
        {lineCode !== null ? <LineBadge code={lineCode} color={lineColor} /> : null}
        {card.title !== null ? <Text style={[type.bodyStrong, styles.grow, { color: colors.tripAccent }]}>{card.title}</Text> : null}
      </View>
      {card.big !== null || card.lines.length > 0 ? (
        <View style={stacked ? styles.bigStacked : styles.bigRow}>
          {card.big !== null ? <Text maxFontSizeMultiplier={BIG_TEXT_MAX} style={[type.timeLg, { color: colors.text }]}>{card.big}</Text> : null}
          <View style={[styles.lines, stacked ? null : styles.grow]}>
            {card.lines.map((line) => (
              <Text key={line} style={[type.caption, styles.num, { color: colors.tripText2 }]}>
                {line}
              </Text>
            ))}
          </View>
        </View>
      ) : null}
      {/* Do AX4 em diante a Régua não cabe com os nomes: fica o texto, e o VoiceOver lê as horas dela no cartão. */}
      {card.ruler && fontScale < AX_FONT_SCALE ? <TimeRuler ruler={card.ruler} lineColor={lineColor} width={width - 2 * space.md - 2 * PAD} /> : null}
    </>
  );

  return (
    <Animated.View entering={FadeIn.duration(motion.normal)} style={[styles.card, { backgroundColor: colors.trip }]}>
      {onOpen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={card.a11y}
          accessibilityHint={t("journey.card.hint")}
          onPress={() => guarded(onOpen)}
          style={({ pressed }) => [styles.head, pressedStyle(pressed)]}
        >
          {head}
        </Pressable>
      ) : (
        <View accessible accessibilityRole="text" accessibilityLabel={card.a11y} style={styles.head}>
          {head}
        </View>
      )}
      <View style={styles.actions}>
        {card.buttons.filter((button) => button.primary).map(action)}
        <View style={styles.others}>{card.buttons.filter((button) => !button.primary).map(action)}</View>
      </View>
    </Animated.View>
  );
}

function ActionButton({ button, onPress }: { button: JourneyButton; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={button.a11y}
      onPress={() => guarded(onPress)}
      style={({ pressed }) => [styles.button, button.primary && [styles.primary, { backgroundColor: colors.accent }], pressedStyle(pressed)]}
    >
      <Text style={button.primary ? [type.bodyStrong, { color: colors.onAccent }] : [type.subtitle, { color: colors.tripAccent }]}>{button.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  phrase: { justifyContent: "flex-end" },
  card: { borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: PAD, gap: space.sm },
  head: { gap: space.sm },
  titleRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  grow: { flex: 1 },
  bigRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  bigStacked: { gap: 2 },
  lines: { gap: 2 },
  num: { fontVariant: ["tabular-nums"] },
  // O principal ocupa o que sobra da linha; se os outros não couberem ao lado, descem juntos.
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.xs },
  others: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.xs },
  button: { minHeight: minTouch, paddingHorizontal: space.sm, borderRadius: minTouch / 2, alignItems: "center", justifyContent: "center" },
  primary: { flexGrow: 1, paddingHorizontal: 12 },
});
