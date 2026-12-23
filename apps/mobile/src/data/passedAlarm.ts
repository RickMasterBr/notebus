/**
 * Descarte do rascunho de aviso aberto a partir de um cartão em "sair agora" (DF-09, D-542).
 * Se o usuário fechar a folha Repetir sem escolher nenhum dia, o rascunho ("só hoje") é apagado.
 */
import type { AlarmRow, NewAlarm } from "../db/alarms";
import { alarmFromRow } from "./alarmsUi";

export interface PassedAlarmRepo {
  getAlarm: (id: string) => Promise<Pick<AlarmRow, "weekdays" | "enabled"> | null>;
  deleteAlarm: (id: string, at: number) => Promise<void>;
  saveAlarm: (input: NewAlarm & { id?: string }, at: number) => Promise<unknown>;
}

/**
 * Apaga o aviso rascunho se ainda existir sem dias de repetição; devolve `true` se apagou.
 * `before` são os avisos de antes do rascunho: o que ele tiver substituído enquanto a folha Repetir estava aberta volta (DF-13).
 */
export async function discardPassedDraft(
  repo: PassedAlarmRepo,
  id: string,
  at: number,
  before: readonly AlarmRow[] = [],
): Promise<boolean> {
  const row = await repo.getAlarm(id);
  if (!row || row.weekdays.length > 0) return false;
  await repo.deleteAlarm(id, at);
  for (const old of before) {
    const now = await repo.getAlarm(old.id);
    if (now && (now.enabled !== old.enabled || now.weekdays.length < old.weekdays.length)) await repo.saveAlarm({ ...alarmFromRow(old), id: old.id }, at);
  }
  return true;
}
