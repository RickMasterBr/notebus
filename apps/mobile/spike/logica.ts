/**
 * Lógica pura do NoteBus Spike (SPK-10, D-487, D-547). Sem React Native: roda no Node (aceite).
 */
export const FORMATO_PARAGENS = "notebus.spk10-paragens";
export const MAX_REGIOES = 20; // limite do iOS por app
export const RAIO_REGIAO_M = 100;
export const ARQUIVO_DO_LOG = "spk10-log.jsonl";

export type Paragem = { id: string; nome: string; lat: number; lon: number; linhas: string[] };
export type Ponto = { lat: number; lon: number };
export type Regiao = {
  identifier: string;
  latitude: number;
  longitude: number;
  radius: number;
  notifyOnEnter: true;
  notifyOnExit: true;
};

const numero = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Lê o arquivo de paragens gerado pela coordenação; lança se o formato, a versão ou alguma paragem não servem. */
export function lerParagens(texto: string): Paragem[] {
  const dado = JSON.parse(texto) as { formato?: unknown; versao?: unknown; paragens?: unknown };
  if (dado?.formato !== FORMATO_PARAGENS || dado.versao !== 1) throw new Error("arquivo de paragens: formato ou versão");
  if (!Array.isArray(dado.paragens) || dado.paragens.length === 0) throw new Error("arquivo de paragens: lista vazia");
  return dado.paragens.map((p: unknown, i: number) => {
    const x = p as Partial<Paragem>;
    if (typeof x?.id !== "string" || !x.id || typeof x.nome !== "string" || !numero(x.lat) || !numero(x.lon)) {
      throw new Error(`arquivo de paragens: paragem ${i} inválida`);
    }
    const linhas = Array.isArray(x.linhas) ? x.linhas.filter((l): l is string => typeof l === "string") : [];
    return { id: x.id, nome: x.nome, lat: x.lat, lon: x.lon, linhas };
  });
}

/** Distância em metros (haversine, raio 6 371 000 m). */
export function distanciaM(a: Ponto, b: Ponto): number {
  const r = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** As `max` paragens mais perto do ponto, como regiões do iOS; empate desempata pelo id. */
export function regioesMaisProximas(paragens: readonly Paragem[], ponto: Ponto, max: number = MAX_REGIOES): Regiao[] {
  return paragens
    .map((p) => ({ p, d: distanciaM(ponto, p) }))
    .sort((a, b) => a.d - b.d || (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0))
    .slice(0, max)
    .map(({ p }) => ({
      identifier: p.id,
      latitude: p.lat,
      longitude: p.lon,
      radius: RAIO_REGIAO_M,
      notifyOnEnter: true as const,
      notifyOnExit: true as const,
    }));
}

/** As atividades com `detected: true`, em ordem alfabética; nulo vira lista vazia. */
export function atividadesDetectadas(activities: Record<string, { detected: boolean }> | null | undefined): string[] {
  if (!activities) return [];
  return Object.keys(activities)
    .filter((k) => activities[k]?.detected)
    .sort();
}

/** Uma linha do log (JSON Lines). */
export function linhaDoLog(registro: object): string {
  return `${JSON.stringify(registro)}\n`;
}
