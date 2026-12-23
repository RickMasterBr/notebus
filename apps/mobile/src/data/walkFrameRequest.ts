/** O pedido "mostre o caminho a pé no mapa": o cartão do Início pede, o mapa (que mora noutro ramo da árvore) enquadra. */
const listeners = new Set<() => void>();

export function requestWalkFrame(): void {
  listeners.forEach((listener) => listener());
}

export function onWalkFrame(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
