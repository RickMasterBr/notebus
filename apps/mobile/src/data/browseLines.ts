/**
 * Lista de linhas para explorar na Busca vazia ("Por linha", D-395).
 * Lógica pura, sem React: recebe o mapa `lineInfo` do horário carregado e ordena
 * numericamente pelo código ("2" antes de "10") e depois em ordem alfabética.
 */
export interface BrowseLineItem {
  lineId: string;
  code: string;
  name: string;
  color: string;
}

export function browseLines(
  lineInfo: ReadonlyMap<string, { code: string; name?: string; color: string }>,
): BrowseLineItem[] {
  const items: BrowseLineItem[] = [];
  for (const [lineId, info] of lineInfo) {
    items.push({
      lineId,
      code: info.code,
      name: info.name ?? "",
      color: info.color,
    });
  }
  items.sort(
    (a, b) =>
      a.code.localeCompare(b.code, "pt", { numeric: true }) ||
      a.name.localeCompare(b.name, "pt") ||
      a.lineId.localeCompare(b.lineId),
  );
  return items;
}
