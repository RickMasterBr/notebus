/** Cálculo do espaço no pé das telas: pílula flutua sobre o conteúdo (D-506, DF-03). TypeScript puro. */
import type { SheetKind } from "../sheets/stack";

/** Os 22 tipos de tela que calculam a própria altura de rolagem e põem o espaçador no fim da lista. */
export const OWNS_BOTTOM: ReadonlySet<SheetKind> = new Set<SheetKind>([
  "trip",
  "records",
  "record",
  "verify",
  "settings",
  "override",
  "pastOverrides",
  "holiday",
  "networkInfo",
  "alarms",
  "repeat",
  "alarmIntro",
  "network",
  "stopEdit",
  "places",
  "place",
  "route",
  "option",
  "alightPicker",
  "recordTrip",
  "pendingAll",
  "lineNew",
]);

/** Espaço no pé da moldura: 0 para telas donas do pé; área segura mais pílula para as outras. */
export function frameBottomPadding(kind: SheetKind | null, bottomInset: number, pillInset: number): number {
  if (kind !== null && OWNS_BOTTOM.has(kind)) return 0;
  return bottomInset + pillInset;
}

/** Espaçador no fim do conteúdo: área segura mais pílula em tela cheia, 0 em folha. */
export function screenBottomSpace(isScreen: boolean, bottomInset: number, pillInset: number): number {
  return isScreen ? Math.max(0, Math.round(bottomInset + pillInset)) : 0;
}
