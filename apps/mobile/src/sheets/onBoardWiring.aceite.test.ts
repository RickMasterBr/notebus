/// <reference types="node" />
// Aceite do contrato v1-e4-12 (D-557, D-558, D-570, D-574, D-576, D-577): ligações do cartão a bordo, da tela cheia e da gaveta.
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
const drawer = read("sheets/AlightChoiceModal.tsx");
const alight = read("sheets/useAlightHere.ts");
const card = read("ui/JourneyCard.tsx");
const stops = read("ui/StopLine.tsx");

describe("a gaveta Descer em", () => {
  it("é um Modal, fecha arrastando e pelo botão, e não passa pela pilha de folhas", () => {
    expect(drawer).toContain('presentationStyle="pageSheet" allowSwipeDismissal onRequestClose={props.onClose}');
    expect(drawer).toContain('accessibilityLabel={t("common.close")} onPress={onClose}');
    expect(drawer).not.toMatch(/bottom-sheet|useSheets|StackedSheet|dispatch/);
  });

  it("tocar escolhe e fecha; Ainda não sei limpa e fecha; nada ali grava", () => {
    expect(drawer).toContain("const choose = (next: number | null) => { onChoose(next); onClose(); };");
    expect(drawer).toContain("onPress={() => choose(row.position)}");
    expect(drawer).toMatch(/onPress=\{\(\) => choose\(null\)\}[^]*?\{t\("journey\.drawer\.unknown"\)\}/);
    expect(drawer).not.toMatch(/useRegistro|alightHere|alightRecordTime/);
  });

  it("mostra a descida de agora em cima e desenha todas as paragens", () => {
    expect(drawer.indexOf('t("journey.drawer.current")')).toBeLessThan(drawer.indexOf("<ScrollView ref="));
    expect(drawer).toContain("{rows.map((row, i) => {");
    expect(drawer).toContain("highlighted={row.position === position}");
  });

  it("ao fechar, o cartão de baixo espera: o segundo toque de um duplo não cai no Desci aqui", () => {
    expect(hook).toContain("const closeDrawer = useCallback(() => { holdCard(); setChoosingRide(null); }, []);");
    expect(hook).toContain("onClose: closeDrawer,");
    expect(read("ui/cardTaps.ts")).toContain("export function holdCard(): void { cardGuard.hold(realNow()); }");
  });

  it("vale só para a viagem em que foi aberta", () => {
    expect(hook).toContain("visible: trip !== null && choosingRide === tripCard?.rideId,");
  });
});

describe("os botões a bordo", () => {
  it("Descer em e Desci aqui sem escolha abrem a gaveta; com escolha, só o Desci aqui grava", () => {
    expect(hook).toMatch(
      /if \(trip && tripCard\) \{ if \(id === "choose_alight" \|\| \(id === "alight" && trip\.alightRow === null\)\) setChoosingRide\(tripCard\.rideId\); else if \(id === "alight"\) void alightHere\(\); else if \(id === "not_boarded"\) notBoarded\(tripCard\); else if \(id === "dismiss"\) dismiss\(tripCard\); return; \} if \(!plan\) \{ if \(id === "close"\) void journeyTaps\.close\(\); return; \}/,
    );
  });

  it("a hora é a do toque, o segundo toque seguido não conta e a falha libera o botão", () => {
    expect(alight).toContain("const tapNow = clock();");
    expect(alight).toContain("now: tapNow, });");
    expect(alight).toContain("if (!card?.trip || !row || realNow() < blockedUntil.current) return; blockedUntil.current = Infinity;");
    expect(alight).toContain("finally { blockedUntil.current = ok ? realNow() + DOUBLE_TAP_MS : 0; }");
  });

  it("o cartão lê a viagem aberta, com ou sem Vou neste", () => {
    expect(hook).toContain("tripCard && data ? tripRide({ card: tripCard, data, chosenPosition: choice.position, now: instant }) : null");
    expect(hook).toContain("homeJourneyCard({ journey, now: instant, openRide, ride: openTrip?.view ?? null, alightName, tableDiffMin: after.tableDiffMin })");
  });
});

describe("o Início a bordo", () => {
  it("o cartão abre a tela cheia, com a linha de paragens; o cartão antigo fica só para a viagem fora da tabela", () => {
    expect(home).toContain("stops={journey.trip?.stops}");
    expect(home).toContain("onOpen={target ? openCard : undefined}");
    expect(home).toContain("const tripCard = inJourney ? null : openTrip;");
    expect(home).toMatch(/\{tripCard \? \( <TripCard card=\{tripCard\}[^/]*onNotBoarded=\{\(\) => notBoarded\(tripCard\)\} onDismiss=\{\(\) => dismiss\(tripCard\)\}/);
  });

  it("a gaveta é irmã da folha do Início, fora do que é medido", () => {
    expect(home.indexOf("<AlightChoiceModal {...journey.drawer} />")).toBeGreaterThan(home.indexOf("</BottomSheet>"));
  });

  it("a linha não mede nada e some do VoiceOver, que lê o cartão", () => {
    for (const code of [card, stops, read("ui/RulerDetails.tsx")]) expect(code).not.toMatch(/onLayout|nativeEvent/);
    expect(stops).toContain('accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"');
  });
});

describe("a tela cheia", () => {
  it("repete o cartão, com a frase no título, os detalhes da Régua e as quatro linhas", () => {
    expect(screen).toContain('const title = (doneText || unmatched ? null : view?.phrase) ?? t("home.trip.title_no_destination");');
    expect(screen).toContain("stops={journey.trip?.stops} full fullRuler={fullRuler} onButton={journey.onButton}");
    expect(card).toContain("{stops && full ? <StopRows rows={stops.collapsed}");
    expect(card).toContain("{full && card.fullOnly.length > 0 ?");
  });

  it("não rola com letra normal, não tem lista e nunca se expande: mais N paragens abre a gaveta", () => {
    expect(screen).not.toMatch(/FlatList|TextInput/);
    expect(screen.match(/<BottomSheetScrollView/g)).toHaveLength(1);
    expect(screen).toMatch(/shouldStackTripButtons\(fontScale\) \? \( <BottomSheetScrollView[^]*?<\/BottomSheetScrollView> \) : \( body \)/);
    expect(card).toContain('onMore={() => guarded(() => onButton("choose_alight"))}');
    expect(stops).not.toMatch(/useState/);
  });

  it("não fecha sozinha antes do ônibus: só sem viagem e sem momento a mostrar, e nunca no meio do Desci aqui", () => {
    expect(screen).toContain("const empty = card === null && view === null;");
    expect(screen).toContain('if (status === "ready" && empty && !doneText && !isAlighting()) close();');
    expect(screen.match(/close\(\)/g)).toHaveLength(3); // o terceiro leva ao mapa da "A pé" (v1-e4-13)
  });

  it("viagem fora da tabela: o aviso, Não embarquei e Dispensar de sempre, antes do cartão", () => {
    expect(screen).toMatch(/\) : unmatched && card \? \([^]*?t\("trip_card\.unmatched"\)[^]*?notBoarded\(card\)[^]*?dismiss\(card\)[^]*?shouldStackTripButtons/);
  });

  it("só o cartão do Início fala a mudança de momento", () => {
    expect(card).toContain("if (!full) AccessibilityInfo.announceForAccessibility(");
  });
});
