// Troca a base de um contrato pendente pela `para` (padrao main), so quando e seguro (infra-18).
// Git so de leitura. Regras: despachado > em_dia > arquivo tocado > teste que le o texto > atualiza.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

export function atualizarBase({ repo, arquivo, para = 'main', despachado = false, aplicar = false }) {
  const texto = readFileSync(arquivo, 'utf8');
  const bloco = /```json contrato\r?\n([\s\S]*?)```/.exec(texto);
  if (!bloco) throw new Error(`sem bloco json contrato: ${arquivo}`);
  const c = JSON.parse(bloco[1]);
  const de = c.base.commit;
  const novo = git(repo, 'rev-parse', '--short', para).trim();
  if (despachado) return { acao: 'ignorada', de, para: novo, tocados: [] };
  if (git(repo, 'rev-parse', de).trim() === git(repo, 'rev-parse', novo).trim()) return { acao: 'em_dia', de, para: novo, tocados: [] };

  const meus = new Set([...(c.arquivos_permitidos ?? []), ...(c.arquivos_de_outro_worker ?? [])]);
  const mudados = git(repo, 'diff', '--name-only', de, novo).split(/\r?\n/).filter(Boolean);
  const tocados = mudados.filter((f) => meus.has(f));
  for (const f of mudados) {
    if (tocados.includes(f) || !/\.test\.[^/]+$/.test(f)) continue;
    let conteudo;
    try { conteudo = git(repo, 'show', `${novo}:${f}`); } catch { continue; } // apagado na destino
    if ([...meus].some((m) => conteudo.includes(m))) tocados.push(f);
  }
  if (tocados.length) return { acao: 'mantida', de, para: novo, tocados };

  if (!aplicar) return { acao: 'atualizaria', de, para: novo, tocados: [] };
  writeFileSync(arquivo, texto.split(de).join(novo)); // preserva CRLF/LF
  return { acao: 'atualizada', de, para: novo, tocados: [] };
}
