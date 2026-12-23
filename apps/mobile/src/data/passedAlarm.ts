/**
 * Descarte do rascunho de aviso aberto a partir de um cartão em "sair agora" (DF-09, D-542).
 * Se o usuário fechar a folha Repetir sem escolher nenhum dia, o rascunho ("só hoje") é apagado.
 */
import type { AlarmRow } from "../db/alarms";

export interface PassedAlarmRepo {
  getAlarm: (id: string) => Promise<Pick<AlarmRow, "weekdays"> | null>;
  deleteAlarm: (id: string, at: number) => Promise<void>;
}

/** Apaga o aviso rascunho se ainda existir sem dias de repetição; devolve `true` se apagou. */
export async function discardPassedDraft(
  repo: PassedAlarmRepo,
  id: string,
  at: number,
): Promise<boolean> {
  const row = await repo.getAlarm(id);
  if (!row || row.weekdays.length > 0) return false;
  await repo.deleteAlarm(id, at);
  return true;
}
