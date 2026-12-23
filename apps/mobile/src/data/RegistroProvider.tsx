/**
 * O registro na árvore de telas (E-03 bloco 2): lê os registros e as viagens do banco, mantém o cartão "Em viagem" e
 * entrega as ações (embarcar, descer, "Não embarquei", Dispensar) com o toast e o Desfazer de cada uma.
 *
 * O fato é gravado primeiro e o toast sai logo em seguida; a dedução roda depois (`refreshDeductions`) e nunca atrasa o
 * toque (§3.2). Na abertura do app, e depois de cada registro, a fila refaz o que ficou sem dedução. O `ride` que passou
 * do fim do percurso fecha sozinho ao abrir o app, ao voltar do segundo plano e a cada tique do relógio que o app já tem
 * (`useNowTick`); nenhum temporizador novo.
 */
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { type MatchNetwork, type PassageRecord, baseTimeAt, displayCenter, lisbonWallClock } from "@notebus/domain";
import type { BoardChoice } from "./boardChoices";
import { useNow } from "./NowProvider";
import { usePositionStore } from "./PositionProvider";
import { realNow } from "./clock";
import { fixForRecord } from "./recordFix";
import { useSchedule } from "./ScheduleProvider";
import { useToast } from "./ToastProvider";
import {
  type AlightResult,
  type AlightToken,
  type BoardOverResult,
  type BoardOverToken,
  type BoardToken,
  type EditPatch,
  type EditResult,
  type EditToken,
  type ManualResult,
  type ObservationRow,
  type PreviousRideChoice,
  type RideRow,
  createRegistro,
} from "./registro";
import { matchNetworkOf, passageRecords } from "./records";
import { type AlightRow, type TripCardModel, boardingOf, buildTripCard } from "./rideView";
import { clockText } from "./stopCard";
import { useNowTick } from "./useNowTick";
import { arrivedAtPlace, cancelJourney, closeSummary, leaveNow, missedBus, reachedStop, startJourney } from "./journeyActions";
import { reconcileJourneys } from "./journeyFromRides";
import type { JourneyPlan } from "./journeyPlan";
import { type JourneyNow, loadJourney } from "./journeyStore";
import { requestReschedule } from "../notifications/runtime";
import { onPendingIntent, peekPendingIntent, takePendingIntent } from "../notifications/pendingIntent";
import { openRecordSheet, sheetsAvailable } from "../sheets/SheetsContext";
import { t } from "../i18n";

type Db = Parameters<typeof createRegistro>[0];

/** Os toques da Jornada (E4-3). `false` = nada mudou (a Jornada já era outra, ou há viagem aberta). Nenhum grava no caderno. */
export interface JourneyTaps {
  /** "Vou neste". */
  start: (plan: JourneyPlan) => Promise<boolean>;
  /** "Saí agora". */
  leave: () => Promise<boolean>;
  /** "Cheguei ao ponto". */
  reachStop: () => Promise<boolean>;
  /** "Perdi". */
  miss: () => Promise<boolean>;
  /** "Cancelar". */
  cancel: () => Promise<boolean>;
  /** "Cheguei", a pé até o lugar. */
  arrive: () => Promise<boolean>;
  /** "Fechar" da Concluída. */
  close: () => Promise<boolean>;
}

