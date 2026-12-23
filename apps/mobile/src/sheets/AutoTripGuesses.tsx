/**
 * Os palpites para conferir e o placar (D-563), na tela "Viagem automática", abaixo das posições. Só mostra e repassa o toque:
 * a conta está em `guessReview.ts` e a gravação em `guessAnswers.ts`.
 */
import { useState } from "react";
import { lisbonWallClock, readyToEnable } from "@notebus/domain";
import { StyleSheet, Text, View } from "react-native";
import type { GuessChoice, PendingGuess } from "../data/guessReview";
import { BOARD_GOAL } from "../data/guessReview";
import type { GuessesValue } from "../data/useGuesses";
import { useNow } from "../data/NowProvider";
import { formatDayHeader } from "../data/recordsList";
import { clockText } from "../data/stopCard";
import { t } from "../i18n";
import { radius, space, type, useTheme } from "../theme";
import { type ChoiceOption, ChoiceSheetBody } from "../ui/ChoiceSheetBody";
import { GroupedList, GroupedRow } from "../ui/GroupedList";

/** Quantos cartões de uma vez; os outros entram conforme você responde. */
const SHOWN = 5;

export function AutoTripGuesses({ guesses }: { guesses: GuessesValue }) {
  const { colors } = useTheme();
  const { review } = guesses;
  if (!review) return null;
  const shown = review.pending.slice(0, SHOWN);
  const more = review.pending.length - shown.length + review.waiting;
  const { board, alight } = review;
  const numbers = (s: typeof board) => t("auto_trip.score.detail", { right: s.agree, off: s.wrongStop + s.late, wrong: s.phantom });
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[type.title, { color: colors.text }]}>{t("auto_trip.guesses.title")}</Text>
      {shown.length === 0 ? <Text style={[type.body, { color: colors.textSecondary }]}>{t("auto_trip.guesses.none")}</Text> : null}
      {shown.map((g) => <GuessCard key={g.id} guess={g} guesses={guesses} />)}
      {more > 0 ? <Text style={[type.caption, { color: colors.textSecondary }]}>{t("auto_trip.guesses.more", { n: more })}</Text> : null}
      <GroupedList title={t("auto_trip.score.title")} footer={readyToEnable(board, BOARD_GOAL, 0) ? t("auto_trip.score.full") : undefined}>
        <GroupedRow title={t("auto_trip.score.board", { n: board.n, goal: BOARD_GOAL })} detail={numbers(board)} />
        <GroupedRow title={t("auto_trip.score.alight", { n: alight.n })} detail={numbers(alight)} isLast />
      </GroupedList>
    </View>
  );
}

function GuessCard({ guess, guesses }: { guess: PendingGuess; guesses: GuessesValue }) {
  const { colors } = useTheme();
  const now = useNow();
  const [picking, setPicking] = useState<GuessChoice | null>(null);
  const { kind, choices } = guess;
  const first = choices[0]!;
  const single = choices.length === 1;
  const clock = lisbonWallClock(guess.at);
  const when = { day: formatDayHeader(clock.date, lisbonWallClock(now()).date), time: clockText(clock.minute), stop: first.stopName };

  const stops = picking ? guesses.otherStops(picking) : null;
  if (picking && stops) {
    return (
      <GroupedList title={t("auto_trip.guess.which_stop")}>
        {stops.map((stop) => (
          <GroupedRow key={stop.position} title={stop.name} onPress={guesses.busy ? undefined : () => void guesses.answer(guess, { answer: "other_stop", choice: picking, stop })} />
        ))}
        <GroupedRow title={t("common.back")} onPress={() => setPicking(null)} isLast />
      </GroupedList>
    );
  }

  const options: ChoiceOption[] = [
    ...choices.map((c, i): ChoiceOption => ({ id: `yes:${i}`, label: single ? t("auto_trip.guess.yes") : t("auto_trip.guess.yes_line", { line: c.line }), tone: "primary" })),
    ...(kind === "alight" && single ? [{ id: "other", label: t("auto_trip.guess.other_stop"), tone: "plain" } as const] : []),
    { id: "no", label: t("auto_trip.guess.no"), tone: "danger" },
  ];
  const select = (id: string) => {
    if (id === "no") return void guesses.answer(guess, { answer: "no" });
    if (id !== "other") return void guesses.answer(guess, { answer: "yes", choice: choices[Number(id.slice(4))]! });
    // Sem viagem no caderno não há paragens para mostrar: vale só a resposta.
    if (guesses.otherStops(first) === null) return void guesses.answer(guess, { answer: "other_stop", choice: first, stop: null });
    setPicking(first);
  };
  const lines = choices.map((c) => c.line).join(t("auto_trip.guess.or"));
  return (
    <View style={[styles.card, { borderColor: colors.divider, backgroundColor: colors.surface }]}>
      <ChoiceSheetBody
        title={single ? t(kind === "board" ? "auto_trip.guess.board" : "auto_trip.guess.alight", { line: lines }) : t(kind === "board" ? "auto_trip.guess.board_which" : "auto_trip.guess.alight_which", { lines })}
        subtitle={t("auto_trip.guess.when", when)}
        options={options}
        onSelect={select}
        busy={guesses.busy}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  card: { borderWidth: 1, borderRadius: radius.md, padding: space.md },
});
