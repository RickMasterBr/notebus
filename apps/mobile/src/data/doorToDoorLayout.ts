/** A barra porta a porta (D-573): a parte de cada trecho, em pontos inteiros que somam a largura. Trecho de 0 min não aparece. Puro. */
export const DOOR_GAP = 2;
/** Um trecho curto ainda se vê. */
const MIN_PART = 8;

export function doorToDoorLayout(minutes: readonly number[], width: number): { left: number; width: number }[] {
  const shown = minutes.filter((m) => m > 0).length;
  if (shown === 0) return minutes.map(() => ({ left: 0, width: 0 }));
  const free = Math.max(0, Math.round(width) - DOOR_GAP * (shown - 1));
  const min = Math.min(MIN_PART, Math.floor(free / shown));
  const total = minutes.reduce((sum, m) => sum + Math.max(0, m), 0);
  const spare = free - min * shown;
  let done = 0;
  let index = 0;
  return minutes.map((m) => {
    if (m <= 0) return { left: 0, width: 0 };
    const from = Math.round((spare * done) / total) + (min + DOOR_GAP) * index;
    done += m;
    const to = Math.round((spare * done) / total) + (min + DOOR_GAP) * index + min;
    index++;
    return { left: from, width: to - from };
  });
}
