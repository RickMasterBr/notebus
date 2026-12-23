/// <reference types="node" />
/**
 * Aceite do contrato v1-e4-04 (ADR-0010 §2.3, D-552): o toque em Registrar cria e fecha a Jornada, por um conciliador único
 * (`reconcileJourneys`) chamado pelo `RegistroProvider`. Dados inventados (D-091); a rede está em `registroFixture.ts`.
 * Escrito pela coordenação antes do despacho (D-456): falha na base (o módulo não existe) e passa depois, sem alteração.
 * Quinta 08/10/2026, hora de verão (UTC+1): embarque às 08:12:30 na Arrabalde (posição 2 da L1, viagem das 08:10).
 */
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { selectLive } from "../db/query";
import { journey, journeyEvent } from "../db/schema";
import { type Fixture, THURSDAY, fixture, lineId, lisbon, stopId, tripIdOf } from "./registroFixture";
import { reconcileJourneys } from "./journeyFromRides";

const NOW = lisbon(THURSDAY, "08:20");
const journeys = (f: Fixture) => selectLive(f.db, journey);
const eventsOf = async (f: Fixture, id: string) =>
  (await selectLive(f.db, journeyEvent, eq(journeyEvent.journeyId, id))).sort((a, b) => a.at - b.at).map((e) => e.type);
const board = (f: Fixture) => f.registro.board({ stopId: stopId("A"), lineId: lineId("1"), at: lisbon(THURSDAY, "08:12", "30") });
const patternOf = (f: Fixture) => f.data.trips.find((t) => t.id === tripIdOf("1", "0810"))!.patternId;
const alight = (f: Fixture, rideId: string) =>
  f.registro.alight({ rideId, stopId: stopId("K"), patternId: patternOf(f), position: 5, at: lisbon(THURSDAY, "08:47") });

