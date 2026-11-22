// Aceite do contrato v1-e2-34 (ideia 313, v1 sem "Abrir"): a lógica pura do Roteiro no aparelho. Dados inventados (D-091).
// Escrito pela coordenação; o worker não o altera.
import { describe, expect, it } from "vitest";
import {
  type Resultado,
  type Roteiro,
  agrupar,
  exportar,
  lerResultados,
  parseRoteiro,
  registrar,
  resumo,
  serializarResultados,
} from "./roteiro";

const PASSOS = [
  { id: "P01", grupo: "Tela de viagem", onde: "Início › cartão Em viagem", fazer: "Toque no cartão.", esperado: "Abre a Tela de viagem." },
  { id: "P02", grupo: "Ir para", onde: "Início › Atalhos", fazer: "Toque em um atalho.", esperado: "Mostra o ônibus." },
  { id: "P03", grupo: "Tela de viagem", onde: "Tela de viagem", fazer: "Toque numa paragem.", esperado: "Registra a descida." },
];
const ROTEIRO: Roteiro = { build: "abc1234", etapa: "V1-E2", passos: PASSOS };
const r = (id: string, resultado: Resultado["resultado"], extra: Partial<Resultado> = {}): Resultado => ({
  id,
  resultado,
  quando: "08:03:11",
  ...extra,
});

describe("parseRoteiro", () => {
  it("aceita um roteiro válido e devolve os passos na ordem", () => {
    const p = parseRoteiro(JSON.parse(JSON.stringify(ROTEIRO)));
    expect(p?.build).toBe("abc1234");
    expect(p?.passos.map((x) => x.id)).toEqual(["P01", "P02", "P03"]);
  });
  it("recusa (null) id repetido, lista vazia, campo de texto faltando e lixo", () => {
    expect(parseRoteiro({ ...ROTEIRO, passos: [PASSOS[0], PASSOS[0]] })).toBeNull();
    expect(parseRoteiro({ ...ROTEIRO, passos: [] })).toBeNull();
    expect(parseRoteiro({ ...ROTEIRO, passos: [{ id: "P01", grupo: "g" }] })).toBeNull();
    expect(parseRoteiro({ etapa: "V1-E2", passos: PASSOS })).toBeNull();
    expect(parseRoteiro(null)).toBeNull();
    expect(parseRoteiro("texto")).toBeNull();
  });
});

describe("registrar e resumo", () => {
  it("guarda por id, o último resultado do mesmo passo vale, e não altera o objeto de entrada", () => {
    const a = registrar({}, r("P01", "falhou", { texto: "a barra ficou em zero" }));
    const b = registrar(a, r("P01", "passou"));
    expect(a.P01?.resultado).toBe("falhou");
    expect(b.P01?.resultado).toBe("passou");
    expect(Object.keys(a)).toEqual(["P01"]);
  });
  it("conta feitos, passou, falhou, não deu e a fazer", () => {
    let res = registrar({}, r("P01", "passou"));
    res = registrar(res, r("P02", "falhou"));
    expect(resumo(ROTEIRO, res)).toEqual({ total: 3, feitos: 2, passou: 1, falhou: 1, naoDeu: 0, aFazer: 1 });
    res = registrar(res, r("P03", "nao_deu"));
    expect(resumo(ROTEIRO, res)).toEqual({ total: 3, feitos: 3, passou: 1, falhou: 1, naoDeu: 1, aFazer: 0 });
  });
  it("ignora resultado de passo que não está no roteiro", () => {
    const res = registrar({}, r("P99", "passou"));
    expect(resumo(ROTEIRO, res).feitos).toBe(0);
  });
});

describe("agrupar", () => {
  it("agrupa pelo grupo, na ordem em que o grupo aparece, com o estado de cada passo", () => {
    const res = registrar({}, r("P03", "passou"));
    const g = agrupar(ROTEIRO, res);
    expect(g.map((x) => x.grupo)).toEqual(["Tela de viagem", "Ir para"]);
    expect(g[0]?.passos.map((x) => [x.passo.id, x.estado])).toEqual([
      ["P01", "a_fazer"],
      ["P03", "passou"],
    ]);
    expect(g[1]?.passos.map((x) => [x.passo.id, x.estado])).toEqual([["P02", "a_fazer"]]);
  });
});

describe("exportar", () => {
  const ctx = { aparelho: "iPhone, iOS 18.1", feitoEm: "2026-11-20T08:12:00" };
  it("exporta só os passos feitos, na ordem do roteiro, com build, aparelho e hora", () => {
    let res = registrar({}, r("P03", "falhou", { texto: "texto na íntegra, sem resumo", diag: ["linha 1", "linha 2"] }));
    res = registrar(res, r("P01", "passou"));
    const out = exportar(ROTEIRO, res, ctx);
    expect(out.build).toBe("abc1234");
    expect(out.aparelho).toBe("iPhone, iOS 18.1");
    expect(out.feito_em).toBe("2026-11-20T08:12:00");
    expect(out.resultados.map((x) => x.id)).toEqual(["P01", "P03"]);
    expect(out.resultados[1]).toMatchObject({ id: "P03", resultado: "falhou", quando: "08:03:11", texto: "texto na íntegra, sem resumo", diag: ["linha 1", "linha 2"] });
  });
  it("sem nenhum passo feito, resultados é lista vazia", () => {
    expect(exportar(ROTEIRO, {}, ctx).resultados).toEqual([]);
  });
});

describe("guardar e ler", () => {
  it("ida e volta preserva os resultados da mesma build", () => {
    const res = registrar(registrar({}, r("P01", "passou")), r("P02", "falhou", { texto: "x" }));
    const texto = serializarResultados("abc1234", res);
    expect(lerResultados(texto, "abc1234")).toEqual(res);
  });
  it("arquivo de outra build, lixo ou vazio vira {}, sem lançar", () => {
    const texto = serializarResultados("outra99", registrar({}, r("P01", "passou")));
    expect(lerResultados(texto, "abc1234")).toEqual({});
    expect(lerResultados("não é json", "abc1234")).toEqual({});
    expect(lerResultados("", "abc1234")).toEqual({});
  });
});
