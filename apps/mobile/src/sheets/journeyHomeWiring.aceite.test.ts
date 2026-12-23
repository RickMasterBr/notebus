/// <reference types="node" />
// Aceite do contrato v1-e4-11b (D-564 a D-569, D-577): ligações do "Vou neste" e da gaveta do Início.
// Guarda de texto: não prova o aparelho. Escrito pela coordenação; o worker não o altera.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) =>
  readFileSync(join(__dirname, "..", rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[\s;{(,])\/\/.*$/gm, "$1")
    .replace(/\s+/g, " ");

const goto = read("sheets/GotoSheet.tsx");
const home = read("sheets/HomeSheet.tsx");
const hook = read("sheets/useHomeJourney.ts");
const card = read("ui/JourneyCard.tsx");
const ruler = read("ui/TimeRuler.tsx");
const trip = read("ui/TripCard.tsx");
const cardTaps = read("ui/cardTaps.ts");

describe("Vou neste, nos Atalhos", () => {
  it("só aparece sem viagem aberta e com a fotografia do plano pronta", () => {
    expect(goto).toContain('const canGo = registro.tripCard === null && !registro.rides.some((r) => r.status === "open");');
    expect(goto).toContain("? planFromCandidate(card, gotoInput, scheduleData, originPlace, destinationPlace)");
    expect(goto).toMatch(/\{plan \? \( <Pressable[^]*?onPress=\{\(\) => void goWith\(plan\)\}[^]*?\{t\("journey\.action\.go"\)\}/);
  });

  it("começa a Jornada e só então volta ao Início, fechando todas as folhas", () => {
    const body = /const goWith = async \(plan: JourneyPlan\) => \{(.*?)const openAhead/.exec(goto)?.[1] ?? "";
    expect(body).toContain("await registro.journeyTaps.start(plan)");
    expect(body.indexOf("journeyTaps.start(plan)")).toBeLessThan(body.indexOf("close()"));
    expect(body).toContain("if (!started || !mounted.current) return;");
    expect(body).toContain('[...above].reverse()) dispatch({ type: "close", id: entry.id })');
  });

  it("um Vou neste por vez, e a trava solta depois", () => {
    const body = /const goWith = async \(plan: JourneyPlan\) => \{(.*?)const openAhead/.exec(goto)?.[1] ?? "";
    expect(body).toMatch(/^ if \(going\.current\) return; going\.current = true; const started = await registro\.journeyTaps\.start\(plan\); going\.current = false;/);
  });

  it("DF-13: descartar fecha o toast cujo Desfazer traria o rascunho de volta", () => {
    expect(goto).toContain("const dismissToast = toast.dismiss;");
    expect(goto).toMatch(/if \(discarded\) \{ dismissToast\(\);/);
  });

  it("DF-13: o descarte recebe os avisos de antes do rascunho nos dois caminhos", () => {
    expect(goto.match(/discardPassedDraft\(sharedAlarms\(db\), draftId, realNow\(\), beforeDraftRef\.current\)/g)).toHaveLength(2);
    expect(goto.indexOf("beforeDraftRef.current = await sharedAlarms(db).listAlarms();")).toBeLessThan(goto.indexOf(".createAlarm("));
  });
});

describe("a Jornada na gaveta do Início", () => {
  it("frase e cartão moram no bloco medido do cartão, a frase em cima, e a busca vem depois", () => {
    const measured = home.indexOf("setCardHeight((prev) => nextPhraseHeight(prev, measured))");
    const phrase = home.indexOf("<JourneyPhrase text={journey.card.phrase}");
    const body = home.indexOf("<JourneyCard card={journey.card}");
    expect(measured).toBeGreaterThan(-1);
    expect(phrase).toBeGreaterThan(measured);
    expect(body).toBeGreaterThan(phrase);
    expect(home.indexOf("<TripCard")).toBeGreaterThan(body);
    expect(home.indexOf("<SearchPill")).toBeGreaterThan(body);
    expect(home.indexOf("<NearbyStops")).toBeGreaterThan(body);
  });

  it("o cartão não depende do encaixe nem tem altura animada (FN-15)", () => {
    const block = home.slice(home.indexOf("<JourneyPhrase"), home.indexOf("{tripCard ? ( <TripCard"));
    expect(block).not.toMatch(/state\.detent|fadeStyle|ClipStyle|sheetTop/);
    for (const code of [card, ruler, hook]) expect(code).not.toMatch(/onLayout|nativeEvent|\.detent\b|sheetTop/);
  });

  it("com a Jornada, a saudação, o lembrete e o mapa sem internet esperam; sem ela, tudo como antes", () => {
    expect(home).toContain("const inJourney = journey.card !== null;");
    expect(home).toContain("const phrase = inJourney ? null : greeting;");
    expect(home).toContain("backup.reminder.show && !inJourney ?");
    expect(home).toContain("hasTripCard: Boolean(tripCard) || inJourney,");
    expect(hook).toContain("smallMax: card ? journeySmallMax(");
    expect(hook).toMatch(/smallMax: card \? [^:]*"50%"[^:]* : null/);
  });

  it("a busca some no pequeno só com a Jornada, por opacidade, e fica fora do toque e da leitura", () => {
    expect(home).toContain("opacity: inJourney ? homeFadeOpacity(sheetTop.value, topAtSmall, topAtMedium) : 1");
    expect(home).toMatch(/style=\{searchStyle\} pointerEvents=\{inJourney && state\.detent === 0 \? "none" : "auto"\} accessibilityElementsHidden=\{inJourney && state\.detent === 0\}/);
  });

  it("o hook novo roda antes da saída antecipada do Início", () => {
    expect(home.indexOf("useHomeJourney()")).toBeGreaterThan(-1);
    expect(home.indexOf("const searchStyle = useAnimatedStyle(")).toBeLessThan(home.indexOf("if (startIndex === null) return null;"));
    expect(home.indexOf("useHomeJourney()")).toBeLessThan(home.indexOf("if (startIndex === null) return null;"));
  });

  it("cada botão chama o toque dele; Perdi e Trocar abrem os Atalhos do mesmo destino", () => {
    expect(hook).toMatch(/case "leave": void journeyTaps\.leave\(\);/);
    expect(hook).toMatch(/case "reach": void journeyTaps\.reachStop\(\);/);
    expect(hook).toMatch(/case "cancel": void journeyTaps\.cancel\(\);/);
    expect(hook).toMatch(/case "change": openGoto\(\);/);
    expect(hook).toMatch(/case "miss": void journeyTaps\.miss\(\)\.then\(\(changed\) => \{ if \(changed\) openGoto\(\); \}\);/);
    expect(hook).toMatch(/case "board": \{ if \(realNow\(\) - boardedAt\.current < DOUBLE_TAP_MS\) return;[^}]*void board\(plan\.board\.stopId, boardChoiceOf\(plan, lineColor, now\(\)\)\);/);
    expect(hook).toContain('kind: "goto", destinationPlaceId: plan.destinationPlaceId, originPlaceId: plan.originPlaceId');
  });

  it("a altura provisória não move a gaveta: ela espera a medida do conteúdo novo", () => {
    expect(home).toContain('const cardKind: CardKind = inJourney ? "journey" : "other";');
    expect(home).toContain('useState<CardKind | null>("other")');
    expect(home).toContain("const waitingCard = cardPending(cards.showAny, cardKind, measuredKind);");
    expect(home).toContain("useEffect(() => { if (waitingCard) return; const top = sheetTop.value;");
    expect(home).toMatch(/<View key=\{cardKind\} collapsable=\{false\} onLayout=\{\(e\) => \{ const measured = e\.nativeEvent\.layout\.height; setCardHeight\(\(prev\) => nextPhraseHeight\(prev, measured\)\); setMeasuredKind\(cardKind\); \}\}/);
    expect(home).toContain("if (journeySeen.current && !cards.showAny) setMeasuredKind(null);");
  });

  it("a altura recusada em movimento é tentada de novo até a gaveta parar, e só depois de uma Jornada", () => {
    expect(home).toContain("const snapStale = journeySeen.current && !waitingCard && Math.abs(snapSmall - small) >= 0.5;");
    expect(home).toMatch(/if \(!snapStale\) return; const id = setInterval\(\(\) => \{ const position = sheetTop\.value; setSnapSmall\(\(prev\) => nextSnapSmall\(prev, small, position, window\.height, \[topAtMedium, topAtLarge\]\)\); \}, SNAP_RETRY_MS\); return \(\) => clearInterval\(id\);/);
    expect(home.match(/journeySeen\.current = /g)).toHaveLength(1);
    expect(home).toContain("if (inJourney) journeySeen.current = true;");
  });

  it("todo toque do cartão passa pela trava, e ela recomeça quando um botão muda de lugar ou de função, e quando o cartão entra ou sai", () => {
    expect(card).toContain("useCardHold(buttonPlaces(card, full && stops ? stops.collapsed : null), covered);");
    expect(cardTaps).toMatch(/useLayoutEffect\(\(\) => \{ const hold = \(\) => \{ if \(!coveredRef\.current\) cardGuard\.hold\(realNow\(\)\); \}; hold\(\); return hold; \}, \[places\]\);/);
    expect(cardTaps).toContain("export function guarded(run: () => void): void { if (cardGuard.take(realNow())) run(); }");
    const presses = [...card.matchAll(/<Pressable[^]*?onPress=\{(\(\) => \w+)\(/g)].map((m) => m[1]);
    expect(presses).toEqual(["() => guarded", "() => guarded"]);
  });

  it("o cartão da viagem, que entra no mesmo lugar, respeita a mesma trava sem acionar outra", () => {
    expect(cardTaps).toContain("export function afterCardChange(run: () => void): void { if (cardGuard.free(realNow())) run(); }");
    expect(trip).toContain("onPress={() => afterCardChange(onAlight)}");
    expect(trip).toContain("onPress={() => afterCardChange(onPress)}");
    expect(trip).not.toMatch(/guarded|useCardHold|cardGuard/);
  });

  it("o cartão: principal e outros botões desenhados, rótulo inteiro no VoiceOver e um anúncio por momento", () => {
    expect(card).toContain("card.buttons.filter((button) => button.primary).map(action)");
    expect(card).toContain("card.buttons.filter((button) => !button.primary).map(action)");
    expect(card).toContain('accessible accessibilityRole="text" accessibilityLabel={card.a11y}');
    expect(card).toMatch(/announceForAccessibility\([^;]*\); \}, \[card\.moment\]\);/);
  });

  it("altura estável: a frase reserva duas linhas e a Régua sai do AX4 em diante", () => {
    expect(card).toContain("minHeight: Math.ceil(2 * type.phrase.lineHeight * Math.min(fontScale, BIG_TEXT_MAX))");
    expect(card).toMatch(/fontScale < AX_FONT_SCALE[^]*<TimeRuler/);
  });

  it("sem os horários carregados, a cor da linha é a conhecida ou a de destaque", () => {
    expect(hook).toContain("info?.color ?? (plan ? lineColors[plan.lineCode]?.color : undefined) ?? colors.accent");
  });

  it("tocar no cartão abre a tela cheia (v1-e4-12)", () => {
    expect(home).toMatch(/<JourneyCard [^/]*onOpen=\{target \? openCard : undefined\}/);
    expect(home).toContain("else openTripScreen(); };");
  });
});
