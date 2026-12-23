// Aceite do contrato v1-e4-08b, parte 2: conferência, placar, gravação no caderno e Desfazer, sobre o registro de verdade.
// Rede inventada (D-091). Escrito pela coordenação; o worker não o altera.
import type { Guess } from "@notebus/domain";
import { describe, expect, it } from "vitest";
import { selectLive } from "../db/query";
import { observation, ride, shadowGuess } from "../db/schema";
import { receiveGuesses } from "./autoTripGuesses";
import { type GuessAnswer, answerGuess, otherStops, undoAnswer } from "./guessAnswers";
import { BOARD_GOAL, type PendingGuess, autoTripRowValue, reviewGuesses } from "./guessReview";
import { THURSDAY, fixture, lineId, lisbon, stopId } from "./registroFixture";
import { patternStopKey } from "./schedule";

type Kind = "board" | "alight";
const at = (hhmm: string, ss = "00") => lisbon(THURSDAY, hhmm, ss);
const NOW = at("12:00");
const SEC = 1000, MIN = 60_000;

async function setup() {
  const f = await fixture();
  const routeOf = (code: string) => [...f.data.patternLineId].find(([, id]) => id === lineId(code))![0];
  const stopRef = (code: string, position: number) => ({ patternStopId: f.data.patternStopIds.get(patternStopKey(routeOf(code), position))!, position });
  /**
   * Um palpite por linha dada: `[["1", 2], ["2", 1]]` = "1 ou 2?". `onset` = a hora do embarque a que ele pertence.
   * `late` e `lateOnset` = quantos ms a conta desta linha difere, na hora do palpite e na do embarque.
   */
  const guess = (transition: Kind, atMs: number, lines: [code: string, position: number, late?: number, lateOnset?: number][], onset = atMs) =>
    receiveGuesses(f.db, {
      watchingSinceMs: 1,
      guesses: lines.map(([code, position, late = 0, lateOnset = late]): Guess => ({
        routeId: routeOf(code), ambiguous: lines.length > 1, transition, atMs: atMs + late, detectedAtMs: atMs + MIN, stop: stopRef(code, position),
        wouldBe: transition === "board" ? "riding" : "walking_to_place", vehicle: { onsetAtMs: onset + lateOnset } as unknown as Guess["vehicle"],
      })),
    });
  const rows = () => selectLive(f.db, shadowGuess);
  const review = async () => reviewGuesses(await rows(), await selectLive(f.db, observation), f.data);
  const book = async () => ({ observations: await selectLive(f.db, observation), rides: await selectLive(f.db, ride) });
  const answer = (g: PendingGuess, given: GuessAnswer, now = NOW) => f.registro.exclusive(() => answerGuess(f.db, f.data, g, given, now));
  const undo = (token: Parameters<typeof undoAnswer>[1], now = NOW + MIN) => f.registro.exclusive(() => undoAnswer(f.db, token, now));
  const board = (code: string, when: number, stop: "A" | "S" = "A") => f.registro.board({ stopId: stopId(stop), lineId: lineId(code), at: when });
  return { ...f, guess, review, book, answer, undo, board, rows };
}
const score = (s: { n: number; agree: number; wrongStop: number; late: number; phantom: number }) => [s.n, s.agree, s.wrongStop + s.late, s.phantom];
const yes = (g: PendingGuess, i = 0): GuessAnswer => ({ answer: "yes", choice: g.choices[i]! });