export interface RegistroValue {
  status: "loading" | "ready";
  observations: readonly ObservationRow[];
  rides: readonly RideRow[];
  /** Os registros aceitos, no formato da estatística (`expectedTime`). */
  records: readonly PassageRecord[];
  /** O cartão do `ride` aberto; `null` sem viagem em curso (ou com os horários ainda carregando). */
  tripCard: TripCardModel | null;
  /** A Jornada aberta, ou a última que chegou e não foi fechada; `null` sem nenhuma. */
  journey: JourneyNow | null;
  journeyTaps: JourneyTaps;
  /** Embarque na linha escolhida da folha Registrar. Devolve o `observationId` se o fato foi gravado. */
  board: (stopId: string, choice: BoardChoice) => Promise<string | null>;
  /** Embarque novo com a viagem aberta escolhida (D-403). */
  boardOver: (
    stopId: string,
    choice: BoardChoice,
    previous: ({ rideId: string } & PreviousRideChoice) | null,
    tapAt: number,
  ) => Promise<BoardOverResult | null>;
  /**
   * "Desci aqui" numa paragem da lista. Devolve `true` se a descida foi gravada. `at` é o instante do toque, o mesmo de
   * `alightRecordTime`: a hora gravada igual à do toque é o que diz que a descida foi tocada depois (D-579).
   */
  alight: (
    card: TripCardModel,
    row: AlightRow,
    opts?: { observedAt: number; mode: "live" | "later"; at: number },
  ) => Promise<boolean>;
  /** Descida anotada depois (D-414, D-418). */
  alightLater: (input: {
    rideId: string;
    stopId: string;
    patternId: string;
    position: number;
    observedAt: number;
    mode?: "live" | "later";
    at?: number;
  }) => Promise<AlightResult>;
  undoAlightLater: (token: AlightToken) => Promise<void>;
  notBoarded: (card: TripCardModel) => void;
  dismiss: (card: TripCardModel) => void;
  dismissNoAlight: (rideId: string) => Promise<void>;
  undoDismissNoAlight: (rideId: string) => Promise<void>;
  /** Edição do fato na TL-06 com toast e Desfazer. */
  edit: (id: string, patch: EditPatch) => Promise<EditResult>;
  /** Escolha manual na TL-09 com toast e Desfazer. */
  chooseManual: (id: string, choice: { tripId: string; position: number; serviceDate: string; lineId?: string }) => Promise<ManualResult>;
  /** "Não sei" na TL-09 com toast e Desfazer. */
  dismissReview: (id: string) => Promise<void>;
  /** Apaga o registro na TL-06 com toast e Desfazer. */
  remove: (id: string) => Promise<{ pair: boolean; token: EditToken }>;
  /** Roda `job` na fila das gravações (o backup: importar e o Desfazer, uma transação por vez). */
  exclusive: <T>(job: () => Promise<T>) => Promise<T>;
  /** Recasa os registros das datas em que `changed` é verdadeiro, com a rede já recarregada (E-08: feriado ou exceção nova). */
  rematchWhere: (changed: (serviceDate: string) => boolean, network: MatchNetwork, now: number) => Promise<unknown>;
  /** Relê os registros, refaz a fila de deduções e relê de novo, sem bloquear quem chamou. */
  refresh: () => Promise<void>;
}

const nothing = async () => false;
const RegistroContext = createContext<RegistroValue>({
  status: "loading",
  observations: [],
  rides: [],
  records: [],
  tripCard: null,
  journey: null,
  journeyTaps: { start: nothing, leave: nothing, reachStop: nothing, miss: nothing, cancel: nothing, arrive: nothing, close: nothing },
  board: async () => null,
  boardOver: async () => null,
  alight: nothing,
  alightLater: nothing as any,
  undoAlightLater: nothing as any,
  notBoarded: () => {},
  dismiss: () => {},
  dismissNoAlight: nothing as any,
  undoDismissNoAlight: nothing as any,
  edit: async () => ({ changed: false, rejected: [], token: null }),
  chooseManual: async () => ({ ok: false, problem: "uninitialized" }),
  dismissReview: async () => {},
  remove: async () => ({ pair: false, token: { observations: [], rides: [], createdRideIds: [] } }),
  exclusive: (job) => job(),
  rematchWhere: async () => ({ done: 0, failed: 0 }),
  refresh: async () => {},
});

const hhmm = (at: number) => clockText(lisbonWallClock(at).minute);

