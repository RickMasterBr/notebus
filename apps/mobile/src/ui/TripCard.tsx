/**
 * Cartão "Em viagem" (4.5 §2.4 D-042 e §2.5; canvas `Main.dc.html`; plano E-03 §4; D-073, D-075): fundo de destaque,
 * selo da linha, "Em viagem → {destino}", "embarcou 08:12 · Arrabalde da Ponte", a chegada prevista à direita, "Desci aqui"
 * em botão cheio e, ao lado, "Não embarquei" e "Dispensar" em texto (os dois com o mesmo estilo; Q-83, textos provisórios).
 *
 * Puxar o cartão para cima (ou tocar nele) abre a Tela de viagem (`onOpenList`, só leitura).
 * Com `summary` (D-413, D-393): a hora à direita é a da descida escolhida e, sem escolha, uma linha diz a próxima
 * paragem; sem a prop, o cartão fica como antes (a chegada do `card.eta`).
 * Sem viagem conhecida (registro sem passagem e sem candidato): sem "→ destino", sem chegada e sem "Desci aqui" (a lista
 * da descida sairia vazia); "Não embarquei" e "Dispensar" continuam.
 * Desce 12 px e aparece em 250 ms; com "Reduzir movimento", só esmaece (4.5 §2.5).
 */
import { useEffect } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated, { Easing, FadeIn, withTiming } from "react-native-reanimated";
import type { TripCardModel } from "../data/rideView";
import { t } from "../i18n";
import { motion, radius, space, type, useTheme } from "../theme";
import { useReduceMotion } from "../sheets/useReduceMotion";
import { LineBadge } from "./LineBadge";
import { shouldStackTripButtons } from "./stackFontScale";
import { afterCardChange } from "./cardTaps";
import { pressedStyle } from "./pressed";

const DROP = 12;

/** Entrada do canvas (`nb-drop`): desce 12 px e aparece, 250 ms. */
function dropIn() {
  "worklet";
  const timing = { duration: motion.normal, easing: Easing.out(Easing.ease) };
  return {
    initialValues: { opacity: 0, transform: [{ translateY: -DROP }] },
    animations: { opacity: withTiming(1, timing), transform: [{ translateY: withTiming(0, timing) }] },
  };
}