describe("o que pede conferência", () => {
  it("palpite com registro por toque da mesma linha a até 10 min conta sozinho; os outros pedem", async () => {
    const a = await setup();
    await a.board("1", at("08:12"));
    await a.guess("board", at("08:12", "40"), [["1", 2]]);
    await a.guess("board", at("08:42", "10"), [["1", 2]]);
    const r = await a.review();
    expect(r.pending).toMatchObject([{ kind: "board", at: at("08:42", "10"), choices: [{ line: "1", stopName: "Arrabalde Inventado" }] }]);
    expect(score(r.board)).toEqual([1, 1, 0, 0]);
    expect(score(r.alight)).toEqual([0, 0, 0, 0]);
  });

  it("no limite dos 10 min ainda bate, com outra hora; um segundo depois pede conferência", async () => {
    for (const [extra, expected] of [[0, [1, 0, 1, 0]], [SEC, [0, 0, 0, 0]]] as const) {
      const a = await setup();
      await a.board("1", at("08:12"));
      await a.guess("board", at("08:22") + extra, [["1", 2]]);
      expect(score((await a.review()).board)).toEqual(expected);
    }
  });

  it("outra paragem conta como outra paragem; outra linha não bate", async () => {
    const a = await setup();
    await a.board("1", at("08:10"), "S");
    await a.guess("board", at("08:10", "20"), [["1", 2]]);
    expect(score((await a.review()).board)).toEqual([1, 0, 1, 0]);
    const b = await setup();
    await b.board("2", at("08:12"));
    await b.guess("board", at("08:12"), [["1", 2]]);
    expect((await b.review()).pending).toHaveLength(1);
  });

  it("um registro serve a um palpite só, o mais perto; registro confirmado não vale como toque", async () => {
    const a = await setup();
    await a.board("1", at("08:12"));
    await a.guess("board", at("08:15"), [["1", 2]]);
    await a.guess("board", at("08:13"), [["1", 2]]);
    const r = await a.review();
    expect(r.pending.map((p) => p.at)).toEqual([at("08:15")]);
    expect((await a.answer(r.pending[0]!, yes(r.pending[0]!)))!.outcome).toBe("already");
    const b = await setup();
    await b.guess("board", at("08:12"), [["1", 2]]);
    const g = (await b.review()).pending[0]!;
    await b.answer(g, yes(g));
    await b.guess("board", at("08:14"), [["1", 2]]);
    expect((await b.review()).pending).toHaveLength(1);
  });

  it("chegada à paragem fica guardada, mas não pede conferência nem conta", async () => {
    const a = await setup();
    await a.guess("reach_stop" as Kind, at("08:05"), [["1", 2]]);
    const r = await a.review();
    expect([await a.rows().then((x) => x.length), r.pending.length, r.waiting, r.board.n + r.alight.n]).toEqual([1, 0, 0, 0]);
  });

  it("a descida espera a resposta do embarque dela", async () => {
    const a = await setup();
    await a.guess("board", at("08:12"), [["1", 2]]);
    await a.guess("alight", at("08:44"), [["1", 5]], at("08:12"));
    let r = await a.review();
    expect([r.pending.map((p) => p.kind), r.waiting]).toEqual([["board"], 1]);
    expect(autoTripRowValue("watching", r)).toBe("Observando · 2 palpites");
    await a.answer(r.pending[0]!, yes(r.pending[0]!));
    r = await a.review();
    expect([r.pending.map((p) => p.kind), r.waiting]).toEqual([["alight"], 0]);
    expect(autoTripRowValue("watching", r)).toBe("Observando · 1 palpite");
    expect([autoTripRowValue("off", null), autoTripRowValue("watching", await (await setup()).review())]).toEqual(["Desligada", "Observando"]);
  });

  it("percurso que não existe mais não pede nada, e o que já foi respondido continua no placar", async () => {
    const a = await setup();
    await a.guess("board", at("08:12"), [["1", 2]]);
    await a.guess("board", at("08:42"), [["1", 2]]);
    const g = (await a.review()).pending[0]!;
    await a.answer(g, { answer: "no" });
    const r = reviewGuesses(await a.rows(), [], { ...a.data, patternStopById: new Map() });
    expect([r.pending.length, score(r.board)]).toEqual([0, [1, 0, 0, 1]]);
  });
});

