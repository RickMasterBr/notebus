// Uso: node tools/agents/atualizar-base.mjs [--aplicar] [--raiz ..] [--docs ../notebus-docs/docs] [--repo .] [--para main]
// Lista (ou, com --aplicar, troca) a base dos contratos pendentes de v1/contratos. Sai 0 mesmo com `mantida`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { atualizarBase } from './lib/base-segura.mjs';
import { modo, colorirSaida } from './lib/cor.mjs';

const args = process.argv.slice(2);
const opt = (nome, padrao) => { const i = args.indexOf(`--${nome}`); return i >= 0 ? args[i + 1] : padrao; };
const aplicar = args.includes('--aplicar');
const raiz = opt('raiz', '..');
const docs = opt('docs', '../notebus-docs/docs');
const repo = opt('repo', '.');
const para = opt('para', 'main');
const pasta = path.join(docs, 'v1', 'contratos');

const saida = modo({ isTTY: process.stdout.isTTY, env: process.env });
const cont = {};
for (const nome of readdirSync(pasta).filter((n) => n.endsWith('.md')).sort()) {
  const arquivo = path.join(pasta, nome);
  const m = /```json contrato\r?\n([\s\S]*?)```/.exec(readFileSync(arquivo, 'utf8'));
  if (!m) continue;
  const { id } = JSON.parse(m[1]);
  const despachado = existsSync(path.join(raiz, '_despacho', id));
  const r = atualizarBase({ repo, arquivo, para, despachado, aplicar });
  cont[r.acao] = (cont[r.acao] ?? 0) + 1;
  console.log(colorirSaida([r.acao, id, ...(r.acao === 'mantida' ? r.tocados : [])].join(' '), saida.cor));
}
const total = Object.values(cont).reduce((a, b) => a + b, 0);
if (saida.humano) console.log();
console.log(`${total} contratos: ${Object.entries(cont).map(([k, v]) => `${v} ${k}`).join(', ') || 'nenhum'}`);
