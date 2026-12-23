/**
 * Fronteira entre a tarefa de fundo (`v1-e4-07`) e os palpites (`v1-e4-08`): aqui chega cada palpite. Por enquanto não grava nada;
 * o `v1-e4-08` troca o corpo desta função pela gravação em `shadow_guess`. Pode lançar: quem chama registra e segue.
 */
import type { GuessSink } from "./autoTripWatch";

export const receiveGuesses: GuessSink = async () => {};