describe("linhas de mesmo caminho", () => {
  const both: [string, number][] = [["1", 2], ["2", 1]];
  it("pergunta qual foi, só conta depois da resposta e grava a linha escolhida; a descida já vem com ela", async () => {
    const a = await setup();
    await a.guess("board", at("08:31"), both);
    await a.guess("alight", at("08:51"), [["1", 5], ["2", 2]], at("08:31"));
    const g = (await a.review()).pending[0]!;
    expect(g.choices.map((c) => c.line)).toEqual(["1", "2"]);
    expect((await a.review()).board.n).toBe(0);
    await a.answer(g, yes(g, 1));
    expect((await a.book()).observations).toMatchObject([{ lineId: lineId("2"), stopId: stopId("A"), kind: "boarded" }]);
    const r = await a.review();
    expect(score(r.board)).toEqual([1, 1, 0, 0]);
    expect(r.pending).toMatchObject([{ kind: "alight", choices: [{ line: "2", stopId: stopId("K") }] }]);
  });

  it("dois percursos da mesma linha não viram pergunta", async () => {
    const a = await setup();
    await a.guess("board", at("08:31"), both);
    const data = { ...a.data, patternLineId: new Map([...a.data.patternLineId.keys()].map((id) => [id, lineId("1")])) };
    expect(reviewGuesses(await a.rows(), [], data).pending[0]!.choices.map((c) => c.line)).toEqual(["1"]);
  });

  it("o registro por toque de uma delas responde sozinho, também pela descida", async () => {
    const a = await setup();
    await a.board("2", at("08:31"));
    await a.guess("board", at("08:31", "20"), both);
    await a.guess("alight", at("08:51"), [["1", 5], ["2", 2]], at("08:31", "20"));
    const r = await a.review();
    expect([score(r.board), r.waiting]).toEqual([[1, 1, 0, 0], 0]);
    expect(r.pending[0]!.choices.map((c) => c.line)).toEqual(["2"]);
  });
});

