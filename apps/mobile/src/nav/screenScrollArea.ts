/** Altura da lista de uma tela (moldura cheia, ADR-0008 §3): janela menos área segura de cima, handle, respiro de baixo e pílula. Pura, testada no Node. */
export interface ScreenScrollAreaInput {
  windowHeight: number;
  topInset: number;
  bottomInset: number;
  pillInset: number;
  handleHeight: number;
}

export function screenScrollAreaHeight(i: ScreenScrollAreaInput): number {
  return Math.max(0, Math.round(i.windowHeight - i.topInset - i.handleHeight - i.bottomInset - i.pillInset));
}
