/**
 * A trava dos cartões que trocam de botão no mesmo lugar ("Cheguei ao ponto" vira "Registrar embarque", que vira "Desci aqui"):
 * não vale o segundo toque de um toque duplo, nem o que cai logo depois de o cartão mudar, por mais que a gravação demore.
 * Uma só para o Início e para a tela cheia (`cardGuard`). A hora vem de quem chama.
 */
export const TAP_GUARD_MS = 800;

export interface TapGuard {
  /** O cartão mudou debaixo do dedo: os toques seguintes esperam. */
  hold: (now: number) => void;
  /** Já passou a espera? Não segura nada. */
  free: (now: number) => boolean;
  /** Um toque: `true` se vale; valendo, segura os seguintes. */
  take: (now: number) => boolean;
}

export function createTapGuard(): TapGuard {
  let since: number | null = null;
  const hold = (now: number) => {
    since = now;
  };
  // `now < since`: o relógio do aparelho voltou atrás; não prende o botão.
  const free = (now: number) => since === null || now < since || now - since >= TAP_GUARD_MS;
  return {
    hold,
    free,
    take: (now) => {
      if (!free(now)) return false;
      hold(now);
      return true;
    },
  };
}

export const cardGuard = createTapGuard();
