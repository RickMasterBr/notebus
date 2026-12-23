/**
 * A frase e o cartão da Jornada (D-564 a D-569, D-577). Todo texto, número e botão vem pronto de `journeyCard`
 * (`data/journeyView.ts`): aqui só se desenha, e serve a qualquer momento da Jornada, no Início e na tela cheia.
 * A altura não muda com o encaixe da gaveta nem com o minuto: a frase reserva sempre duas linhas e a Régua tem altura fixa.
 */
import { useEffect } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import type { FullRuler } from "../data/journeyFullRuler";
import type { JourneyStopsView } from "../data/journeyStops";
import type { JourneyButton, JourneyButtonId, JourneyCardView } from "../data/journeyView";
import { buttonPlaces } from "../data/tapGuard";
import { t } from "../i18n";
import { minTouch, motion, radius, space, type, useTheme } from "../theme";
import { DoorToDoorBar, LegRows } from "./DoorToDoorBar";
import { LineBadge } from "./LineBadge";
import { RulerDetails } from "./RulerDetails";
import { StopLine, StopRows } from "./StopLine";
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
  stops = null,
  full = false,
  fullRuler = null,
  covered = false,
}: {
  card: JourneyCardView;
  /** `null` = sem selo no título. */
  lineCode: string | null;
  lineColor: string;
  onButton: (id: JourneyButtonId) => void;
  /** Tocar no cartão (`cardTarget`); sem a prop, como na tela cheia, o cartão não é um botão. */
  onOpen?: () => void;
  /** A bordo: a linha de paragens (no Início) ou as quatro linhas (na tela cheia). */
  stops?: JourneyStopsView | null;
  /** A tela cheia: as quatro linhas, os detalhes da Régua, "Não embarquei" e "Dispensar". */
  full?: boolean;
  fullRuler?: FullRuler | null;
  /** O cartão do Início com uma tela ou folha por cima. */
  covered?: boolean;
}) {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = shouldStackTripButtons(fontScale);
  const inner = width - 2 * space.md - 2 * PAD;
  const drawn = fontScale < AX_FONT_SCALE;
  const ruler = fullRuler?.ruler ?? card.ruler;

  // D-050: a mudança de momento é falada uma vez; a do minuto, não. Quem fala é o cartão do Início, que fica por baixo da tela cheia.
  useEffect(() => {
    if (!full) AccessibilityInfo.announceForAccessibility([card.title, card.phrase].filter(Boolean).join(". "));
  }, [card.moment]);

  // Na "A pé" o toque mostra o mapa: não há texto de dica para isso, e o rótulo do cartão basta.
  const hint = card.moment === "done" ? t("journey.done.hint") : card.moment === "to_place" ? undefined : t("journey.card.hint");
  const action = (button: JourneyButton) => <ActionButton key={button.id} button={button} onPress={() => onButton(button.id)} />;
  useCardHold(buttonPlaces(card, full && stops ? stops.collapsed : null), covered);
  const head = (
    <>
      <View style={styles.titleRow}>
        {lineCode !== null ? <LineBadge code={lineCode} color={lineColor} /> : null}
        {card.title !== null ? <Text style={[type.bodyStrong, styles.grow, { color: colors.tripAccent }]}>{card.title}</Text> : null}
      </View>
      {card.summary ? (
        <DoorToDoorBar summary={card.summary} width={inner} />
      ) : card.big !== null || card.lines.length > 0 ? (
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
      {ruler && drawn ? <TimeRuler ruler={ruler} lineColor={lineColor} width={inner} /> : null}
      {fullRuler ? <RulerDetails full={fullRuler} width={inner} marks={drawn} /> : null}
      {stops && !full && drawn ? <StopLine stops={stops} lineCode={lineCode} lineColor={lineColor} width={inner} /> : null}
    </>
  );

  return (
    <Animated.View entering={FadeIn.duration(motion.normal)} style={[styles.card, { backgroundColor: colors.trip }]}>
      {onOpen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={card.a11y}
          accessibilityHint={hint}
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
      {stops && full ? <StopRows rows={stops.collapsed} lineColor={lineColor} onMore={() => guarded(() => onButton("choose_alight"))} /> : null}
      {card.summary && full ? <LegRows legs={card.summary.legs} /> : null}
      <View style={styles.actions}>
        {card.buttons.filter((button) => button.primary).map(action)}
        <View style={styles.others}>{card.buttons.filter((button) => !button.primary).map(action)}</View>
      </View>
      {full && card.fullOnly.length > 0 ? (
        <View style={styles.others}>
          {card.fullOnly.map((button) => (
            <ActionButton key={button.id} button={button} small onPress={() => onButton(button.id)} />
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}

function ActionButton({ button, onPress, small = false }: { button: JourneyButton; onPress: () => void; small?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={button.a11y}
      onPress={() => guarded(onPress)}
      style={({ pressed }) => [styles.button, button.primary && [styles.primary, { backgroundColor: colors.accent }], pressedStyle(pressed)]}
    >
      <Text style={button.primary ? [type.bodyStrong, { color: colors.onAccent }] : [small ? type.caption : type.subtitle, { color: small ? colors.tripText2 : colors.tripAccent }]}>{button.label}</Text>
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
