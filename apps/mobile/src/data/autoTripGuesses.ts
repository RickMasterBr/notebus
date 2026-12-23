/**
 * Os palpites da viagem automática no banco (D-563): a tarefa de fundo entrega aqui cada palpite e ele vira uma linha de
 * `shadow_guess`, sem tocar no caderno. Pode lançar: quem chama (`autoTripWatch.ts`) registra em log e segue.
 *
 * Um fato, uma linha: linhas de mesmo caminho dão um palpite cada uma, com horas parecidas mas quase nunca iguais (cada uma sai da
 * conta do seu traçado), às vezes em pontos diferentes. Todas viram opções da mesma linha do banco ("L1 ou L9?"), cada uma com a
 * sua hora. Ponto entregue duas vezes pelo iPhone não repete o palpite.
 * Sem transação: a tarefa pode acordar no meio de outra gravação do app, e um `BEGIN` dentro dela falharia.
 */
import { type VehicleEvidence, uuidv7 } from "@notebus/domain";
import { and, between, eq } from "drizzle-orm";
import type { AnyDb } from "./autoTrip";
import type { GuessSink } from "./autoTripWatch";
import { selectLive } from "../db/query";
import { shadowGuess } from "../db/schema";

export type GuessRow = typeof shadowGuess.$inferSelect;

/**
 * Até quanto dois palpites do mesmo tipo são o mesmo fato. Medido com a rede real e viagens inventadas (S-344): as horas do mesmo
 * fato ficaram a até 58 s em todas as descidas e a até 60 s em 97% dos embarques com mais de uma linha; dois embarques de verdade
 * seguidos, na troca mais rápida que o app percebe, ficaram a 82 s ou mais. A recalibrar com o que o iPhone mostrar.
 */
export const SAME_FACT_MS = 60_000;

/** Uma linha possível do palpite: o percurso, a paragem nele e a hora que a conta deste percurso deu. */
export interface GuessOption {
  routeId: string;
  patternStopId: string;
  atMs: number;
  /** A hora do embarque desta viagem, na conta do mesmo percurso: é por ela que a descida acha o embarque dela. */
  onsetAtMs: number | null;
}
/** O que vai em `evidence_json`: as opções e os números que levaram ao primeiro palpite. */
export interface GuessEvidence {
  options: GuessOption[];
  ambiguous: boolean;
  detectedAtMs: number;
  watchingSinceMs: number;
  vehicle: VehicleEvidence | null;
}

const isOption = (o: GuessOption | null): o is GuessOption =>
  typeof o?.routeId === "string" && typeof o.patternStopId === "string" && typeof o.atMs === "number";

/** `null` se o texto não é o que este arquivo grava (backup estranho); opção estranha sai da lista. Sem opções, ninguém pergunta. */
export function evidenceOf(row: Pick<GuessRow, "evidenceJson">): GuessEvidence | null {
  try {
    const read = JSON.parse(row.evidenceJson ?? "null") as GuessEvidence | null;
    return Array.isArray(read?.options) ? { ...read, options: read.options.filter(isOption) } : null;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();
/** Avisa a tela de que chegou palpite com o app aberto. */
export function onGuesses(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const receiveGuesses: GuessSink = async (db: AnyDb, { guesses, watchingSinceMs }) => {
  for (const g of guesses) {
    if (!g.stop) continue;
    const at = Math.round(g.atMs);
    const now = Math.round(g.detectedAtMs);
    const option: GuessOption = { routeId: g.routeId, patternStopId: g.stop.patternStopId, atMs: at, onsetAtMs: g.vehicle ? Math.round(g.vehicle.onsetAtMs) : null };
    // A hora da linha do banco é a da primeira opção: lê com folga e compara com a hora de cada uma.
    const around = await selectLive(db, shadowGuess, and(eq(shadowGuess.transition, g.transition), between(shadowGuess.at, at - 10 * SAME_FACT_MS, at + 10 * SAME_FACT_MS)));
    const same = around
      .map((row) => ({ row, evidence: evidenceOf(row), gap: Math.min(...(evidenceOf(row)?.options ?? []).map((o) => Math.abs(o.atMs - at))) }))
      .filter((x) => x.gap <= SAME_FACT_MS)
      .sort((a, b) => a.gap - b.gap)[0];
    if (same?.evidence) {
      const { row, evidence } = same;
      if (row.answer !== null || evidence.options.some((o) => o.routeId === option.routeId)) continue;
      evidence.options.push(option);
      await db.update(shadowGuess).set({ evidenceJson: JSON.stringify(evidence), updatedAt: now }).where(eq(shadowGuess.id, row.id));
      continue;
    }
    const evidence: GuessEvidence = { options: [option], ambiguous: g.ambiguous, detectedAtMs: now, watchingSinceMs, vehicle: g.vehicle };
    await db.insert(shadowGuess).values({
      id: uuidv7(now),
      createdAt: now,
      updatedAt: now,
      source: "user",
      transition: g.transition,
      at,
      patternStopId: option.patternStopId,
      wouldBeState: g.wouldBe,
      evidenceJson: JSON.stringify(evidence),
    });
  }
  for (const listener of [...listeners]) listener();
};