describe("um embarque, uma pergunta e uma conta, mesmo com a hora de cada linha diferente", () => {
  const both = (late: number): [string, number, number?][] => [["1", 2], ["2", 1, late]];

  it("com toque numa das linhas, nenhuma pergunta e 1 certo; sem toque, uma pergunta só, e a linha escolhida entra com a hora dela", async () => {
    for (const late of [1, 300, 2000, 50_000]) {
      const a = await setup();
      await a.board("1", at("08:31"));
      await a.guess("board", at("08:31"), both(late));
      let r = await a.review();
      expect([r.pending.length, score(r.board)]).toEqual([0, [1, 1, 0, 0]]);

      const b = await setup();
      await b.guess("board", at("08:31"), [["1", 2]]);
      await b.guess("board", at("08:31"), [["2", 1, late]]);
      r = await b.review();
      expect(r.pending.map((p) => p.choices.map((c) => [c.line, c.at]))).toEqual([[["1", at("08:31")], ["2", at("08:31") + late]]]);
        const asked = r.pending[0]!, done = (await b.answer(asked, yes(asked, 1)))!;
      await b.undo(done.token);
      expect(await b.rows()).toMatchObject([{ answer: null, patternStopId: asked.choices[0]!.patternStopId }]);
      await b.answer(asked, yes(asked, 1));
      expect((await b.book()).observations).toMatchObject([{ lineId: lineId("2"), observedAt: at("08:31") + late }]);
      r = await b.review();
      expect([r.pending.length, score(r.board)]).toEqual([0, [1, 1, 0, 0]]);
    }
  });

  it("o registro por toque é comparado com a hora da linha dele", async () => {
    const a = await setup();
    await a.board("2", at("08:32", "30"));
    await a.guess("board", at("08:31"), both(50_000));
    expect(score((await a.review()).board)).toEqual([1, 1, 0, 0]);
    // 10 min 30 s depois da primeira linha, mas 9 min 40 s depois da linha tocada: ainda bate.
    const b = await setup();
    await b.board("2", at("08:41", "30"));
    await b.guess("board", at("08:31"), both(50_000));
    expect(score((await b.review()).board)).toEqual([1, 0, 1, 0]);
  });

  it("a descida que veio só da segunda linha acha o embarque: espera por ele e entra na viagem dela", async () => {
    const a = await setup();
    await a.guess("board", at("08:31"), both(50_000));
    await a.guess("alight", at("08:51"), [["2", 2, 700, 50_000]], at("08:31"));
    let r = await a.review();
    expect([r.pending.map((p) => p.kind), r.waiting]).toEqual([["board"], 1]);
    await a.answer(r.pending[0]!, yes(r.pending[0]!, 1));
    r = await a.review();
    expect(r.pending).toMatchObject([{ kind: "alight", choices: [{ line: "2", at: at("08:51") + 700 }] }]);
    expect((await a.answer(r.pending[0]!, yes(r.pending[0]!)))!.outcome).toBe("recorded");
    expect((await a.book()).observations.find((o) => o.kind === "alighted")).toMatchObject({ lineId: lineId("2"), observedAt: at("08:51") + 700 });
  });

  it("a descida acha o embarque também pela hora da última opção, longe da primeira", async () => {
    const a = await setup();
    await a.guess("board", at("08:31"), [["1", 2], ["2", 1, 50_000], ["3", 1, 100_000]]);
    await a.guess("alight", at("08:51"), [["3", 4, 0, 100_000]], at("08:31"));
    const r = await a.review();
    expect([r.pending.map((p) => p.choices.length), r.waiting]).toEqual([[3], 1]);
  });

  it("dois 'Foi isso' no mesmo embarque contam 1 certo e gravam 1 registro; o mesmo na descida", async () => {
    const a = await setup();
    await a.guess("board", at("08:12"), [["1", 2]]);
    await a.guess("board", at("08:15"), [["1", 2]]);
    for (const g of (await a.review()).pending) await a.answer(g, yes(g));
    expect(score((await a.review()).board)).toEqual([1, 1, 0, 0]);
    expect((await a.book()).observations).toHaveLength(1);
    await a.guess("alight", at("08:44"), [["1", 5]], at("08:12"));
    await a.guess("alight", at("08:47"), [["1", 5]], at("08:12"));
    for (const g of (await a.review()).pending) await a.answer(g, yes(g));
    expect(score((await a.review()).alight)).toEqual([1, 1, 0, 0]);
    expect((await a.book()).observations).toHaveLength(2);
  });

  it("'Foi isso' num segundo palpite do embarque que você registrou por toque não conta de novo", async () => {
    const a = await setup();
    await a.board("1", at("08:12"));
    await a.guess("board", at("08:12"), [["1", 2]]);
    await a.guess("board", at("08:15"), [["1", 2]]);
    const g = (await a.review()).pending[0]!;
    await a.answer(g, yes(g));
    expect(score((await a.review()).board)).toEqual([1, 1, 0, 0]);
  });

  it("trocar de ônibus depressa são dois embarques: com a descida no meio, os dois são gravados e contam 2", async () => {
    for (const order of [[0, 1], [1, 0]]) {
      const a = await setup();
      await a.guess("board", at("08:12"), [["1", 2]]);
      await a.guess("alight", at("08:16"), [["1", 3]], at("08:12"));
      await a.guess("board", at("08:18"), [["2", 1]]);
      const boards = (await a.review()).pending.filter((p) => p.kind === "board");
      expect(boards.map((p) => p.at)).toEqual([at("08:18"), at("08:12")]);
      for (const i of order) expect((await a.answer(boards[i]!, yes(boards[i]!)))!.outcome).toBe("recorded");
      expect(score((await a.review()).board)).toEqual([2, 2, 0, 0]);
      expect((await a.book()).observations).toHaveLength(2);
    }
  });

  it("descida negada não separa: sem ela, são o mesmo embarque", async () => {
    const a = await setup();
    await a.guess("alight", at("08:13"), [["1", 3]], at("07:00"));
    const no = (await a.review()).pending[0]!;
    await a.answer(no, { answer: "no" });
    await a.guess("board", at("08:12"), [["1", 2]]);
    await a.guess("board", at("08:15"), [["1", 2]]);
    for (const g of (await a.review()).pending) await a.answer(g, yes(g));
    expect(score((await a.review()).board)).toEqual([1, 1, 0, 0]);
  });

  it("dado estranho não quebra a tela nem vira pergunta; a meta é 30", async () => {
    const a = await setup();
    await a.guess("board", at("08:12"), [["1", 2]]);
    const rows = (await a.rows()).map((r) => ({ ...r, evidenceJson: '{"options":[null]}' }));
    const r = reviewGuesses([...rows, { ...rows[0]!, id: "x", transition: "alight" }], [], a.data);
    expect([r.pending.length, r.waiting, r.board.n]).toEqual([0, 0, 0]);
    expect(BOARD_GOAL).toBe(30);
  });
});

