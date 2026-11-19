// repete uma vez, so o arquivo de teste que caiu, quando a queda parece instabilidade (ideia 255)
const PROPRIEDADE = /Property failed after|Counterexample/;

const reprovar = (motivo) => ({ ok: false, motivo });

export const candidatosRepeticao = (json, { pacote, mudados = [], max = 3 }) => {
  const porArquivo = new Map();
  for (const tr of json?.testResults ?? []) {
    const nome = String(tr.name ?? '').replace(/\\/g, '/');
    const i = nome.indexOf(`${pacote}/`);
    const falhos = (tr.assertionResults ?? []).filter((a) => a.status === 'failed');
    if (!falhos.length) continue;
    if (i < 0) return reprovar('CAMINHO_FORA_DO_PACOTE');
    const rel = nome.slice(i + pacote.length + 1);
    porArquivo.set(rel, [...(porArquivo.get(rel) ?? []), ...falhos]);
  }
  if (!porArquivo.size) return reprovar('SEM_TESTE_FALHO');
  if (porArquivo.size > max) return reprovar('FALHAS_DEMAIS');
  const diff = new Set(mudados.map((m) => String(m).replace(/\\/g, '/')));
  if ([...porArquivo.keys()].some((rel) => diff.has(`${pacote}/${rel}`))) return reprovar('ARQUIVO_NO_DIFF');
  const msgs = [...porArquivo.values()].flat().flatMap((a) => a.failureMessages ?? []);
  if (msgs.some((m) => PROPRIEDADE.test(String(m)))) return reprovar('PROPRIEDADE_COM_CONTRAEXEMPLO');
  const primeiraLinha = (a) => String(a.failureMessages?.[0] ?? '').split('\n')[0].slice(0, 160);
  return {
    ok: true,
    arquivos: [...porArquivo.keys()],
    falhos: [...porArquivo].map(([arquivo, fs]) => ({ arquivo, testes: fs.map((a) => a.fullName), primeira: primeiraLinha(fs[0]) })),
  };
};

export const repetirSeInstavel = async ({ comandoExecutado, pacote, json, mudados, pista, saida, n, tempoLimiteS, executar }) => {
  const c = candidatosRepeticao(json, { pacote, mudados });
  if (!c.ok) return { repetiu: false, motivo: c.motivo };
  const base = String(saida).replace(/\\/g, '/');
  const comando = `${comandoExecutado.replace(/--outputFile=\S+/, `--outputFile=${base}/gate/vitest-${n}-repeticao.json`)} ${c.arquivos.join(' ')}`;
  const r = await executar({ comando, pista, saidaArquivo: `${saida}/gate/${n}-repeticao.txt`, tempoLimiteS });
  return { repetiu: true, comando, arquivos: c.arquivos, codigo_saida: r.codigo_saida, duracao_s: r.duracao_s, resumo: r.resumo, falhos: c.falhos, primeira: c.falhos[0].primeira };
};
