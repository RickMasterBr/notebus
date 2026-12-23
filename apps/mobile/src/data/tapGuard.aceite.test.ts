// Aceite do contrato v1-e4-11b: a trava do toque duplo nos botões que trocam de função no mesmo lugar.
// Escrito pela coordenação; o worker não o altera.
import { describe, expect, it } from "vitest";
import { TAP_GUARD_MS, createTapGuard } from "./tapGuard";

const T = 1_790_000_000_000;

describe("createTapGuard", () => {
  it("o primeiro toque vale, o segundo de um toque duplo não, e o seguinte volta a valer", () => {
    const guard = createTapGuard();
    expect(guard.take(T)).toBe(true);
    expect(guard.take(T + 250)).toBe(false);
    expect(guard.take(T + TAP_GUARD_MS - 1)).toBe(false);
    expect(guard.take(T + TAP_GUARD_MS)).toBe(true);
  });

  it("gravação lenta: a espera conta de quando o cartão muda, não do primeiro toque", () => {
    const guard = createTapGuard();
    expect(guard.take(T)).toBe(true); // "Cheguei ao ponto"
    guard.hold(T + 2000); // a gravação demorou e só agora apareceu "Registrar embarque"
    expect(guard.take(T + 2100)).toBe(false);
    expect(guard.free(T + 2100)).toBe(false);
    expect(guard.take(T + 2000 + TAP_GUARD_MS)).toBe(true);
  });

  it("sem cartão da Jornada nada segura, e perguntar não segura", () => {
    const guard = createTapGuard();
    for (let i = 0; i < 5; i += 1) expect(guard.free(T + i)).toBe(true);
    expect(guard.take(T + 5)).toBe(true);
  });

  it("relógio do aparelho atrasado no meio não prende o botão", () => {
    const guard = createTapGuard();
    guard.hold(T);
    expect(guard.take(T - 3_600_000)).toBe(true);
  });
});