export function TripCard({
  card,
  summary,
  onAlight,
  onNotBoarded,
  onDismiss,
  onOpenList,
}: {
  card: TripCardModel;
  /** O resumo do `tripCardHome`: a hora da descida escolhida e a próxima paragem (D-413). */
  summary?: { etaText: string | null; nextLine: string | null };
  onAlight: () => void;
  onNotBoarded: () => void;
  onDismiss: () => void;
  onOpenList: () => void;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const stacked = shouldStackTripButtons(useWindowDimensions().fontScale);
  const canList = !card.unmatched && card.trip !== null;

  const title = card.unmatched
    ? t("trip_card.unmatched")
    : card.destination
      ? t("home.trip.title", { destination: card.destination })
      : t("home.trip.title_no_destination");
  // D-050: o cartão é anunciado ao aparecer. `accessibilityLiveRegion` só vale no Android; no iPhone é este aviso falado.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(title);
  }, [title]);
  const subtitle = t("home.trip.subtitle", { time: card.boardedTime, stop_name: card.stopName });
  const eta = summary
    ? summary.etaText
    : card.eta
      ? `${card.eta.approximate ? "~" : ""}${card.eta.time}`
      : null;
  const nextText = card.unmatched ? card.unmatchedNext : null;
  const summaryNext = summary?.nextLine ?? null;
  const headLabel = [title, nextText, summaryNext, subtitle, eta ? t("home.trip.eta.a11y", { time: eta }) : null].filter(Boolean).join(", ");

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      entering={reduceMotion ? FadeIn.duration(motion.normal) : dropIn}
      style={[styles.card, { backgroundColor: colors.trip }]}
    >
      <Pressable
        accessibilityRole={canList ? "button" : "text"}
        accessibilityLabel={headLabel}
        accessibilityHint={canList ? t("home.trip.a11y.open_trip") : undefined}
        disabled={!canList}
        hitSlop={{ top: 4, bottom: 4 }}
        onPress={canList ? onOpenList : undefined}
        style={({ pressed }) => [styles.head, pressedStyle(pressed, !canList)]}
      >
        {card.line ? <LineBadge code={card.line.code} color={card.line.color} /> : null}
        <View style={styles.titles}>
          <Text style={[type.bodyStrong, { color: colors.text }]}>{title}</Text>
          {card.unmatched && card.unmatchedNext ? (
            <Text style={[type.caption, styles.num, { color: colors.tripText2 }]}>{card.unmatchedNext}</Text>
          ) : null}
          {summaryNext ? (
            <Text style={[type.caption, styles.num, { color: colors.tripText2 }]}>{summaryNext}</Text>
          ) : null}
          <Text style={[type.caption, styles.num, { color: colors.tripText2 }]}>{subtitle}</Text>
        </View>
        {eta ? <Text style={[styles.eta, { color: colors.text }]}>{eta}</Text> : null}
      </Pressable>
      <View style={[styles.actions, stacked && styles.actionsStacked]}>
        {card.trip && !card.unmatched ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => afterCardChange(onAlight)}
            style={({ pressed }) => [styles.alight, stacked && styles.alightStacked, { backgroundColor: colors.accent }, pressedStyle(pressed)]}
          >
            <Text style={[type.bodyStrong, { color: colors.onAccent }]}>{t("home.trip.alight_button")}</Text>
          </Pressable>
        ) : (
          <View style={styles.spacer} />
        )}
        <TextAction label={t("home.trip.not_boarded_button")} color={colors.tripAccent} onPress={onNotBoarded} />
        <TextAction label={t("home.trip.dismiss_button")} color={colors.tripAccent} onPress={onDismiss} />
      </View>
    </Animated.View>
  );
}

/**
 * Lembrete de backup (D-088, plano E-03 §5.5): aviso discreto na folha inicial, abaixo do cartão "Em viagem". Sem
 * componente visual novo: a moldura e as ações em texto são as deste cartão, com o fundo neutro `fill` em vez do
 * destaque `trip` (o lembrete não compete com a viagem). "Exportar agora" abre o fluxo de exportar; "Agora não" esconde
 * por 2 dias. Nunca vira notificação.
 */
export function BackupReminderCard({ text, onExport, onSnooze }: { text: string; onExport: () => void; onSnooze: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.fill }]}>
      <Text style={[type.body, { color: colors.text }]}>{text}</Text>
      <View style={styles.actions}>
        <View style={styles.spacer} />
        <TextAction label={t("home.backup_reminder.export")} color={colors.accent} onPress={onExport} />
        <TextAction label={t("home.backup_reminder.snooze")} color={colors.textSecondary} onPress={onSnooze} />
      </View>
    </View>
  );
}

function TextAction({ label, color, onPress }: { label: string; color: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => afterCardChange(onPress)}
      style={({ pressed }) => [styles.textAction, pressedStyle(pressed)]}
    >
      <Text style={[type.subtitle, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Canvas: fundo `trip`, raio 14, padding 12 14, 12 de intervalo; botões de 44 px.
  card: { borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 14, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  titles: { flex: 1, gap: 2 },
  eta: { fontSize: 20, fontWeight: "700", fontVariant: ["tabular-nums"] },
  num: { fontVariant: ["tabular-nums"] },
  actions: { flexDirection: "row", alignItems: "center", gap: space.sm },
  alight: { flex: 1, minHeight: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  actionsStacked: { flexDirection: "column", alignItems: "stretch" },
  alightStacked: { flex: 0 },
  spacer: { flex: 1 },
  textAction: { minHeight: 44, paddingHorizontal: 10, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
