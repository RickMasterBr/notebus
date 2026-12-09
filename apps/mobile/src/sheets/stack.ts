/**
 * Pilha de folhas (4.1 §2, D-027): uma tela-base e folhas empilhadas por cima, sem router.
 * TypeScript puro (sem React nem biblioteca nativa) para ser testado no Node.
 *
 * Exemplo: o app abre só com a folha "home". Tocar na busca empilha "search" (a pilha vira [home, search]);
 * fechar a do topo (por id) volta a [home]. A folha-base nunca sai da pilha.
 */

/**
 * Folhas que existem hoje. "stop" é a TL-02 Ponto (E-02 bloco 4); "ahead" é a TL-05 Daqui para a frente (bloco 5a):
 * uma passagem de uma viagem. Cada folha leva o que precisa para se desenhar.
 */
import type { DayTypeCode } from "@notebus/domain";
import { DESTINO } from "../nav/screenRouting";

export type SettingsPageId = "name" | "margin" | "days" | "holidays" | "map" | "backup" | "about" | "network_import";

export type SheetContent =
  | { kind: "home" }
  /** `pick`: a Busca reaproveitada para escolher o ponto da folha Registrar; o toque devolve o ponto em vez de abri-lo. */
  | { kind: "search"; pick?: boolean }
  | { kind: "stop"; stopId: string; name: string }
  // viaGoto: aberto pelo Ir para: a linha de embarque diz "embarque", não "você" (ideia 69)
  | { kind: "ahead"; tripId: string; position: number; serviceDate?: string; dayType?: DayTypeCode; viaGoto?: boolean }
  /** TL-13 Por que este horário (E-08.5 bloco 12, D-192, D-197). */
  | { kind: "why"; tripId: string; position: number; serviceDate: string; dayType: DayTypeCode }
  /** TL-03 Registrar (E-03). `stopId` vem do "Registrar aqui" do Ponto; `null` = o ponto sugerido (4.1 §6.1). */
  | { kind: "board"; stopId: string | null }
  /** As paragens que faltam até o fim do percurso (D-075), aberta ao puxar o cartão Em viagem. Só leitura. */
  | { kind: "trip" }
  /** Ajustes mínimo (D-151): só a versão e as 7 batidas que abrem o seletor do relógio de teste. */
  | { kind: "settings"; page?: SettingsPageId }
  | { kind: "clockPicker" }
  /** Prévia da importação do backup (E-03 §5.4), aberta pelo "Importar backup" de Ajustes. O arquivo fica no `BackupProvider`. */
  | { kind: "backupImport" }
  /** TL-06 Registro detalhado (E-04). */
  | { kind: "record"; observationId: string }
  /** TL-09 Conferir registro (E-04). */
  | { kind: "verify"; observationId: string }
  /** TL-08 Registros (E-04 Bloco 3). */
  | { kind: "records" }
  /** TL-10 Lugares e trajetos (E-05 Bloco 2) */
  | { kind: "places" }
  | { kind: "place"; placeId?: string; initialName?: string }
  | { kind: "route"; routeId: string }
  | { kind: "option"; routeId: string; optionId?: string }
  | { kind: "option"; originPlaceId: string; destinationPlaceId: string }
  | { kind: "alightPicker"; routeId: string; patternId: string; boardPosition: number; currentAlightPatternStopId?: string }
  /** TL-04 Ir para X (E-05 Bloco 3) */
  | { kind: "goto"; destinationPlaceId: string; originPlaceId?: string }
  /** E-06 Bloco 3: Avisos */
  | { kind: "repeat"; alarmId: string }
  | { kind: "alarms" }
  | { kind: "alarmIntro"; mode: "reason" | "denied" | "focus"; onResolve?: (value: boolean) => void }
  /** E-08 Bloco 1b: Ajustes (TL-12) */
  | { kind: "override" }
  | { kind: "pastOverrides" }
  | { kind: "holiday" }
  | { kind: "networkInfo" }
  /** E-08 Bloco 1c: TL-11 só para ver */
  | { kind: "network" }
  | { kind: "lineDetail"; lineId: string; initialStop?: { id: string; name: string } }
  /** E-08 Bloco 2: TL-07 Declarar horário */
  | { kind: "declare"; stopId: string }
  /** E-08 Bloco 3: Editar ponto */
  | { kind: "stopEdit"; stopId: string; initialName?: string; afterSave?: "pick" | "open" }
  /** V1-E2 (D-396): Viagem registrada, aberta de um cartão de Registros. */
  | { kind: "recordTrip"; boardingId: string }
  /** V1-E2 (D-396): Para conferir completo ("Ver todas"). */
  | { kind: "pendingAll" }
  /** V1-E2 (D-389): Nova linha como tela própria; o desvio pelo lineDetail com NEW_LINE_ID sai no contrato 06. */
  | { kind: "lineNew"; initialStop?: { id: string; name: string } };

export type SheetKind = SheetContent["kind"];

export type SheetEntry = SheetContent & {
  /** Identifica a folha enquanto ela existe (chave do React); nunca se repete. */
  id: number;
};

/** Os 3 detents da folha inicial (4.4 §5.1): pequeno, médio, grande. */
export type Detent = 0 | 1 | 2;

