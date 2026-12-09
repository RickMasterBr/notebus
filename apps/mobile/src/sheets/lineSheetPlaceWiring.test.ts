/// <reference types="node" />
/**
 * A gaveta Linha no lugar da Início (DF-01, DF-02, D-504). A pilha é conferida pelo comportamento; o resto, pelo USO no
 * texto-fonte, cada ligação com uma mutação (a volta ao código de antes) que o mesmo guarda reprova. Toque, gesto, mapa e
 * pílula na tela só o aparelho decide [hipótese, só o aparelho decide].
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type SheetContent, type SheetStackState, activeSheet, initialSheetState, sheetReducer } from "./stack";

const root = process.env.NB_WIRING_ROOT ?? join(__dirname, "..");
const read = (rel: string) =>
  readFileSync(join(root, rel), "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[\s;{(,])\/\/.*$/gm, "$1")
    .replace(/\s+/g, " ");

const push = (...sheets: SheetContent[]) =>
  sheets.reduce<SheetStackState>((s, sheet) => sheetReducer(s, { type: "push", sheet }), initialSheetState);
const kinds = (s: SheetStackState) => s.stack.map((e) => e.kind);
const line: SheetContent = { kind: "lineDetail", lineId: "linha-inventada" };
const stop: SheetContent = { kind: "stop", stopId: "p1", name: "Ponto Um" };

describe("C1 e C4: na pilha, a gaveta Linha fica logo acima da Início", () => {
  it("pela Busca, a Busca sai", () => {
    expect(kinds(push({ kind: "search" }, line))).toEqual(["home", "lineDetail"]);
  });

  it("as outras folhas sobre a Início também saem", () => {
    expect(kinds(push(stop, { kind: "search" }, line))).toEqual(["home", "lineDetail"]);
  });

  it("fechar a gaveta volta direto à Início", () => {
    const open = push({ kind: "search" }, line);
    expect(kinds(sheetReducer(open, { type: "close", id: activeSheet(open).id }))).toEqual(["home"]);
  });

  it("outra folha aberta pela gaveta continua empilhando por cima dela", () => {
    expect(kinds(push(line, stop))).toEqual(["home", "lineDetail", "stop"]);
  });
});

const links: { name: string; file: string; now: string; before: string }[] = [
  {
    name: "C1: a camada da Início fica invisível com a gaveta Linha na pilha",
    file: "sheets/SheetHost.tsx",
    now: "style={[StyleSheet.absoluteFill, lineOpen && styles.hidden]}",
    before: "style={StyleSheet.absoluteFill}",
  },
  {
    name: "C2: a gaveta Linha pede o mapa livre",
    file: "sheets/LineDetailSheet.tsx",
    now: "mapFree: true,",
    before: "",
  },
  {
    name: "C2 e C3: com o mapa livre não há fundo (nem escuro, nem toque que fecha)",
    file: "sheets/StackedSheet.tsx",
    now: "backdropComponent={detents?.mapFree ? undefined : renderBackdrop}",
    before: "backdropComponent={renderBackdrop}",
  },
  {
    name: "C5: com o mapa livre a folha não esconde a pílula do VoiceOver",
    file: "sheets/StackedSheet.tsx",
    now: "accessibilityViewIsModal={!detents?.mapFree}",
    before: "accessibilityViewIsModal",
  },
  {
    name: "C2: o destaque da linha continua com a folha do ponto por cima dela",
    file: "screens/MapBackdrop.tsx",
    now: 'const lineSheet = topSheet?.kind === "stop" ? state.stack[state.stack.length - 2] : topSheet;',
    before: "const lineSheet = topSheet;",
  },
  {
    name: "C3: o toque numa paragem vale com a gaveta Linha no topo",
    file: "screens/MapBackdrop.tsx",
    now: 'if (state.stack.length > 1 && top?.kind !== "stop" && top?.kind !== "lineDetail") {',
    before: 'if (state.stack.length > 1 && top?.kind !== "stop") {',
  },
  {
    name: "C5: o Início desenha a pílula depois (por cima) das folhas",
    file: "screens/Home.tsx",
    now: "<SheetHost customBase={isEmpty ? <EmptyHome /> : undefined} /> <LineTripPill />",
    before: "<SheetHost customBase={isEmpty ? <EmptyHome /> : undefined} />",
  },
  {
    name: "C5: a pílula do Início só existe com a gaveta Linha no topo",
    file: "nav/TelaScreen.tsx",
    now: 'if (activeSheet(sheetState).kind !== "lineDetail") return null;',
    before: "return null;",
  },
  {
    name: "C5: sob a gaveta Linha a pílula vai recolhida",
    file: "nav/TelaScreen.tsx",
    now: 'useTripPill("lineDetail", true)',
    before: "",
  },
  {
    name: "C5: a lista da gaveta Linha reserva o espaço da bolinha",
    file: "sheets/LineDetailSheet.tsx",
    now: "paddingBottom: insets.bottom + space.lg + pillInset",
    before: "paddingBottom: insets.bottom + space.lg",
  },
];

describe("C6: ligações no texto-fonte", () => {
  it.each(links)("$name", ({ file, now, before }) => {
    const source = read(file);
    const linked = (text: string) => text.includes(now);
    expect(linked(source)).toBe(true);
    // Mutação: voltar ao trecho de antes derruba o guarda.
    expect(linked(source.replace(now, before))).toBe(false);
  });
});
