export interface HomeSmallDetentInput {
  handleHeight: number;
  /** Altura efetiva do cartão fixo (0 sem cartão). */
  cardHeight: number;
  pillHeight: number;
  insetBottom: number;
  margin: number;
  /** Valor até o handle e a pílula serem medidos. */
  fallback: number;
  /**
   * Com a Jornada no cartão (D-577): o teto do pequeno, sempre abaixo do médio; a busca só aparece ao puxar.
   * Sem ela (`null`), a conta de sempre.
   */
  journeyMax?: number | null;
}

/** Detent pequeno da Início: handle + cartão + pílula + área segura + margem; `fallback` até a primeira medida (E-09 Bloco 20b). */
export function homeSmallDetent({ handleHeight, cardHeight, pillHeight, insetBottom, margin, fallback, journeyMax = null }: HomeSmallDetentInput): number {
  if (!(handleHeight > 0 && pillHeight > 0)) return fallback;
  if (journeyMax !== null) return cardHeight > 0 ? Math.min(handleHeight + cardHeight + insetBottom, journeyMax) : fallback;
  return handleHeight + cardHeight + pillHeight + insetBottom + margin;
}

/** O que está no bloco do cartão. Só a Jornada troca o conteúdo inteiro e a conta do pequeno ao mesmo tempo. */
export type CardKind = "journey" | "other";

/**
 * O conteúdo do bloco trocou e a altura dele ainda é a do anterior: o detent pequeno espera a medida certa. Sem isso a gaveta
 * sai andando com um valor provisório, e o certo chega com ela em movimento e é recusado por `nextSnapSmall`.
 * `measured` `null`: o bloco saiu da tela depois de uma Jornada, e a altura guardada não vale para o próximo.
 */
export function cardPending(showAny: boolean, kind: CardKind, measured: CardKind | null): boolean {
  return showAny && kind !== measured;
}

/**
 * Valor do detent pequeno que vai para os `snapPoints`. Com a gaveta no meio do caminho (na tela e fora de qualquer
 * detent), o valor anterior se mantém: trocar o detent com o dedo na tela faz a biblioteca reaplicá-lo (E-09 Bloco 20b).
 * Parada num detent, ou ainda fora da tela, o `small` novo vale. Nunca muda por menos de 0,5 pt.
 */
export function nextSnapSmall(prev: number, small: number, sheetTop: number, screenHeight: number, otherTops: readonly number[]): number {
  if (Math.abs(prev - small) < 0.5) return prev;
  const tops = [screenHeight - prev, ...otherTops];
  const inMotion = sheetTop <= screenHeight && !tops.some((top) => Math.abs(sheetTop - top) < 1);
  return inMotion ? prev : small;
}