describe("Jornada por toque: o conciliador", () => {
  it("o embarque identificado abre exatamente uma Jornada a bordo, e rodar de novo não muda nada", async () => {
    const f = await fixture();
    const token = await board(f);
    await f.registro.refreshDeductions(Date.now());
    expect(await reconcileJourneys(f.db, NOW)).toEqual({ created: 1, closed: 0 });
    const [j] = await journeys(f);
    expect(j).toMatchObject({ state: "riding", outcome: null, rideId: token.rideId, boardedAt: lisbon(THURSDAY, "08:12", "30"), boardProvisional: false });
    expect(j!.boardPatternStopId).toBe(f.data.patternStopIds.get(`${patternOf(f)}:2`));
    expect(await eventsOf(f, j!.id)).toEqual(["board_tap"]);
    expect(await reconcileJourneys(f.db, NOW + 1_000)).toEqual({ created: 0, closed: 0 });
    expect(await journeys(f)).toHaveLength(1);
    expect(await eventsOf(f, j!.id)).toEqual(["board_tap"]);
  });

  it("sem ponto identificado ainda, não nasce Jornada; depois da dedução, nasce", async () => {
    const f = await fixture();
    await board(f);
    expect(await reconcileJourneys(f.db, NOW)).toEqual({ created: 0, closed: 0 });
    expect(await journeys(f)).toHaveLength(0);
    await f.registro.refreshDeductions(Date.now());
    expect(await reconcileJourneys(f.db, NOW)).toEqual({ created: 1, closed: 0 });
  });

  it("a descida conclui a Jornada como chegou (provisório da E4-1), com a paragem de descida", async () => {
    const f = await fixture();
    const token = await board(f);
    await f.registro.refreshDeductions(Date.now());
    await reconcileJourneys(f.db, NOW);
    const result = await alight(f, token.rideId);
    expect(result.ok).toBe(true);
    await f.registro.refreshDeductions(Date.now());
    expect(await reconcileJourneys(f.db, lisbon(THURSDAY, "08:48"))).toEqual({ created: 0, closed: 1 });
    const [j] = await journeys(f);
    expect(j).toMatchObject({ state: "done", outcome: "arrived", alightedAt: lisbon(THURSDAY, "08:47") });
    expect(j!.alightPatternStopId).toBe(f.data.patternStopIds.get(`${patternOf(f)}:5`));
    expect(await eventsOf(f, j!.id)).toEqual(["board_tap", "alight_tap", "place_reached"]);
    expect(await reconcileJourneys(f.db, lisbon(THURSDAY, "08:49"))).toEqual({ created: 0, closed: 0 });
  });

  it("desfazer o embarque encerra a Jornada como desistência", async () => {
    const f = await fixture();
    const token = await board(f);
    await f.registro.refreshDeductions(Date.now());
    await reconcileJourneys(f.db, NOW);
    await f.registro.undoBoard(token, lisbon(THURSDAY, "08:13"));
    expect(await reconcileJourneys(f.db, lisbon(THURSDAY, "08:14"))).toEqual({ created: 0, closed: 1 });
    const [j] = await journeys(f);
    expect(j).toMatchObject({ state: "done", outcome: "gave_up" });
    expect(await eventsOf(f, j!.id)).toEqual(["board_tap", "gave_up_tap"]);
  });

  it("a viagem que vence sem descida encerra a Jornada como expirada", async () => {
    const f = await fixture();
    await board(f);
    await f.registro.refreshDeductions(Date.now());
    await reconcileJourneys(f.db, NOW);
    expect(await f.registro.expire(lisbon(THURSDAY, "09:36"))).toBe(1);
    expect(await reconcileJourneys(f.db, lisbon(THURSDAY, "09:37"))).toEqual({ created: 0, closed: 1 });
    const [j] = await journeys(f);
    expect(j).toMatchObject({ state: "done", outcome: "expired" });
    expect(await eventsOf(f, j!.id)).toEqual(["board_tap", "ride_expired"]);
  });

  it("desfazer a descida reabre a viagem: nasce uma Jornada nova e a antiga fica concluída", async () => {
    const f = await fixture();
    const token = await board(f);
    await f.registro.refreshDeductions(Date.now());
    await reconcileJourneys(f.db, NOW);
    const result = await alight(f, token.rideId);
    if (!result.ok) throw new Error("descida recusada");
    await f.registro.refreshDeductions(Date.now());
    await reconcileJourneys(f.db, lisbon(THURSDAY, "08:48"));
    await f.registro.undoAlight(result.token, lisbon(THURSDAY, "08:49"));
    expect(await reconcileJourneys(f.db, lisbon(THURSDAY, "08:50"))).toEqual({ created: 1, closed: 0 });
    const all = await journeys(f);
    expect(all.map((j) => j.state).sort()).toEqual(["done", "riding"]);
    expect(await reconcileJourneys(f.db, lisbon(THURSDAY, "08:51"))).toEqual({ created: 0, closed: 0 });
  });

  it("a viagem que já estava fechada antes do conciliador não ganha Jornada (sem retroativo)", async () => {
    const f = await fixture();
    const token = await board(f);
    await f.registro.refreshDeductions(Date.now());
    const result = await alight(f, token.rideId);
    expect(result.ok).toBe(true);
    await f.registro.refreshDeductions(Date.now());
    expect(await reconcileJourneys(f.db, lisbon(THURSDAY, "08:48"))).toEqual({ created: 0, closed: 0 });
    expect(await journeys(f)).toHaveLength(0);
  });
});

describe("Jornada por toque: a ligação (guarda de ligação)", () => {
  const provider = readFileSync(new URL("./RegistroProvider.tsx", import.meta.url), "utf8");
  const between = (from: string, to: string) => provider.slice(provider.indexOf(from), provider.indexOf(to, provider.indexOf(from)));
  it("o RegistroProvider concilia dentro de registro.exclusive, uma rodada por vez, e sem derrubar o registro", () => {
    expect(provider).toContain('from "./journeyFromRides"');
    expect(provider.match(/reconcileJourneys\(/g)).toHaveLength(1);
    const reconcile = between("const reconcile = useCallback", "const settle = useCallback");
    expect(reconcile).toContain("registro.exclusive(() => reconcileJourneys(db, nowRef.current()))");
    expect(reconcile).toContain("catch");
  });
  it("concilia depois da dedução, depois do fechamento da viagem vencida na abertura e quando a viagem vence com o app aberto", () => {
    const settle = between("const settle = useCallback", "useEffect(() => {\n    void reload();");
    expect(settle.indexOf("await reconcile()")).toBeGreaterThan(settle.indexOf("registro.refreshDeductions"));
    const opening = between("const scheduleReady = schedule.status", '// "Ajustar" da confirmação');
    expect(opening.indexOf("await reconcile()")).toBeGreaterThan(opening.indexOf("registro.expire"));
    const expiring = between("const expire = useCallback", "// Tique do relógio");
    expect(expiring.indexOf("await reconcile()")).toBeGreaterThan(expiring.indexOf("registro.expire"));
    expect(provider.match(/await reconcile\(\)/g)).toHaveLength(6); // e nos dois Desfazer do embarque e em "Não embarquei" (v1-e4-13)
  });
});