export interface SheetStackState {
  /** A primeira é sempre a folha-base ("home"). A última é a ativa. */
  stack: readonly SheetEntry[];
  /** Detent atual da folha inicial. */
  detent: Detent;
  nextId: number;
}

export type SheetAction =
  | { type: "push"; sheet: SheetContent }
  | { type: "close"; id: number }
  | { type: "replace"; sheet: SheetContent }
  | { type: "setDetent"; detent: Detent };

export const initialSheetState: SheetStackState = {
  stack: [{ id: 0, kind: "home" }],
  detent: 0,
  nextId: 1,
};

export function sheetReducer(state: SheetStackState, action: SheetAction): SheetStackState {
  switch (action.type) {
    case "push": {
      // Regra: a mesma folha nunca aparece duas vezes na pilha. Já no topo: nada a fazer (duplo toque na pílula ou no resultado).
      // Já na pilha, mas por baixo: sobe para o topo, com id novo (a folha é montada de novo e a tela volta a bater com a pilha).
      if (sameSheet(activeSheet(state), action.sheet)) return state;
      // D-504: a gaveta Linha ocupa o lugar da Início, então as folhas sobre o Início (a Busca etc.) saem do caminho.
      const under =
        action.sheet.kind === "lineDetail"
          ? state.stack.filter((e, i) => i === 0 || e.kind === "lineDetail" || DESTINO[e.kind] === "tela")
          : state.stack;
      const kept = under.filter((e, i) => i === 0 || !sameSheet(e, action.sheet));
      return { ...state, stack: [...kept, { ...action.sheet, id: state.nextId }], nextId: state.nextId + 1 };
    }
    case "close": {
      // Fecha pelo id, não pela posição: um aviso atrasado ou repetido da biblioteca não derruba outra folha.
      // Só a do topo fecha; a folha-base nunca; id que já saiu (fechamento em dobro) não faz nada.
      const top = activeSheet(state);
      if (state.stack.length <= 1 || top.id !== action.id) return state;
      return { ...state, stack: state.stack.slice(0, -1) };
    }
    case "replace": {
      // Troca a do topo por outra; na base não há o que trocar (use "push").
      if (state.stack.length <= 1) return state;
      const next: SheetEntry = { ...action.sheet, id: state.nextId };
      return { ...state, stack: [...state.stack.slice(0, -1), next], nextId: state.nextId + 1 };
    }
    case "setDetent":
      return state.detent === action.detent ? state : { ...state, detent: action.detent };
  }
}

export function sameSheet(a: SheetContent, b: SheetContent): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "stop" && b.kind === "stop") return a.stopId === b.stopId;
  if (a.kind === "ahead" && b.kind === "ahead") {
    return a.tripId === b.tripId && a.position === b.position && (a.viaGoto ?? false) === (b.viaGoto ?? false);
  }
  if (a.kind === "why" && b.kind === "why") return a.tripId === b.tripId && a.position === b.position;
  if (a.kind === "record" && b.kind === "record") return a.observationId === b.observationId;
  if (a.kind === "verify" && b.kind === "verify") return a.observationId === b.observationId;
  if (a.kind === "place" && b.kind === "place") return a.placeId === b.placeId && a.initialName === b.initialName;
  if (a.kind === "route" && b.kind === "route") return a.routeId === b.routeId;
  if (a.kind === "option" && b.kind === "option") {
    if ("routeId" in a && "routeId" in b) return a.routeId === b.routeId && a.optionId === b.optionId;
    if ("originPlaceId" in a && "originPlaceId" in b) {
      return a.originPlaceId === b.originPlaceId && a.destinationPlaceId === b.destinationPlaceId;
    }
    return false;
  }
  if (a.kind === "alightPicker" && b.kind === "alightPicker") return a.routeId === b.routeId && a.patternId === b.patternId && a.boardPosition === b.boardPosition;
  if (a.kind === "goto" && b.kind === "goto") return a.destinationPlaceId === b.destinationPlaceId && a.originPlaceId === b.originPlaceId;
  if (a.kind === "lineDetail" && b.kind === "lineDetail") return a.lineId === b.lineId;
  if (a.kind === "declare" && b.kind === "declare") return a.stopId === b.stopId;
  if (a.kind === "stopEdit" && b.kind === "stopEdit") return a.stopId === b.stopId;
  if (a.kind === "settings" && b.kind === "settings") return a.page === b.page;
  if (a.kind === "recordTrip" && b.kind === "recordTrip") return a.boardingId === b.boardingId;
  if (a.kind === "lineNew" && b.kind === "lineNew") return (a.initialStop?.id ?? null) === (b.initialStop?.id ?? null);
  return true;
}

/** A folha que recebe o toque agora: a do topo. */
export function activeSheet(state: SheetStackState): SheetEntry {
  return state.stack[state.stack.length - 1] ?? initialSheetState.stack[0]!;
}

/** Só as folhas empilhadas por cima da base. */
export function stackedSheets(state: SheetStackState): readonly SheetEntry[] {
  return state.stack.slice(1);
}

export function detentFromIndex(index: number): Detent {
  return index <= 0 ? 0 : index === 1 ? 1 : 2;
}
