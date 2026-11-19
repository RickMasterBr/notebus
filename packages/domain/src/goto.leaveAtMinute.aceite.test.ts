/**
 * Aceite do contrato v1-e2-19 (P0-9 da P0): no minuto exato de "sair às" o cartão já diz "sair agora".
 * Escrito pela coordenação antes do despacho; tem de falhar na base e passar depois do conserto.
 * Mesma rede e mesma viagem de goto.leaveLate.test.ts: L1 das 08:10, esteja às 08:06, sair às 07:58 (8 min a pé).
 */
import { describe, expect, it } from "vitest";
import { busCandidates, type BusOption, type GotoInput } from "./goto.ts";
import { formatServiceMinute } from "./serviceMinute.ts";
import { P1, TRIPS as ALL_TRIPS, VALID_FROM, at } from "./testing/e03Network.ts";

const WED = "2026-10-07";
const TRIPS = ALL_TRIPS.filter((t) => t.id.includes("/weekday/"));
const OPTION: BusOption = {
  id: "casa-facul-l1",
  pattern: P1,
  boardPosition: 2,
  alightPosition: 10,
  walkToBoard: { min: 8, max: null },
  walkAfterAlight: { min: 5, max: null },
  rideMinutes: [],
};
const input = (h: number, m: number): GotoInput => ({
  busOptions: [OPTION],
  walk: null,
  trips: TRIPS,
  records: [],
  now: at(WED, h, m),
  serviceDate: WED,
  dayType: "weekday",
  validFrom: () => VALID_FROM,
});
const t0810 = (h: number, m: number) =>
  busCandidates(OPTION, input(h, m)).find((c) => formatServiceMinute(c.beAtStop) === "08:06");

describe("aceite P0-9: sair agora no minuto exato de sair às", () => {
  it("a viagem tem sair às 07:58", () => {
    expect(formatServiceMinute(t0810(7, 50)!.leaveAt)).toBe("07:58");
  });

  it("um minuto antes ainda não é sair agora", () => {
    expect(t0810(7, 57)!.leaveAtPassed).toBe(false);
  });

  it("no minuto exato de sair às já é sair agora", () => {
    expect(t0810(7, 58)!.leaveAtPassed).toBe(true);
  });

  it("depois de sair às continua sendo sair agora", () => {
    expect(t0810(7, 59)!.leaveAtPassed).toBe(true);
    expect(t0810(8, 6)!.leaveAtPassed).toBe(true);
  });
});
