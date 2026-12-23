/// <reference types="node" />
// Aceite do contrato v1-e4-13 (D-572, D-573, D-574, D-577): ligações da "A pé" e da Concluída, no Início, na tela cheia e no mapa.
// Guarda de texto: não prova o aparelho. Escrito pela coordenação; o worker não o altera.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) =>
  readFileSync(join(__dirname, "..", rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[\s;{(,])\/\/.*$/gm, "$1")
    .replace(/\s+/g, " ");

const home = read("sheets/HomeSheet.tsx");
const hook = read("sheets/useHomeJourney.ts");
const screen = read("sheets/TripScreen.tsx");
const card = read("ui/JourneyCard.tsx");
const bar = read("ui/DoorToDoorBar.tsx");
const map = read("screens/MapBackdrop.tsx");
const route = read("screens/useWalkRoute.ts");

describe("os botões", () => {
  it("Cheguei, Fechar e Como chegar fazem o que dizem, e todo toque no cartão passa pela trava comum", () => {
    expect(hook).toMatch(/case "arrived": void journeyTaps\.arrive\(\); return;/);
    expect(hook).toMatch(/case "close": void journeyTaps\.close\(\); return;/);
    expect(hook).toContain("void Linking.openURL(walkDirectionsUrl(Platform.OS, {");
    expect(card).toContain("useCardHold(buttonPlaces(card, ");
    expect(card).toContain("onPress={() => guarded(onPress)}");
    expect(card).toContain("onPress={() => guarded(onOpen)}");
  });

  it("tocar no cartão: na A pé baixa a gaveta e enquadra; na Concluída abre a viagem em Registros; no resto, a tela cheia", () => {
    expect(home).toMatch(/if \(target\?\.kind === "map"\) \{ if \(state\.detent !== 0\) collapseHome\(\); requestWalkFrame\(\); \} else if \(target\?\.kind === "record"\) dispatch\(\{ type: "push", sheet: \{ kind: "recordTrip", boardingId: target\.boardingId \} \}\); else openTripScreen\(\);/);
    expect(home).toContain("onOpen={target ? openCard : undefined}");
    expect(card).toContain('card.moment === "done" ? t("journey.done.hint") : card.moment === "to_place" ? undefined : t("journey.card.hint")');
  });

  it("entre a descida e a A pé o cartão a bordo não some", () => {
    expect(hook).toContain("if (!after.settling) last.current = { card: current, trip: openTrip }; const { card, trip } = last.current;");
  });
});

describe("a Concluída", () => {
  it("o resumo no cartão e, na tela cheia, um trecho por linha com início e fim", () => {
    expect(card).toContain("{card.summary ? ( <DoorToDoorBar summary={card.summary} width={inner} />");
    expect(card).toContain("{card.summary && full ? <LegRows legs={card.summary.legs} /> : null}");
    expect(bar).toContain("{leg.hours}</Text>");
    expect(bar).not.toMatch(/onLayout|nativeEvent/);
  });
});

describe("a tela cheia depois da descida", () => {
  it("com o Vou neste leva ao mapa do Início, uma vez só; sem ele, Viagem concluída por 2 s, como sempre", () => {
    expect(screen).toContain("if (leftRef.current) return; leftRef.current = true; close();");
    expect(screen).toMatch(/collapseHome\(\); requestWalkFrame\(\);/);
    expect(screen).toMatch(/if \(planned\) \{[^}]*goToMap\(\); return; \} setDoneText\(text\);[^}]*setTimeout\(\(\) => close\(\), DONE_MS\);/);
    expect(screen).toContain("const planned = plan !== null && saved?.rideId != null;");
    expect(screen).toContain('if (moment === "to_place" && !isAlighting()) goToMap();');
  });
});

describe("o mapa do Início", () => {
  it("sem a vista a pé não desenha nem enquadra nada", () => {
    expect(map).toMatch(/\{walk \? \( <GeoJSONSource id="walk-route" data=\{walk\.geojson\}>[^]*?<\/GeoJSONSource> \) : null\}/);
    expect(map).toContain('if (walkCamera.current.phase !== "walking" || mapSheetOpen || opening === null) return;');
    expect(route).toContain("if (journeyId === null) return;");
  });

  it("volta à câmera de antes, e a vista não grava a posição do mapa", () => {
    expect(map).toContain("if (before) cameraRef.current?.fitBounds(before.bounds,");
    const handler = map.slice(map.indexOf("const handleRegionDidChange"), map.indexOf("writeLastMapPosition(db, point"));
    expect(handler).toContain("if (!seen.save) return;");
  });

  it("a posição só vive na memória: nada é gravado e o diagnóstico não leva coordenada", () => {
    for (const code of [route, read("data/walkRoute.ts"), read("data/walkCamera.ts"), read("data/walkFrameRequest.ts")]) {
      expect(code).not.toMatch(/sharedDb|\.\.\/db|AsyncStorage|recordDiagEvent|console\./);
    }
    const events = map.match(/recordDiagEvent\(`a pe [^`]*`\)/g) ?? [];
    expect(events).toHaveLength(2);
    for (const event of events) expect(event).not.toMatch(/lat|lon|bounds|center/);
  });

  it("relê a posição só na vista e só com o app aberto, e nunca pede permissão", () => {
    expect(route).toContain('if (AppState.currentState === "active") void store.warm();');
    expect(route).toContain("return () => clearInterval(id);");
    expect(route).not.toMatch(/askOnce|request/);
  });
});

describe("item 0: os três achados do parecer do v1-e4-12", () => {
  const provider = read("data/RegistroProvider.tsx");

  it("Desfazer do embarque e Não embarquei conciliam a Jornada antes de reler, para o cartão não sumir", () => {
    for (const call of ["registro.undoBoard(token", "registro.undoBoardOver(token", "registro.notBoarded(card.rideId"]) {
      const from = provider.indexOf(call);
      expect(from, call).toBeGreaterThan(-1);
      expect(provider.slice(from, provider.indexOf("catch", from)), call).toMatch(/nowRef\.current\(\)\); await reconcile\(\); await reload\(\);/);
    }
  });

  it("a trava do Desci aqui é uma só para o Início e a tela cheia", () => {
    const alight = read("sheets/useAlightHere.ts");
    expect(alight.match(/blockedUntil = \{ current: 0 \}/g)).toHaveLength(1);
    expect(alight.indexOf("const blockedUntil = { current: 0 };")).toBeLessThan(alight.indexOf("export function useAlightHere("));
    expect(alight).not.toContain("blockedUntil = useRef");
  });

  it("só o cartão à vista segura os toques", () => {
    expect(read("ui/cardTaps.ts")).toContain("if (!coveredRef.current) cardGuard.hold(realNow());");
    expect(home).toMatch(/<JourneyCard card=\{journey\.card\}[^/]*covered=\{covered\}/);
    expect(home).toContain("const covered = state.stack.length > 1;");
  });
});