describe("responder", () => {
  it("'Foi isso' no embarque grava com a hora do palpite, origem confirmada e viagem fechada; a dedução acha a viagem; a viagem em curso não muda", async () => {
    const a = await setup();
    const open = await a.board("2", at("11:50"));
    await a.guess("board", at("08:12", "30"), [["1", 2]]);
    const g = (await a.review()).pending[0]!;
    const done = (await a.answer(g, yes(g)))!;
    expect(done.outcome).toBe("recorded");
    await a.registro.refreshDeductions(NOW);
    const { observations, rides } = await a.book();
    expect(observations.find((o) => o.id === done.token.observationId)).toMatchObject({
      stopId: stopId("A"), lineId: lineId("1"), observedAt: at("08:12", "30"), recordedAt: NOW, kind: "boarded", mode: "later", origin: "confirmed", uncertaintyS: null, gpsLat: null, matchStatus: "auto",
    });
    expect(rides.map((x) => [x.id === open.rideId, x.status])).toEqual(expect.arrayContaining([[true, "open"], [false, "closed"]]));
    expect(score((await a.review()).board)).toEqual([1, 1, 0, 0]);
  });

  it("'Foi isso' na descida entra na viagem do caderno; na aberta, fecha; e o Desfazer devolve a viagem como estava", async () => {
    const a = await setup();
    const b = await a.board("1", at("08:12"));
    await a.guess("alight", at("08:44", "20"), [["1", 5]], at("08:12"));
    const g = (await a.review()).pending[0]!;
    const done = (await a.answer(g, yes(g)))!;
    expect([done.outcome, done.minutes]).toEqual(["recorded", 32]);
    let { observations, rides } = await a.book();
    expect(observations.find((o) => o.kind === "alighted")).toMatchObject({ rideId: b.rideId, stopId: stopId("K"), observedAt: at("08:44", "20"), origin: "confirmed", mode: "later" });
    expect(rides).toMatchObject([{ id: b.rideId, status: "closed", alightingObservationId: done.token.observationId }]);
    expect(score((await a.review()).alight)).toEqual([1, 1, 0, 0]);
    await a.undo(done.token);
    ({ observations, rides } = await a.book());
    expect(observations.map((o) => o.kind)).toEqual(["boarded"]);
    expect(rides).toMatchObject([{ status: "open", alightingObservationId: null }]);
    expect((await a.review()).pending.map((p) => p.id)).toEqual([g.id]);
  });

  it("'Desci em outra' oferece só as paragens depois do embarque, sem a do palpite, e grava a escolhida", async () => {
    const a = await setup();
    await a.board("1", at("08:12"));
    await a.guess("alight", at("08:44"), [["1", 5]], at("08:12"));
    const g = (await a.review()).pending[0]!;
    const { observations, rides } = await a.book();
    const stops = otherStops(rides, observations, a.data, g.choices[0]!)!;
    expect(stops.map((s) => s.position)).toEqual([3, 4, 6, 7]);
    expect((await a.answer(g, { answer: "other_stop", choice: g.choices[0]!, stop: stops[1]! }))!.outcome).toBe("recorded");
    expect((await a.book()).observations.find((o) => o.kind === "alighted")).toMatchObject({ stopId: stopId("C"), origin: "confirmed" });
    expect(score((await a.review()).alight)).toEqual([1, 0, 1, 0]);
  });

  it("'Não foi' conta como erro e não grava nada; desfeito, volta para conferir", async () => {
    const a = await setup();
    await a.guess("board", at("08:12"), [["1", 2]]);
    const g = (await a.review()).pending[0]!;
    const done = (await a.answer(g, { answer: "no" }))!;
    expect((await a.book()).observations).toEqual([]);
    expect(score((await a.review()).board)).toEqual([1, 0, 0, 1]);
    await a.undo(done.token);
    const r = await a.review();
    expect([r.pending.length, r.board.n]).toEqual([1, 0]);
  });

  it("nunca duplica: toque repetido, registro de outra linha na mesma hora e descida sem viagem não gravam", async () => {
    const a = await setup();
    await a.guess("board", at("08:12"), [["1", 2]]);
    const g = (await a.review()).pending[0]!;
    const twice = await Promise.all([a.answer(g, yes(g)), a.answer(g, yes(g))]);
    expect(twice[1]).toBeNull();
    expect((await a.book()).observations).toHaveLength(1);

    const b = await setup();
    await b.board("2", at("08:12"));
    await b.guess("board", at("08:13"), [["1", 2]]);
    const h = (await b.review()).pending[0]!;
    expect((await b.answer(h, yes(h)))!.outcome).toBe("already");
    expect((await b.book()).observations).toHaveLength(1);

    const c = await setup();
    await c.guess("alight", at("08:44"), [["1", 5]]);
    const k = (await c.review()).pending[0]!;
    expect(otherStops([], [], c.data, k.choices[0]!)).toBeNull();
    expect((await c.answer(k, yes(k)))!.outcome).toBe("no_ride");
    expect((await c.book()).observations).toEqual([]);
    expect(score((await c.review()).alight)).toEqual([1, 1, 0, 0]);
  });

  it("a descida não entra em viagem que começou depois, há mais de 3 h, de outra linha ou já com descida", async () => {
    for (const [code, when] of [["1", "08:45"], ["1", "05:43"], ["2", "08:30"]] as const) {
      const a = await setup();
      await a.board(code, at(when));
      await a.guess("alight", at("08:44"), [["1", 5]]);
      const g = (await a.review()).pending[0]!;
      expect((await a.answer(g, yes(g)))!.outcome).toBe("no_ride");
      expect((await a.book()).observations).toHaveLength(1);
    }
    const b = await setup();
    const first = await b.board("1", at("08:12"));
    await b.guess("alight", at("08:44"), [["1", 5]], at("08:12"));
    const g = (await b.review()).pending[0]!;
    const route = g.choices[0]!.patternId;
    await b.registro.alight({ rideId: first.rideId, stopId: stopId("E"), patternId: route, position: 3, at: at("08:23") });
    const before = await b.book();
    expect((await b.answer(g, yes(g)))!.outcome).toBe("no_ride");
    expect(await b.book()).toEqual(before);
  });

  it("exatamente 3 h depois ainda entra na viagem; em viagem dispensada, não", async () => {
    for (const [dismissed, outcome] of [[false, "recorded"], [true, "no_ride"]] as const) {
      const a = await setup();
      await a.board("1", at("05:44"));
      if (dismissed) await a.db.update(ride).set({ status: "dismissed" });
      await a.guess("alight", at("08:44"), [["1", 5]]);
      const g = (await a.review()).pending[0]!;
      expect((await a.answer(g, yes(g)))!.outcome).toBe(outcome);
    }
  });

  it("com outro embarque da linha depois, a descida entra na viagem que já tinha começado", async () => {
    const a = await setup();
    const first = await a.board("1", at("08:12"));
    await a.board("1", at("09:00"));
    await a.guess("alight", at("08:44"), [["1", 5]], at("08:12"));
    const g = (await a.review()).pending[0]!;
    await a.answer(g, yes(g));
    expect((await a.book()).observations.find((o) => o.kind === "alighted")).toMatchObject({ rideId: first.rideId });
  });

  it("falha no meio não deixa metade: sem resposta e sem registro", async () => {
    const a = await setup();
    await a.guess("board", at("08:12"), [["1", 2]]);
    const g = (await a.review()).pending[0]!;
    await a.raw.exec("CREATE TRIGGER falha BEFORE UPDATE ON shadow_guess BEGIN SELECT RAISE(ABORT, 'x'); END");
    await expect(a.answer(g, yes(g))).rejects.toThrow();
    expect(await a.book()).toEqual({ observations: [], rides: [] });
    expect((await a.review()).pending).toHaveLength(1);
  });

  it("desfazer o embarque confirmado tira o registro e a viagem; com descida já gravada nela, recusa", async () => {
    const a = await setup();
    await a.guess("board", at("08:12"), [["1", 2]]);
    await a.guess("alight", at("08:44"), [["1", 5]], at("08:12"));
    const g = (await a.review()).pending[0]!;
    const first = (await a.answer(g, yes(g)))!;
    await a.undo(first.token);
    expect(await a.book()).toEqual({ observations: [], rides: [] });
    expect((await a.rows()).find((r) => r.id === g.id)).toMatchObject({ answer: null, answeredAt: null, patternStopId: g.choices[0]!.patternStopId });
    const again = (await a.answer(g, yes(g)))!;
    const h = (await a.review()).pending[0]!;
    await a.answer(h, yes(h));
    await expect(a.undo(again.token)).rejects.toThrow();
    expect((await a.book()).observations).toHaveLength(2);
  });
});