export function RegistroProvider({ db, children }: { db: Db; children: ReactNode }) {
  const schedule = useSchedule();
  const now = useNow();
  const instant = useNowTick();
  const toast = useToast();
  const [state, setState] = useState<{ status: "loading" | "ready"; observations: ObservationRow[]; rides: RideRow[] }>({
    status: "loading",
    observations: [],
    rides: [],
  });

  const [journey, setJourney] = useState<JourneyNow | null>(null);
  const journeyRef = useRef(journey);
  journeyRef.current = journey;

  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;
  const nowRef = useRef(now);
  nowRef.current = now;
  const positionStore = usePositionStore();
  const positionRef = useRef(positionStore);
  positionRef.current = positionStore;

  const registro = useMemo(
    () =>
      createRegistro(db, {
        network: () => (scheduleRef.current.status === "ready" ? matchNetworkOf(scheduleRef.current.data) : null),
        snapshot: () => (scheduleRef.current.status === "ready" ? scheduleRef.current.data : null),
      }),
    [db],
  );

  const reload = useCallback(async () => {
    try {
      const loaded = await registro.load();
      setState({ status: "ready", ...loaded });
    } catch {
      setState((cur) => ({ ...cur, status: "ready" }));
    }
  }, [registro]);

  /** A Jornada que as telas leem; sem mudança, fica o mesmo objeto (nada renderiza de novo). */
  const showJourney = useCallback(async () => {
    const next = await loadJourney(db);
    setJourney((cur) => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next));
  }, [db]);

  /** Depois de gravar o fato: mostra o que há, refaz a fila da dedução e mostra de novo. Nada disso bloqueia o toque. */
  // A Jornada acompanha a viagem registrada (E4-1, D-552): uma rodada por vez, nunca derruba o registro.
  const reconcile = useCallback(async () => {
    try {
      await registro.exclusive(() => reconcileJourneys(db, nowRef.current()));
      await showJourney();
    } catch {
      // a próxima rodada refaz
    }
  }, [registro, db, showJourney]);

  const settle = useCallback(async () => {
    requestReschedule(); // o aviso usa o que você registrou (E-06 §3.2); não espera
    try {
      await reload();
      await registro.refreshDeductions(nowRef.current());
      await reconcile();
      requestReschedule(); // a viagem casada agora é conhecida: o aviso dela sai da janela
      await reload();
    } catch {
      // O fato está salvo; a próxima abertura do app refaz a dedução.
    }
  }, [registro, reload, reconcile]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const scheduleReady = schedule.status === "ready";
  // Abertura do app (com os horários prontos): refaz o que ficou sem dedução e fecha a viagem que já passou do fim.
  useEffect(() => {
    if (!scheduleReady) return;
    void (async () => {
      try {
        await registro.refreshDeductions(nowRef.current());
        await registro.expire(nowRef.current());
      } catch {
        // idem
      }
      await reconcile();
      await reload();
    })();
  }, [scheduleReady, registro, reload, reconcile]);

  // "Ajustar" da confirmação do embarque (E-06 §5.3): o registro foi gravado sem o app aberto; recarrega e só então abre a
  // folha (senão ela fecharia, por não achar o registro). O `goto` do toque no corpo é do bloco 3 e fica no intento.
  useEffect(() => {
    const consume = () => {
      const intent = peekPendingIntent();
      if (intent?.kind !== "adjust" || !sheetsAvailable()) return;
      takePendingIntent();
      void settle().then(() => openRecordSheet(intent.observationId));
    };
    consume();
    return onPendingIntent(consume);
  }, [settle]);

  const hasOpenRide = state.rides.some((r) => r.status === "open");
  const expire = useCallback(async () => {
    try {
      if ((await registro.expire(nowRef.current())) > 0) {
        await reconcile();
        await reload();
      }
    } catch {
      // fecha na próxima
    }
  }, [registro, reload, reconcile]);
  // Tique do relógio (o `useNowTick` já existe) e volta do segundo plano.
  useEffect(() => {
    if (scheduleReady && hasOpenRide) void expire();
  }, [instant, scheduleReady, hasOpenRide, expire]);
  // As horas do plano (E4-3): só com "Vou neste" aberto, a cada minuto; a volta do segundo plano já concilia em `settle`.
  const hasOpenPlan = journey !== null && journey.plan !== null && journey.state !== "done";
  useEffect(() => {
    if (scheduleReady && hasOpenPlan) void reconcile();
  }, [instant, scheduleReady, hasOpenPlan, reconcile]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active" && scheduleReady) {
        void expire();
        void settle(); // o embarque gravado pelo botão do aviso, sem o app aberto, aparece e ganha a dedução
      }
    });
    return () => sub.remove();
  }, [scheduleReady, expire, settle]);

  const data = schedule.status === "ready" ? schedule.data : null;
  const records = useMemo(() => (data ? passageRecords(state.observations, data) : []), [data, state.observations]);

  const tripCard = useMemo(() => {
    if (!data) return null;
    const open = state.rides.filter((r) => r.status === "open").sort((a, b) => b.createdAt - a.createdAt)[0];
    const boarding = open ? boardingOf(open, state.observations) : undefined;
    if (!open || !boarding) return null;
    return buildTripCard(open.id, boarding, data, matchNetworkOf(data), records, instant);
  }, [data, state.rides, state.observations, records, instant]);

  // ─── Ações ───────────────────────────────────────────────────────────────

  const failed = useCallback(
    (retry: () => void) =>
      toast.show({
        title: t("toast.save_failed.title"),
        body: t("toast.save_failed.body"),
        kind: "error",
        haptic: "error",
        action: { label: t("toast.action.retry"), run: retry },
      }),
    [toast],
  );

  /** Todo Desfazer termina aqui: a Jornada volta junto com o registro. */
  const undone = useCallback(
    (body: string) => {
      void reconcile();
      toast.show({ title: t("toast.undo_done.title"), body });
    },
    [toast, reconcile],
  );

  const journeyTaps = useMemo<JourneyTaps>(() => {
    const tap = async (run: (at: number) => Promise<boolean>): Promise<boolean> => {
      const at = nowRef.current(); // a hora do toque, não a da vez na fila
      try {
        const changed = await registro.exclusive(() => run(at));
        await showJourney();
        requestReschedule(); // quem já saiu não recebe o aviso; quem cancelou volta a receber
        return changed;
      } catch {
        failed(() => void tap(run));
        return false;
      }
    };
    const own = (run: (journey: JourneyNow, at: number) => Promise<boolean>) => () => {
      const current = journeyRef.current;
      return current ? tap((at) => run(current, at)) : Promise.resolve(false);
    };
    return {
      start: (plan) => tap((at) => startJourney(db, plan, at)),
      leave: own((j, at) => leaveNow(db, j.id, at)),
      reachStop: own((j, at) => (j.plan ? reachedStop(db, j.id, j.plan, at) : Promise.resolve(false))),
      miss: own((j, at) => missedBus(db, j.id, at)),
      cancel: own((j, at) => cancelJourney(db, j.id, at)),
      arrive: own((j, at) => arrivedAtPlace(db, j.id, at)),
      close: own((j, at) => closeSummary(db, j.id, at)),
    };
  }, [registro, db, showJourney, failed]);

  const board = useCallback(
    async (stopId: string, choice: BoardChoice): Promise<string | null> => {
      const at = nowRef.current();
      const gps = fixForRecord(positionRef.current.getFix(), realNow()); // já em memória: nada espera o GPS (D-102)
      const stopName = (scheduleRef.current.status === "ready" ? scheduleRef.current.data.stopNames.get(stopId) : undefined) ?? "";
      const attempt = async (): Promise<string | null> => {
        let token: BoardToken;
        try {
          token = await registro.board({ stopId, lineId: choice.lineId, at, gps });
        } catch {
          failed(() => void attempt());
          return null;
        }
        const time = hhmm(at);
        const observationId = token.observationId;
        toast.show({
          title: t("toast.board.title"),
          body: t("toast.board.body", { line: choice.code, stop_name: stopName, time }),
          haptic: "success",
          action: {
            label: t("toast.action.undo"),
            run: () =>
              void (async () => {
                try {
                  await registro.undoBoard(token, nowRef.current());
                  await reconcile(); // antes de reler: senão o cartão some até a Jornada voltar ao ponto
                  await reload();
                  undone(t("toast.undo_board.body", { time }));
                } catch {
                  failed(() => {});
                }
              })(),
          },
          secondaryAction: {
            label: t("toast.action.adjust"),
            run: () => {
              openRecordSheet(observationId);
            },
          },
        });
        void settle();
        return observationId;
      };
      return attempt();
    },
    [registro, toast, failed, undone, settle, reload],
  );

  const boardOver = useCallback(
    async (
      stopId: string,
      choice: BoardChoice,
      previous: ({ rideId: string } & PreviousRideChoice) | null,
      tapAt: number,
    ): Promise<BoardOverResult | null> => {
      const gps = fixForRecord(positionRef.current.getFix(), realNow());
      const stopName = (scheduleRef.current.status === "ready" ? scheduleRef.current.data.stopNames.get(stopId) : undefined) ?? "";
      const attempt = async (): Promise<BoardOverResult | null> => {
        let result: BoardOverResult;
        try {
          result = await registro.boardOver({ stopId, lineId: choice.lineId, at: tapAt, gps }, previous);
        } catch {
          failed(() => void attempt());
          return null;
        }
        if (!result.ok) {
          return result;
        }
        const time = hhmm(tapAt);
        const token = result.token;
        const observationId = token.observationId;
        let body = t("toast.board.body", { line: choice.code, stop_name: stopName, time });
        if (previous?.choice === "descida") {
          const alightStopName =
            (scheduleRef.current.status === "ready" ? scheduleRef.current.data.stopNames.get(previous.stopId) : undefined) ?? "";
          body = `${body} · ${t("board_over.toast.alighted", { stop_name: alightStopName })}`;
        }
        toast.show({
          title: t("toast.board.title"),
          body,
          haptic: "success",
          action: {
            label: t("toast.action.undo"),
            run: () =>
              void (async () => {
                try {
                  await registro.undoBoardOver(token, nowRef.current());
                  await reconcile();
                  await reload();
                  undone(t("toast.undo_board.body", { time }));
                } catch {
                  failed(() => {});
                }
              })(),
          },
          secondaryAction: {
            label: t("toast.action.adjust"),
            run: () => {
              openRecordSheet(observationId);
            },
          },
        });
        await reload();
        void settle();
        return result;
      };
      return attempt();
    },
    [registro, toast, failed, undone, settle, reload],
  );

  const edit = useCallback(
    async (id: string, patch: EditPatch): Promise<EditResult> => {
      const at = nowRef.current();
      const row = state.observations.find((o) => o.id === id);
      if (!row) throw new Error("registro não encontrado");
      const prevTimeText = hhmm(row.observedAt);
      let result: EditResult;
      try {
        result = await registro.edit(id, patch, at);
      } catch {
        failed(() => void edit(id, patch));
        return { changed: false, rejected: [], token: null };
      }

      if (result.rejected.length > 0) {
        const code = result.rejected[0]!.code;
        let problemText = t("toast.save_failed.body");
        if (code === "before_boarding") problemText = t("sheet_record.problem.before_boarding");
        else if (code === "position_not_after") problemText = t("sheet_record.problem.position_not_after");
        else if (code === "pattern_differs") problemText = t("sheet_record.problem.pattern_differs");
        else if (code === "future") problemText = t("sheet_record.problem.future");
        else if (code === "invalid_interval") problemText = t("sheet_record.problem.invalid_interval");

        const token = result.token;
        toast.show({
          title: t("toast.record_not_saved.title"),
          body: problemText,
          kind: "error",
          haptic: "error",
          action: token
            ? {
                label: t("toast.action.undo"),
                run: () =>
                  void (async () => {
                    try {
                      await registro.restore(token, nowRef.current());
                      await reload();
                      undone(t("toast.undo_record.body", { time: prevTimeText }));
                    } catch {
                      failed(() => {});
                    }
                  })(),
              }
            : undefined,
        });
      } else if (result.changed && result.token) {
        const token = result.token;
        const lineCode =
          scheduleRef.current.status === "ready"
            ? (scheduleRef.current.data.lineInfo.get(row.lineId)?.code ?? row.lineId)
            : row.lineId;
        const stopName =
          scheduleRef.current.status === "ready" ? (scheduleRef.current.data.stopNames.get(row.stopId) ?? "") : "";
        const effectiveAt = patch.observedAt ?? row.observedAt;
        const timeText = hhmm(effectiveAt);

        toast.show({
          title: t("toast.record_changed.title"),
          body: t("toast.record_changed.body", { line: lineCode, stop_name: stopName, time: timeText }),
          haptic: "success",
          action: {
            label: t("toast.action.undo"),
            run: () =>
              void (async () => {
                try {
                  await registro.restore(token, nowRef.current());
                  await reload();
                  undone(t("toast.undo_record.body", { time: prevTimeText }));
                } catch {
                  failed(() => {});
                }
              })(),
          },
        });
      }

      if (result.changed) {
        await reload();
        void settle();
      }
      return result;
    },
    [registro, state.observations, failed, undone, reload, settle, toast],
  );

  const chooseManual = useCallback(
    async (
      id: string,
      choice: { tripId: string; position: number; serviceDate: string; lineId?: string },
    ): Promise<ManualResult> => {
      const at = nowRef.current();
      const row = state.observations.find((o) => o.id === id);
      if (!row) throw new Error("registro não encontrado");
      let result: ManualResult;
      try {
        result = await registro.chooseManual(id, choice, at);
      } catch {
        failed(() => void chooseManual(id, choice));
        return { ok: false, problem: "failed" };
      }

      if (!result.ok) {
        const body =
          result.problem === "alight_conflict"
            ? t("sheet_verify.problem.alight_conflict")
            : t("toast.save_failed.body");
        toast.show({
          title: t("toast.save_failed.title"),
          body,
          haptic: "error",
        });
        return result;
      }

      const token = result.token;
      const isOtherLine = Boolean(choice.lineId && choice.lineId !== row.lineId);
      const targetLineId = choice.lineId ?? row.lineId;
      const lineCode =
        scheduleRef.current.status === "ready"
          ? (scheduleRef.current.data.lineInfo.get(targetLineId)?.code ?? targetLineId)
          : targetLineId;

      const trip =
        scheduleRef.current.status === "ready"
          ? scheduleRef.current.data.trips.find((t) => t.id === choice.tripId)
          : undefined;
      const firstBase = trip ? baseTimeAt(trip, trip.firstPosition) : null;
      const tripTime = firstBase ? clockText(displayCenter(firstBase.minute)) : "";

      const body = isOtherLine
        ? t("toast.verified_other_line.body", { line: lineCode, time: tripTime })
        : t("toast.verified.body", { line: lineCode, time: tripTime });

      toast.show({
        title: t("toast.verified.title"),
        body,
        haptic: "success",
        action: {
          label: t("toast.action.undo"),
          run: () =>
            void (async () => {
              try {
                await registro.restore(token, nowRef.current());
                await reload();
                undone(t("toast.undo_verify.body"));
              } catch {
                failed(() => {});
              }
            })(),
        },
      });

      await reload();
      void settle();
      return result;
    },
    [registro, state.observations, failed, undone, reload, settle, toast],
  );

  const dismissReview = useCallback(
    async (id: string): Promise<void> => {
      const at = nowRef.current();
      let token: EditToken | null;
      try {
        token = await registro.dismissReview(id, at);
      } catch {
        failed(() => void dismissReview(id));
        return;
      }

      toast.show({
        title: t("toast.dont_know.title"),
        body: t("toast.dont_know.body"),
        action: token
          ? {
              label: t("toast.action.undo"),
              run: () =>
                void (async () => {
                  try {
                    await registro.restore(token, nowRef.current());
                    await reload();
                    undone(t("toast.undo_verify.body"));
                  } catch {
                    failed(() => {});
                  }
                })(),
            }
          : undefined,
      });

      await reload();
      void settle();
    },
    [registro, failed, undone, reload, settle, toast],
  );

  const remove = useCallback(
    async (id: string): Promise<{ pair: boolean; token: EditToken }> => {
      const at = nowRef.current();
      const row = state.observations.find((o) => o.id === id);
      if (!row) throw new Error("registro não encontrado");
      let result: { pair: boolean; token: EditToken };
      try {
        result = await registro.remove(id, at);
      } catch {
        failed(() => void remove(id));
        throw new Error("falha ao apagar registro");
      }

      const lineCode =
        scheduleRef.current.status === "ready"
          ? (scheduleRef.current.data.lineInfo.get(row.lineId)?.code ?? row.lineId)
          : row.lineId;
      const timeText = hhmm(row.observedAt);

      toast.show({
        title: result.pair ? t("toast.record_deleted_pair.title") : t("toast.record_deleted.title"),
        body: t("toast.record_deleted.body", { line: lineCode, time: timeText }),
        action: {
          label: t("toast.action.undo"),
          run: () =>
            void (async () => {
              try {
                await registro.restore(result.token, nowRef.current());
                await reload();
                undone(t("toast.undo_delete.body"));
              } catch {
                failed(() => {});
              }
            })(),
        },
      });

      await reload();
      void settle();
      return result;
    },
    [registro, state.observations, failed, undone, reload, settle, toast],
  );

  const alight = useCallback(
    async (
      card: TripCardModel,
      row: AlightRow,
      opts?: { observedAt: number; mode: "live" | "later"; at: number },
    ): Promise<boolean> => {
      if (!card.trip) return false;
      const trip = card.trip;
      const at = opts?.at ?? nowRef.current();
      const gps = fixForRecord(positionRef.current.getFix(), realNow());
      const attempt = async (): Promise<boolean> => {
        let result: Awaited<ReturnType<typeof registro.alight>>;
        try {
          result = await registro.alight({
            rideId: card.rideId,
            stopId: row.stopId,
            patternId: trip.patternId,
            position: row.position,
            at,
            gps,
            ...(opts ? { observedAt: opts.observedAt, mode: opts.mode } : {}),
          });
        } catch {
          failed(() => void attempt());
          return false;
        }
        if (!result.ok) {
          // Descida recusada (invariante 5): repetir não muda nada, então o toast some sozinho e a folha continua aberta.
          toast.show({ title: t("toast.save_failed.title"), body: t("toast.save_failed.body"), haptic: "error" });
          return false;
        }
        const token: AlightToken = result.token;
        const toastTime = opts?.observedAt ? hhmm(opts.observedAt) : hhmm(at);
        toast.show({
          title: t("toast.alight.title"),
          body: t("toast.alight.body", { stop_name: row.name, time: toastTime, minutes: result.minutes }),
          haptic: "success",
          action: {
            label: t("toast.action.undo"),
            run: () =>
              void (async () => {
                try {
                  await registro.undoAlight(token, nowRef.current());
                  await reload();
                  undone(t("toast.undo_alight.body"));
                } catch {
                  failed(() => {});
                }
              })(),
          },
          secondaryAction: {
            label: t("toast.action.adjust"),
            run: () => {
              openRecordSheet(token.observationId);
            },
          },
        });
        void settle();
        return true;
      };
      return attempt();
    },
    [registro, toast, failed, undone, settle, reload],
  );

  const alightLater = useCallback(
    async (input: {
      rideId: string;
      stopId: string;
      patternId: string;
      position: number;
      observedAt: number;
      mode?: "live" | "later";
      at?: number;
    }): Promise<AlightResult> => {
      const at = input.at ?? nowRef.current();
      const attempt = async (): Promise<AlightResult> => {
        let result: AlightResult;
        try {
          result = await registro.alightLater({ ...input, at });
        } catch {
          failed(() => void attempt());
          return { ok: false, problem: "failed" };
        }
        if (!result.ok) {
          toast.show({ title: t("toast.save_failed.title"), body: t("toast.save_failed.body"), haptic: "error" });
          return result;
        }
        await reload();
        void settle();
        return result;
      };
      return attempt();
    },
    [registro, toast, failed, settle, reload],
  );

  const undoAlightLater = useCallback(
    async (token: AlightToken): Promise<void> => {
      const attempt = async (): Promise<void> => {
        try {
          await registro.undoAlightLater(token, nowRef.current());
        } catch {
          failed(() => void attempt());
          return;
        }
        await reload();
        void settle();
      };
      return attempt();
    },
    [registro, failed, settle, reload],
  );

  const dismissNoAlight = useCallback(
    async (rideId: string): Promise<void> => {
      const attempt = async (): Promise<void> => {
        try {
          await registro.dismissNoAlight(rideId, nowRef.current());
        } catch {
          failed(() => void attempt());
          return;
        }
        await reload();
        void settle();
      };
      return attempt();
    },
    [registro, failed, settle, reload],
  );

  const undoDismissNoAlight = useCallback(
    async (rideId: string): Promise<void> => {
      const attempt = async (): Promise<void> => {
        try {
          await registro.undoDismissNoAlight(rideId, nowRef.current());
        } catch {
          failed(() => void attempt());
          return;
        }
        await reload();
        void settle();
      };
      return attempt();
    },
    [registro, failed, settle, reload],
  );

  const notBoarded = useCallback(
    (card: TripCardModel) => {
      const attempt = async () => {
        try {
          await registro.notBoarded(card.rideId, nowRef.current());
          await reconcile(); // antes de reler, como no Desfazer do embarque
          await reload();
        } catch {
          failed(() => void attempt());
          return;
        }
        toast.show({
          title: t("toast.not_boarded.title"),
          body: t("toast.not_boarded.body", { line: card.line?.code ?? "", stop_name: card.stopName, time: card.boardedTime }),
          action: {
            label: t("toast.action.undo"),
            run: () =>
              void (async () => {
                try {
                  await registro.undoNotBoarded(card.rideId, nowRef.current());
                  await reload();
                  undone(t("toast.undo_not_boarded.body"));
                } catch {
                  failed(() => {});
                }
              })(),
          },
        });
      };
      void attempt();
    },
    [registro, toast, failed, undone, reload, reconcile],
  );

  const dismiss = useCallback(
    (card: TripCardModel) => {
      const attempt = async () => {
        try {
          await registro.dismiss(card.rideId, nowRef.current());
          await reload();
          void reconcile();
        } catch {
          failed(() => void attempt());
          return;
        }
        toast.show({
          title: t("toast.trip_dismissed.title"),
          body: t("toast.trip_dismissed.body"),
          action: {
            label: t("toast.action.undo"),
            run: () =>
              void (async () => {
                try {
                  await registro.undoDismiss(card.rideId, nowRef.current());
                  await reload();
                  undone(t("toast.undo_alight.body"));
                } catch {
                  failed(() => {});
                }
              })(),
          },
        });
      };
      void attempt();
    },
    [registro, toast, failed, undone, reload, reconcile],
  );

  const exclusive = registro.exclusive;
  const rematchWhere = registro.rematchWhere;
  const value = useMemo<RegistroValue>(
    () => ({
      status: state.status,
      observations: state.observations,
      rides: state.rides,
      records,
      tripCard,
      journey,
      journeyTaps,
      board,
      boardOver,
      alight,
      alightLater,
      undoAlightLater,
      notBoarded,
      dismiss,
      dismissNoAlight,
      undoDismissNoAlight,
      edit,
      chooseManual,
      dismissReview,
      remove,
      exclusive,
      rematchWhere,
      refresh: settle,
    }),
    [
      state.status,
      state.observations,
      state.rides,
      records,
      tripCard,
      journey,
      journeyTaps,
      board,
      boardOver,
      alight,
      alightLater,
      undoAlightLater,
      notBoarded,
      dismiss,
      dismissNoAlight,
      undoDismissNoAlight,
      edit,
      chooseManual,
      dismissReview,
      remove,
      exclusive,
      rematchWhere,
      settle,
    ],
  );
  return <RegistroContext.Provider value={value}>{children}</RegistroContext.Provider>;
}

export function useRegistro(): RegistroValue {
  return useContext(RegistroContext);
}
