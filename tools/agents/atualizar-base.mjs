// Uso: node tools/agents/atualizar-base.mjs [--aplicar] [--raiz ..] [--docs ../notebus-docs/docs] [--repo .] [--para main]
// Lista (ou, com --aplicar, troca) a base dos contratos vivos de v1/contratos. Sai 1 se algum der `erro`; `mantida` e `ignorada` sao aviso.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { atualizarBase } from './lib/base-segura.mjs';
import { modo, pintar, colorirSaida } from './lib/cor.mjs';

const args = process.argv.slice(2);
const opt = (nome, padrao) => { const i = args.indexOf(`--${nome}`); return i >= 0 ? args[i + 1] : padrao; };
const aplicar = args.includes('--aplicar');
const raiz = opt('raiz', '..');
const docs = opt('docs', '../notebus-docs/docs');
const repo = opt('repo', '.');
const para = opt('para', 'main');
const pasta = path.join(docs, 'v1', 'contratos');

const saida = modo({ isTTY: process.stdout.isTTY, env: process.env });
// ids ja mesclados no destino: assunto `merge: <id>`
const mesclados = new Set();
try {
  const log = execFileSync('git', ['--no-optional-locks', '-C', repo, 'log', '--merges', '--format=%s', para], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const s of log.split(/\r?\n/)) { const m = /^merge: (\S+)/.exec(s); if (m) mesclados.add(m[1]); }
} catch { /* sem log: nada e tido como mesclado */ }

const cont = {};
for (const nome of readdirSync(pasta).filter((n) => n.endsWith('.md')).sort()) {
  const arquivo = path.join(pasta, nome);
  const m = /```json contrato\r?\n([\s\S]*?)```/.exec(readFileSync(arquivo, 'utf8'));
  if (!m) continue;
  let id = nome.replace(/\.md$/, '');
  let r;
  try {
    id = JSON.parse(m[1]).id ?? id;
    r = atualizarBase({ repo, arquivo, para, despachado: existsSync(path.join(raiz, '_despacho', id)), aplicar, mesclados });
  } catch (e) {
    r = { acao: 'erro', tocados: [], motivo: String(e?.message ?? e).split(/\r?\n/)[0] };
  }
  cont[r.acao] = (cont[r.acao] ?? 0) + 1;
  if (r.acao === 'historica') continue;
  if (r.acao === 'erro') { console.log(`${pintar('erro', 'erro', saida.cor)} ${id} ${r.motivo}`); process.exitCode = 1; continue; }
  console.log(colorirSaida([r.acao, id, ...(r.acao === 'mantida' ? r.tocados : [])].join(' '), saida.cor));
}
const total = Object.values(cont).reduce((a, b) => a + b, 0);
if (saida.humano) console.log();
console.log(`${total} contratos: ${Object.entries(cont).map(([k, v]) => `${v} ${k}`).join(', ') || 'nenhum'}`);
