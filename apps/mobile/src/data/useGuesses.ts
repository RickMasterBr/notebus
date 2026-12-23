/** Os palpites na árvore de telas (D-563): lê, calcula a conferência e o placar, grava a resposta e mostra o aviso com Desfazer. */
import { useCallback, useEffect, useMemo, useState } from "react";
import { lisbonWallClock } from "@notebus/domain";
import { inArray } from "drizzle-orm";
import { type GuessRow, onGuesses } from "./autoTripGuesses";
import { type AnswerResult, type GuessAnswer, type StopChoice, answerGuess, otherStops, undoAnswer } from "./guessAnswers";
import { type GuessChoice, type GuessReview, type PendingGuess, reviewGuesses } from "./guessReview";
import { useNow } from "./NowProvider";
import { useRegistro } from "./RegistroProvider";
import { useSchedule } from "./ScheduleProvider";
import { clockText } from "./stopCard";
import { useToast } from "./ToastProvider";
import { selectLive } from "../db/query";
import { shadowGuess } from "../db/schema";
import { getSharedDb } from "../db/sharedDb";
import { type MessageKey, t } from "../i18n";

export interface GuessesValue {
  /** `null` enquanto os horários, os registros ou os palpites não carregaram. */
  review: GuessReview | null;
  busy: boolean;
  answer: (guess: PendingGuess, given: GuessAnswer) => Promise<void>;
  otherStops: (choice: GuessChoice) => StopChoice[] | null;
}

function doneToast(guess: PendingGuess, given: GuessAnswer, { outcome, minutes }: AnswerResult): { title: string; body: string } {
  if (given.answer === "no") return { title: t("auto_trip.toast.wrong"), body: t("auto_trip.toast.wrong_body") };
  if (outcome !== "recorded") {
    const body: MessageKey = outcome === "already" ? "auto_trip.toast.already" : "auto_trip.toast.no_ride";
    return { title: t("auto_trip.toast.checked"), body: t(body) };
  }
  const time = clockText(lisbonWallClock(given.choice.at).minute);
  const stop_name = given.answer === "other_stop" ? (given.stop?.name ?? "") : given.choice.stopName;
  return guess.kind === "board"
    ? { title: t("toast.board.title"), body: t("toast.board.body", { line: given.choice.line, stop_name, time }) }
    : { title: t("toast.alight.title"), body: t("toast.alight.body", { stop_name, time, minutes: minutes ?? 0 }) };
}

export function useGuesses(): GuessesValue {
  const { status, observations, rides, exclusive, refresh } = useRegistro();
  const schedule = useSchedule();
  const data = schedule.status === "ready" ? schedule.data : null;
  const now = useNow();
  const toast = useToast();
  const [rows, setRows] = useState<GuessRow[] | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    const db = getSharedDb();
    if (!db) return;
    try {
      setRows(await selectLive(db, shadowGuess, inArray(shadowGuess.transition, ["board", "alight"])));
    } catch (error) {
      console.warn("[viagem automática] ler palpites", error);
    }
  }, []);
  // `observations` muda ao importar um backup, e ele também traz palpites.
  useEffect(() => {
    void reload();
    return onGuesses(() => void reload());
  }, [reload, observations]);

  const review = useMemo(() => (data && rows && status === "ready" ? reviewGuesses(rows, observations, data) : null), [data, rows, status, observations]);

  const answer = async (guess: PendingGuess, given: GuessAnswer): Promise<void> => {
    const db = getSharedDb();
    if (!db || !data || busy) return;
    const failed = (retry: () => void) =>
      toast.show({ title: t("toast.save_failed.title"), body: t("toast.save_failed.body"), kind: "error", haptic: "error", action: { label: t("toast.action.retry"), run: retry } });
    const undo = async (result: AnswerResult): Promise<void> => {
      try {
        await exclusive(() => undoAnswer(db, result.token, now()));
        toast.show({ title: t("auto_trip.toast.undone"), body: t("auto_trip.toast.undone_body") });
      } catch {
        failed(() => void undo(result));
      }
      await reload();
      void refresh();
    };
    const attempt = async (): Promise<void> => {
      setBusy(true);
      try {
        const result = await exclusive(() => answerGuess(db, data, guess, given, now()));
        if (result) {
          toast.show({ ...doneToast(guess, given, result), haptic: "success", action: { label: t("toast.action.undo"), run: () => void undo(result) } });
          void refresh();
        }
        await reload();
      } catch {
        failed(() => void attempt());
      } finally {
        setBusy(false);
      }
    };
    await attempt();
  };

  return { review, busy, answer, otherStops: (choice) => (data ? otherStops(rides, observations, data, choice) : null) };
}
