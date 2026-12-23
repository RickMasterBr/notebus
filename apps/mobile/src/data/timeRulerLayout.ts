/**
 * Da Régua em posições de 0 a 1 (`timeRuler.ts`) para pontos na tela: a largura vem de quem chama, nunca de `onLayout`
 * (medir aqui mudaria a altura do cartão que mede, FN-15). Tudo inteiro. Puro.
 */
import type { TimeRulerView } from "./timeRuler";

export interface Box {
  left: number;
  width: number;
}

export interface RulerLayout {
  you: number;
  badge: number;
  /** O caminho escuro, de você até a barra; `null` se você já chegou nela. */
  path: Box | null;
  bar: Box;
  /** A parte vencida da barra cheia. */
  grayBar: Box | null;
  dashes: (Box & { gray: boolean })[];
  /** A bolinha em cima do selo da linha: desce, para o número continuar legível. */
  youLow: boolean;
  barLabel: Box;
  tailLabel: Box | null;
  youLabel: Box;
  note: (Box & { side: "left" | "right" }) | null;
}

export const DOT = 16;
/** Metade do selo da linha com um ou dois algarismos. */
const BADGE_HALF = 18;
const DASH = 6;
const DASH_STEP = 10;
const LABEL_GAP = 6;
/** Largura folgada de uma letra de `type.caption`: sobra espaço, nunca falta. */
const CHAR = 7.8;

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), Math.max(min, max));

export function rulerLayout(ruler: TimeRulerView, width: number, fontScale: number): RulerLayout {
  const x = (at: number): number => Math.round(at * width);
  const textWidth = (text: string): number => Math.min(width, Math.ceil(text.length * CHAR * Math.max(1, fontScale)));
  const box = (from: number, to: number): Box => ({ left: x(from), width: Math.max(2, x(to) - x(from)) });

  const you = x(ruler.you);
  const badge = x(ruler.badge);
  const bar = box(ruler.bar.from, ruler.bar.to);
  const grayTo = ruler.gray ? x(ruler.gray.to) : null;

  const dashes: RulerLayout["dashes"] = [];
  if (ruler.tail) {
    const tail = box(ruler.tail.from, ruler.tail.to);
    for (let left = tail.left + DASH_STEP - DASH; left + DASH <= tail.left + tail.width; left += DASH_STEP) {
      dashes.push({ left, width: DASH, gray: grayTo !== null && left < grayTo });
    }
  }

  // Em cima: "costuma passar" sobre a barra e "se atrasar" sobre o tracejado, sem nunca se encostarem.
  const barText = textWidth(ruler.barLabel);
  const centered = bar.left + bar.width / 2 - barText / 2;
  let barLeft: number;
  let tailLabel: Box | null = null;
  if (ruler.tailLabel) {
    const tailText = textWidth(ruler.tailLabel);
    barLeft = clamp(Math.min(centered, badge - barText), 0, width - tailText - LABEL_GAP - barText);
    tailLabel = { left: Math.round(clamp(Math.max(badge + LABEL_GAP, barLeft + barText + LABEL_GAP), 0, width - tailText)), width: tailText };
  } else {
    barLeft = clamp(centered, 0, width - barText);
  }

  // Embaixo: "você" sob a bolinha e o recado do lado em que o par sai menos do lugar.
  const youText = textWidth(ruler.youLabel);
  let youLeft = clamp(you - youText / 2, 0, width - youText);
  let note: RulerLayout["note"] = null;
  if (ruler.note) {
    const noteText = Math.min(textWidth(ruler.note.text), width - youText - LABEL_GAP);
    const right = clamp(youLeft, 0, width - youText - LABEL_GAP - noteText);
    const left = clamp(youLeft, noteText + LABEL_GAP, width - youText);
    const side = Math.abs(right - youLeft) <= Math.abs(left - youLeft) ? "right" : "left";
    youLeft = side === "right" ? right : left;
    note = { side, width: noteText, left: Math.round(side === "right" ? youLeft + youText + LABEL_GAP : youLeft - LABEL_GAP - noteText) };
  }

  return {
    you,
    badge,
    path: you < bar.left ? { left: you, width: bar.left - you } : null,
    bar,
    grayBar: grayTo !== null && !ruler.outline ? { left: bar.left, width: Math.min(bar.width, Math.max(0, grayTo - bar.left)) } : null,
    dashes,
    youLow: Math.abs(you - badge) < BADGE_HALF + DOT / 2,
    barLabel: { left: Math.round(barLeft), width: barText },
    tailLabel,
    youLabel: { left: Math.round(youLeft), width: youText },
    note,
  };
}
