/// <reference types="node" />
// Aceite do contrato v1-e4-08b, parte 3: ligações da tela e textos decididos (D-452, D-561, D-563, D-572).
// Escrito pela coordenação; o worker não o altera.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ptBR } from "../i18n/pt-BR";
import { t } from "../i18n";

const read = (rel: string) =>
  readFileSync(join(__dirname, "..", rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[\s;{(,])\/\/.*$/gm, "$1").replace(/\s+/g, " ");
const settings = read("sheets/SettingsSheet.tsx"), modal = read("sheets/AutoTripModal.tsx"), list = read("sheets/AutoTripGuesses.tsx"), hook = read("data/useGuesses.ts");

describe("onde aparece", () => {
  it("a linha de Ajustes mostra a contagem e entrega os palpites à tela", () => {
    expect(settings).toContain("value={autoTripRowValue(autoTripState.position, guesses.review)}");
    expect(settings).toContain("<AutoTripModal visible={autoTripOpen} onClose={() => setAutoTripOpen(false)} guesses={guesses} />");
  });
  it("conferência e placar vêm abaixo das posições, e o aviso com Desfazer aparece por cima da tela", () => {
    const positions = modal.indexOf("AUTO_TRIP_POSITIONS.map"), guesses = modal.indexOf("<AutoTripGuesses guesses={guesses} />");
    expect(positions).toBeGreaterThan(0);
    expect(guesses).toBeGreaterThan(positions);
    expect(modal.indexOf("<ToastHost />")).toBeGreaterThan(modal.indexOf("</ScrollView>"));
    expect(modal.indexOf("<ToastHost />")).toBeLessThan(modal.indexOf("</SafeAreaView>"));
  });
  it("Ligada continua bloqueada, com o placar cheio ou não", () => {
    expect(modal).toMatch(/canChoose = p !== "on" && !current && !busy/);
    expect(list + hook).not.toMatch(/\.choose\(|autoTripNative/);
    expect(list).toMatch(/readyToEnable\(board, BOARD_GOAL, 0\) \? t\("auto_trip\.score\.full"\)/);
  });
  it("nada em Registros nem no Início", () => {
    for (const f of ["sheets/HomeSheet.tsx", "sheets/RecordsSheet.tsx", "sheets/RecordsScreen.tsx", "screens/Home.tsx"]) expect(read(f)).not.toMatch(/useGuesses|guessReview|auto_trip/);
  });
});

describe("os botões e a gravação", () => {
  it("Foi isso, Não foi e, só na descida de linha conhecida, Desci em outra", () => {
    expect([t("auto_trip.guess.yes"), t("auto_trip.guess.no"), t("auto_trip.guess.other_stop")]).toEqual(["Foi isso", "Não foi", "Desci em outra"]);
    expect(list).toMatch(/kind === "alight" && single \? \[\{ id: "other"/);
    expect(list).toMatch(/if \(id === "no"\) return void guesses\.answer\(guess, \{ answer: "no" \}\)/);
    expect(list).toMatch(/\{ answer: "yes", choice: choices\[Number\(id\.slice\(4\)\)\]! \}/);
    expect(list).toMatch(/\{ answer: "other_stop", choice: picking, stop \}/);
  });
  it("os botões travam durante a gravação; os errados e o resto da lista aparecem", () => {
    expect(list).toContain("busy={guesses.busy}");
    expect(list).toContain("onPress={guesses.busy ? undefined :");
    expect(list).toContain("right: s.agree, off: s.wrongStop + s.late, wrong: s.phantom");
    expect(list).toContain("const more = review.pending.length - shown.length + review.waiting;");
  });
  it("a tela lê de novo quando chega palpite, quando o caderno muda e depois de responder ou desfazer", () => {
    expect(hook).toContain('inArray(shadowGuess.transition, ["board", "alight"])');
    expect(hook).toContain("return onGuesses(() => void reload()); }, [reload, observations]);");
    expect(hook.match(/await reload\(\)/g)).toHaveLength(2);
  });
  it("responder e desfazer passam pela fila do registro, e o caderno é relido depois", () => {
    expect(hook).toContain("exclusive(() => answerGuess(db, data, guess, given, now()))");
    expect(hook).toContain("exclusive(() => undoAnswer(db, result.token, now()))");
    expect(hook.match(/void refresh\(\)/g)).toHaveLength(2);
    expect(hook).toMatch(/action: \{ label: t\("toast\.action\.undo"\), run: \(\) => void undo\(result\) \}/);
  });
});

describe("textos", () => {
  it("a pergunta diz sempre palpite, e entre duas linhas pergunta qual foi", () => {
    for (const key of ["auto_trip.guess.board", "auto_trip.guess.board_which", "auto_trip.guess.alight", "auto_trip.guess.alight_which"] as const) expect(ptBR[key]).toMatch(/^Palpite: /);
    expect(t("auto_trip.guess.board_which", { lines: ["L1", "L9"].join(t("auto_trip.guess.or")) })).toBe("Palpite: você embarcou. L1 ou L9?");
    expect(t("auto_trip.score.board", { n: 12, goal: 30 })).toBe("Palpites de embarque conferidos: 12 de 30");
  });
});
