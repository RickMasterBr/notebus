// Troca a base de um contrato vivo pela `para` (padrao main), so quando e seguro (infra-18, infra-20).
// Git so de leitura. Ordem: erro de cabecalho > historica > despachado > erro de base > em_dia > mantida > atualiza.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const git = (repo, ...args) => execFileSync('git', ['--no-optional-locks', '-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const uma = (e) => String(e?.message ?? e).split(/\r?\n/).map((s) => s.trim()).find(Boolean) ?? 'erro';

// Troca `de` por `novo` como palavra inteira, so nas linhas do bloco json, da nota de abertura e do §4.
function trocarNasRegioes(texto, de, novo) {
  const linhas = texto.split('\n'); // um \r no fim da linha fica como esta
  const abre = linhas.findIndex((l) => /^```json contrato\r?$/.test(l));
  let fecha = linhas.findIndex((l, i) => i > abre && /^```/.test(l));
  if (abre < 0) return texto;
  if (fecha < 0) fecha = linhas.length;
  const s4 = linhas.findIndex((l) => /^## 4\./.test(l));
  let fim4 = s4 < 0 ? -1 : linhas.findIndex((l, i) => i > s4 && /^## /.test(l));
  if (fim4 < 0) fim4 = linhas.length;
  const re = new RegExp(`(?<![0-9A-Za-z])${de}(?![0-9A-Za-z])`, 'g');
  return linhas.map((l, i) => {
    const regiao = (i < abre && l.startsWith('>')) || (i > abre && i < fecha) || (s4 >= 0 && i >= s4 && i < fim4);
    return regiao ? l.replace(re, novo) : l;
  }).join('\n');
}

export function atualizarBase({ repo, arquivo, para = 'main', despachado = false, aplicar = false, mesclados = new Set() }) {
  let de = '';
  try {
    const texto = readFileSync(arquivo, 'utf8');
    const bloco = /```json contrato\r?\n([\s\S]*?)```/.exec(texto);
    if (!bloco) return { acao: 'erro', de, para: '', tocados: [], motivo: 'sem bloco json contrato' };
    const c = JSON.parse(bloco[1]);
    de = String(c.base?.commit ?? '');
    if (c.base?.branch !== para || mesclados.has(c.id)) return { acao: 'historica', de, para: '', tocados: [] };
    if (despachado) return { acao: 'ignorada', de, para: '', tocados: [] };
    const erro = (motivo) => ({ acao: 'erro', de, para: '', tocados: [], motivo });
    if (!/^[0-9a-f]{7,40}$/i.test(de) || /^0+$/.test(de)) return erro(`base invalida: ${de || 'vazia'}`);
    let novo;
    try { novo = git(repo, 'rev-parse', '--short', para).trim(); } catch (e) { return erro(`destino ${para} nao resolve: ${uma(e)}`); }
    try { git(repo, 'cat-file', '-e', `${de}^{commit}`); } catch { return erro(`base ${de} nao existe no repositorio`); }
    try { git(repo, 'merge-base', '--is-ancestor', de, para); } catch { return erro(`base ${de} nao e ancestral de ${para}`); }
    if (git(repo, 'rev-parse', de).trim() === git(repo, 'rev-parse', novo).trim()) return { acao: 'em_dia', de, para: novo, tocados: [] };

    const meus = [...new Set([...(c.arquivos_permitidos ?? []), ...(c.arquivos_de_outro_worker ?? [])])];
    const casaMeus = (f) => meus.some((e) => (e.endsWith('/') ? f.startsWith(e) : f === e || f.startsWith(`${e}/`)));
    const mudados = git(repo, 'diff', '--name-only', de, novo).split(/\r?\n/).filter(Boolean);
    const tocados = mudados.filter(casaMeus);
    for (const f of mudados) {
      if (tocados.includes(f) || !/\.test\.[^/]+$/.test(f)) continue;
      let conteudo;
      try { conteudo = git(repo, 'show', `${novo}:${f}`); } catch { continue; } // apagado na destino
      if (meus.some((m) => conteudo.includes(m))) tocados.push(f);
    }
    if (tocados.length) return { acao: 'mantida', de, para: novo, tocados };

    if (!aplicar) return { acao: 'atualizaria', de, para: novo, tocados: [] };
    const novoTexto = trocarNasRegioes(texto, de, novo);
    const b2 = /```json contrato\r?\n([\s\S]*?)```/.exec(novoTexto);
    let ok = false;
    try { ok = JSON.parse(b2[1]).base.commit === novo; } catch { /* fica falso */ }
    if (!ok) return { ...erro('cabecalho novo nao valida'), para: novo };
    writeFileSync(arquivo, novoTexto); // preserva CRLF/LF
    return { acao: 'atualizada', de, para: novo, tocados: [] };
  } catch (e) {
    return { acao: 'erro', de, para: '', tocados: [], motivo: uma(e) };
  }
}
