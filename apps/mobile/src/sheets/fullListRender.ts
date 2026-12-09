/**
 * Configuração de renderização completa para listas curtas em BottomSheetFlatList (DF-04, DF-05).
 */
export function fullListRender(count: number): {
  initialNumToRender: number;
  maxToRenderPerBatch: number;
  windowSize: number;
} {
  const n = Math.max(1, count);
  return {
    initialNumToRender: n,
    maxToRenderPerBatch: n,
    windowSize: Math.max(21, n),
  };
}

export function highlightIndex(
  rows: readonly { position: number }[],
  position: number | null,
): number | undefined {
  if (position === null) return undefined;
  const idx = rows.findIndex((r) => r.position === position);
  return idx >= 0 ? idx : undefined;
}
