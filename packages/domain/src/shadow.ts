/** Modo sombra (D-274): compara o que o automático TERIA feito com o que foi registrado à mão. Puro. */
import type { AutoTransition } from "./journey.ts";
export interface ShadowGuess { transition: AutoTransition; atMs: number; stop: string | null }
export interface ManualFact { transition: AutoTransition; atMs: number; stop: string | null }
export interface ShadowScore { n: number; agree: number; wrongStop: number; late: number; phantom: number; missed: number; medianAbsErrS: number | null }
/** Casa cada palpite com o fato manual do mesmo tipo mais próximo (até `pairWindowS`). `phantom` = palpite sem fato; `missed` = fato sem palpite. */
export function scoreShadow(guesses: readonly ShadowGuess[], facts: readonly ManualFact[], t: AutoTransition, tolS = 60, pairWindowS = 600): ShadowScore {
  const g = guesses.filter((x) => x.transition === t), f = facts.filter((x) => x.transition === t);
  const used = new Set<number>(); const errs: number[] = [];
  let agree = 0, wrongStop = 0, late = 0, phantom = 0;
  for (const guess of g) {
    let best = -1, bestD = Infinity;
    f.forEach((fact, i) => { const d = Math.abs(fact.atMs - guess.atMs) / 1000; if (!used.has(i) && d < bestD && d <= pairWindowS) { best = i; bestD = d; } });
    if (best < 0) { phantom++; continue; }
    used.add(best); errs.push(bestD);
    if (f[best]!.stop !== guess.stop) wrongStop++; else if (bestD > tolS) late++; else agree++;
  }
  errs.sort((a, b) => a - b);
  return { n: g.length, agree, wrongStop, late, phantom, missed: f.length - used.size, medianAbsErrS: errs.length ? errs[Math.floor(errs.length / 2)]! : null };
}
/** Critério para ligar uma transição: pelo menos `minN` palpites, nenhum fantasma, e `agree / n` ≥ `minRate` (8 de 10 na D-274). */
export function readyToEnable(s: ShadowScore, minN = 10, minRate = 0.8): boolean {
  return s.n >= minN && s.phantom === 0 && s.agree / s.n >= minRate;
}