describe("apagar e editar registros não estragam o placar", () => {
  it("sem o registro que batia, o palpite volta para conferir; restaurado, volta a contar", async () => {
    const a = await setup();
    const b = await a.board("1", at("08:12"));
    await a.guess("board", at("08:12", "10"), [["1", 2]]);
    const { token } = await a.registro.remove(b.observationId, NOW);
    let r = await a.review();
    expect([r.board.n, r.pending.length]).toEqual([0, 1]);
    await a.registro.restore(token, NOW);
    r = await a.review();
    expect([score(r.board), r.pending.length]).toEqual([[1, 1, 0, 0], 0]);
    await a.registro.edit(b.observationId, { observedAt: at("09:00") }, NOW);
    r = await a.review();
    expect([r.board.n, r.pending.length]).toEqual([0, 1]);
  });

  it("a resposta dada fica: apagar ou editar o registro confirmado não muda a conta nem pergunta de novo", async () => {
    const a = await setup();
    await a.guess("board", at("08:12"), [["1", 2]]);
    const g = (await a.review()).pending[0]!;
    const done = (await a.answer(g, yes(g)))!;
    await a.registro.edit(done.token.observationId!, { observedAt: at("08:20") }, NOW);
    expect(score((await a.review()).board)).toEqual([1, 1, 0, 0]);
    await a.registro.remove(done.token.observationId!, NOW);
    const r = await a.review();
    expect([score(r.board), r.pending.length]).toEqual([[1, 1, 0, 0], 0]);
  });

  it("um 'Não foi' continua erro mesmo com um registro por toque perto, e não gasta esse registro", async () => {
    const a = await setup();
    await a.guess("board", at("08:12"), [["1", 2]]);
    await a.answer((await a.review()).pending[0]!, { answer: "no" });
    await a.board("1", at("08:12"));
    expect(score((await a.review()).board)).toEqual([1, 0, 0, 1]);
    await a.guess("board", at("08:14"), [["1", 2]]);
    const r = await a.review();
    expect([score(r.board), r.pending.length]).toEqual([[2, 0, 1, 1], 0]);
  });
});
