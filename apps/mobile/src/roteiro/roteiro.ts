/**
 * Lógica pura do Roteiro de testes no aparelho (ideia 313, v1 sem "Abrir").
 * Sem React nem expo; testável direto no Node.
 */

export interface Passo {
  id: string;
  grupo: string;
  onde: string;
  fazer: string;
  esperado: string;
}

export interface Roteiro {
  build: string;
  etapa: string;
  passos: Passo[];
}

export type ResultadoValor = "passou" | "falhou" | "nao_deu";

export type EstadoPasso = "a_fazer" | ResultadoValor;

export interface Resultado {
  id: string;
  resultado: ResultadoValor;
  quando: string;
  texto?: string;
  diag?: string[];
}

export type Resultados = Record<string, Resultado>;

export interface ResumoRoteiro {
  total: number;
  feitos: number;
  passou: number;
  falhou: number;
  naoDeu: number;
  aFazer: number;
}

export interface PassoComEstado {
  passo: Passo;
  estado: EstadoPasso;
}

export interface GrupoPassos {
  grupo: string;
  passos: PassoComEstado[];
}

export interface ContextoExportacao {
  aparelho: string;
  feitoEm: string;
}

export interface RoteiroExportado {
  build: string;
  etapa: string;
  aparelho: string;
  feito_em: string;
  resultados: Resultado[];
}

const VALORES_RESULTADO = new Set<string>(["passou", "falhou", "nao_deu"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isResultadoValor(value: unknown): value is ResultadoValor {
  return typeof value === "string" && VALORES_RESULTADO.has(value);
}

function cloneResultado(res: Resultado): Resultado {
  const copy: Resultado = {
    id: res.id,
    resultado: res.resultado,
    quando: res.quando,
  };
  if (res.texto !== undefined) copy.texto = res.texto;
  if (res.diag !== undefined) copy.diag = [...res.diag];
  return copy;
}

/** Valida e normaliza um roteiro bruto; devolve `null` se inválido. */
export function parseRoteiro(raw: unknown): Roteiro | null {
  if (!isRecord(raw)) return null;
  if (!isNonEmptyString(raw.build) || !isNonEmptyString(raw.etapa)) return null;
  if (!Array.isArray(raw.passos) || raw.passos.length === 0) return null;

  const seenIds = new Set<string>();
  const passos: Passo[] = [];

  for (const item of raw.passos) {
    if (!isRecord(item)) return null;
    if (
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.grupo) ||
      !isNonEmptyString(item.onde) ||
      !isNonEmptyString(item.fazer) ||
      !isNonEmptyString(item.esperado)
    ) {
      return null;
    }
    if (seenIds.has(item.id)) return null;
    seenIds.add(item.id);
    passos.push({
      id: item.id,
      grupo: item.grupo,
      onde: item.onde,
      fazer: item.fazer,
      esperado: item.esperado,
    });
  }

  return {
    build: raw.build,
    etapa: raw.etapa,
    passos,
  };
}

/** Registra um resultado sem alterar o objeto de entrada; o último para o mesmo id vence. */
export function registrar(resultados: Resultados, novo: Resultado): Resultados {
  return {
    ...resultados,
    [novo.id]: cloneResultado(novo),
  };
}

/** Conta total, feitos, por estado e a fazer apenas dos passos presentes no roteiro. */
export function resumo(roteiro: Roteiro, resultados: Resultados): ResumoRoteiro {
  let passou = 0;
  let falhou = 0;
  let naoDeu = 0;

  for (const passo of roteiro.passos) {
    const res = resultados[passo.id];
    if (!res) continue;
    if (res.resultado === "passou") passou += 1;
    else if (res.resultado === "falhou") falhou += 1;
    else if (res.resultado === "nao_deu") naoDeu += 1;
  }

  const total = roteiro.passos.length;
  const feitos = passou + falhou + naoDeu;
  return {
    total,
    feitos,
    passou,
    falhou,
    naoDeu,
    aFazer: total - feitos,
  };
}

/** Agrupa os passos pelo campo `grupo` na ordem de primeira aparição, com o estado atual de cada passo. */
export function agrupar(roteiro: Roteiro, resultados: Resultados): GrupoPassos[] {
  const gruposMap = new Map<string, PassoComEstado[]>();
  const grupos: GrupoPassos[] = [];

  for (const passo of roteiro.passos) {
    let lista = gruposMap.get(passo.grupo);
    if (!lista) {
      lista = [];
      gruposMap.set(passo.grupo, lista);
      grupos.push({ grupo: passo.grupo, passos: lista });
    }
    const estado: EstadoPasso = resultados[passo.id]?.resultado ?? "a_fazer";
    lista.push({ passo, estado });
  }

  return grupos;
}

/** Monta o payload de exportação com os passos feitos na ordem do roteiro. */
export function exportar(
  roteiro: Roteiro,
  resultados: Resultados,
  ctx: ContextoExportacao,
): RoteiroExportado {
  const saida: Resultado[] = [];
  for (const passo of roteiro.passos) {
    const res = resultados[passo.id];
    if (!res) continue;
    const item: Resultado = {
      id: res.id,
      resultado: res.resultado,
      quando: res.quando,
      diag: res.diag ? [...res.diag] : [],
    };
    if (res.texto !== undefined) {
      item.texto = res.texto;
    }
    saida.push(item);
  }

  return {
    build: roteiro.build,
    etapa: roteiro.etapa,
    aparelho: ctx.aparelho,
    feito_em: ctx.feitoEm,
    resultados: saida,
  };
}

/** Serializa os resultados da build para persistência local. */
export function serializarResultados(build: string, resultados: Resultados): string {
  return JSON.stringify({ build, resultados });
}

/** Lê resultados serializados apenas se corresponderem à mesma build; lixo ou outra build vira `{}`. */
export function lerResultados(texto: string, build: string): Resultados {
  if (!texto) return {};
  try {
    const parsed: unknown = JSON.parse(texto);
    if (!isRecord(parsed) || parsed.build !== build || !isRecord(parsed.resultados)) {
      return {};
    }
    const out: Resultados = {};
    for (const [key, val] of Object.entries(parsed.resultados)) {
      if (!isRecord(val)) continue;
      if (typeof val.id !== "string" || val.id !== key) continue;
      if (!isResultadoValor(val.resultado) || typeof val.quando !== "string") continue;
      const item: Resultado = {
        id: val.id,
        resultado: val.resultado,
        quando: val.quando,
      };
      if (typeof val.texto === "string") item.texto = val.texto;
      if (Array.isArray(val.diag) && val.diag.every((d) => typeof d === "string")) {
        item.diag = [...val.diag];
      }
      out[key] = item;
    }
    return out;
  } catch {
    return {};
  }
}
