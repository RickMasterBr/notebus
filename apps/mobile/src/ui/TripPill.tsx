/**
 * A pílula da viagem a bordo (D-391, D-412, D-457; ideia 308; desenho da Jornada §1.1 e §1.2, só no estado a bordo):
 * expandida, uma cápsula de 250 × 52 com o selo da linha, "A bordo", a paragem com a hora e a seta; recolhida, uma
 * bolinha de 56 com o selo e um anel em quartos com o progresso da viagem. As duas abrem a Tela de viagem no toque.
 *
 * Entra subindo 12 pt em `motion.normal` (como o `dropIn` do TripCard, ao contrário) e sai esmaecendo em `motion.fast`;
 * com "Reduzir movimento" só esmaece (4.5 §2.5). Arrastar 40 pt para o lado recolhe (à direita, expandida) ou expande
 * (à esquerda, bolinha): a distância é decidida em `pillDragOutcome`, no módulo puro.
 *
 * O anel é feito em quartos, com Views e sem dependência nova (regra 6a): um anel contínuo pediria `react-native-svg`.
 */
import { createContext, useContext } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, FadeIn, FadeOut, runOnJS, withTiming } from "react-native-reanimated";
import type { PillView } from "../data/journeyPillView";
import { t } from "../i18n";
import { useReduceMotion } from "../sheets/useReduceMotion";
import { elevation, minTouch, motion, radius, space, type, useTheme } from "../theme";
import { axAt, stackedAt } from "./componentRules";
import { ChevronRightGlyph } from "./Glyphs";
import { LineBadge } from "./LineBadge";
import { pressedStyle } from "./pressed";

/** A altura que a pílula ocupa, para o conteúdo da tela não ficar por baixo dela (C6). */
export const TripPillInsetContext = createContext(0);

/** A altura reservada pela pílula no fim do conteúdo da tela; 0 quando ela não aparece. */
export function useTripPillInset(): number {
  return useContext(TripPillInsetContext);
}

/**
 * Largura da cápsula expandida (250 pt), no máximo a janela menos duas margens (`space.md` de cada lado).
 * O `Math.min` é feito no componente: aqui fica o desenho do documento.
 */
const PILL_WIDTH = 250;
/** Altura mínima da cápsula expandida (52 pt). */
const PILL_MIN_HEIGHT = 52;
/** Bolinha recolhida: 56 pt, o alvo mínimo de toque (44, 4.4 §5.12) mais 12 (achado 4 da S-323: com 44 o selo encostava no anel). */
export const PILL_BUBBLE = minTouch + 12;
/** Espessura do anel da bolinha. */
const RING_WIDTH = 3;
/** Quanto a pílula sobe ao entrar. */
const RISE = 12;

/** Entrada: sobe 12 pt e aparece, em `motion.normal` (o `dropIn` do TripCard, invertido). */
function riseIn() {
  "worklet";
  const timing = { duration: motion.normal, easing: Easing.out(Easing.ease) };
  return {
    initialValues: { opacity: 0, transform: [{ translateY: RISE }] },
    animations: { opacity: withTiming(1, timing), transform: [{ translateY: withTiming(0, timing) }] },
  };
}

export function TripPill({
  view,
  onPress,
  onDrag,
}: {
  view: PillView;
  onPress: () => void;
  onDrag: (translationX: number) => void;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const { fontScale, width } = useWindowDimensions();
  const stacked = stackedAt(fontScale);
  const ax = axAt(fontScale);
  const lineColor = view.line?.color ?? colors.accent;

  // O arrasto só vale no eixo horizontal: a rolagem por baixo continua a dela.
  const pan = Gesture.Pan()
    .activeOffsetX([-15, 15])
    .failOffsetY([-10, 10])
    .onEnd((event) => {
      runOnJS(onDrag)(event.translationX);
    });

  // "Abre a viagem" só quando é isso que o toque faz.
  const hint = view.target === "home" ? undefined : t("trip_pill.a11y.hint");
  const label = (
    <>
      {view.line ? <LineBadge code={view.line.code} color={view.line.color} /> : null}
      <View style={styles.titles}>
        <Text numberOfLines={view.wrap ? (stacked ? 3 : 2) : 1} style={[type.bodyStrong, { color: colors.text }]}>
          {view.line1}
        </Text>
        {view.line2 ? (
          <Text numberOfLines={stacked ? 2 : 1} style={[type.caption, { color: colors.textSecondary }]}>
            {view.line2}
          </Text>
        ) : null}
      </View>
      <ChevronRightGlyph color={colors.tripAccent} />
    </>
  );

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        key={view.mode}
        entering={reduceMotion ? FadeIn.duration(motion.normal) : riseIn}
        exiting={FadeOut.duration(motion.fast)}
      >
        {view.mode === "expanded" ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={view.a11y}
            accessibilityHint={hint}
            onPress={onPress}
            style={({ pressed }) => [
              styles.pill,
              ax && styles.pillAx,
              {
                width: Math.min(PILL_WIDTH, width - 2 * space.md),
                backgroundColor: colors.trip,
              },
              pressedStyle(pressed),
            ]}
          >
            {label}
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={view.a11y}
            accessibilityHint={hint}
            onPress={onPress}
            style={({ pressed }) => [
              styles.bubble,
              { backgroundColor: colors.trip },
              pressedStyle(pressed),
            ]}
          >
            <View
              pointerEvents="none"
              style={[
                styles.ring,
                { borderColor: colors.divider },
                { borderTopColor: ringSide(view.quarters, 0, lineColor, colors.divider) },
                { borderRightColor: ringSide(view.quarters, 1, lineColor, colors.divider) },
                { borderBottomColor: ringSide(view.quarters, 2, lineColor, colors.divider) },
                { borderLeftColor: ringSide(view.quarters, 3, lineColor, colors.divider) },
              ]}
            />
            {view.line ? <LineBadge code={view.line.code} color={view.line.color} /> : null}
          </Pressable>
        )}
      </Animated.View>
    </GestureDetector>
  );
}

/** O lado do anel: na cor da linha até aos quartos já feitos, neutro depois. */
function ringSide(quarters: number, side: number, lineColor: string, neutral: string): string {
  return side < quarters ? lineColor : neutral;
}

const styles = StyleSheet.create({
  // Cápsula expandida (250 × 52): fundo `trip`, raio total, elevação de cartão.
  pill: {
    minHeight: PILL_MIN_HEIGHT,
    borderRadius: radius.full,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    ...elevation.card,
  },
  // Com fonte de acessibilidade o selo vai acima do texto, em vez de espremer a linha.
  pillAx: {
    flexDirection: "column",
    alignItems: "flex-start",
  },
  titles: {
    flex: 1,
    gap: 2,
  },
  // Bolinha recolhida (56 × 56), com o selo no meio.
  bubble: {
    width: PILL_BUBBLE,
    height: PILL_BUBBLE,
    borderRadius: PILL_BUBBLE / 2,
    alignItems: "center",
    justifyContent: "center",
    ...elevation.card,
  },
  // O anel: um círculo de 56 com 3 de borda, girado -45° para o preenchimento começar no alto e seguir para a direita.
  ring: {
    position: "absolute",
    width: PILL_BUBBLE,
    height: PILL_BUBBLE,
    borderRadius: PILL_BUBBLE / 2,
    borderWidth: RING_WIDTH,
    transform: [{ rotate: "-45deg" }],
  },
});
