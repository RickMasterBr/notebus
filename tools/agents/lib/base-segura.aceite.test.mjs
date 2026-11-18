// Aceite do v1-infra-18 (escrito pela coordenacao; o worker NAO edita este arquivo, D-456).
// Vermelho na base: lib/base-segura.mjs ainda nao existe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { atualizarBase } from './base-segura.mjs';

const git = (repo, ...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim();

const contrato = (base) => `# Contrato: \`x\`

> Escrito com base \`${base}\`.

\`\`\`json contrato
{
  "id": "x",
  "base": { "branch": "main", "commit": "${base}" },
  "arquivos_permitidos": ["apps/a.ts", "apps/a.test.ts"],
  "arquivos_de_outro_worker": ["apps/b.ts"]
}
\`\`\`

## 4. Base
\`main\`, commit \`${base}\`.
`;

// repo com um commit base e o contrato em um arquivo fora do repo
const cenario = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'base-segura-'));
  const repo = path.join(dir, 'repo');
  mkdirSync(path.join(repo, 'apps'), { recursive: true });
  git(dir, 'init', '-q', '-b', 'main', repo);
  git(repo, 'config', 'user.email', 't@t'); git(repo, 'config', 'user.name', 't'); git(repo, 'config', 'core.autocrlf', 'false');
  writeFileSync(path.join(repo, 'apps/a.ts'), 'a\n'); writeFileSync(path.join(repo, 'apps/b.ts'), 'b\n'); writeFileSync(path.join(repo, 'apps/c.ts'), 'c\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'base');
  const base = git(repo, 'rev-parse', '--short', 'HEAD');
  const arquivo = path.join(dir, 'contrato.md');
  writeFileSync(arquivo, contrato(base));
  const avanca = (arq, texto) => { writeFileSync(path.join(repo, arq), texto); git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'm'); return git(repo, 'rev-parse', '--short', 'HEAD'); };
  return { dir, repo, base, arquivo, avanca, fim: () => rmSync(dir, { recursive: true, force: true }) };
};

test('mudanca em arquivo que nao e do contrato: troca a base em todo o texto', () => {
  const c = cenario();
  try {
    const novo = c.avanca('apps/c.ts', 'c2\n');
    const r = atualizarBase({ repo: c.repo, arquivo: c.arquivo, para: 'main', aplicar: true });
    assert.equal(r.acao, 'atualizada');
    const t = readFileSync(c.arquivo, 'utf8');
    assert.ok(!t.includes(c.base), 'o hash antigo some');
    assert.equal(t.split(novo).length - 1, 3, 'cabecalho, nota e secao 4 com o hash novo');
  } finally { c.fim(); }
});

test('sem aplicar: diz que atualizaria e nao escreve', () => {
  const c = cenario();
  try {
    c.avanca('apps/c.ts', 'c2\n');
    const antes = readFileSync(c.arquivo, 'utf8');
    const r = atualizarBase({ repo: c.repo, arquivo: c.arquivo, para: 'main' });
    assert.equal(r.acao, 'atualizaria');
    assert.equal(readFileSync(c.arquivo, 'utf8'), antes);
  } finally { c.fim(); }
});

test('mudanca em arquivo permitido ou de outro worker: mantem a base e diz quais', () => {
  for (const arq of ['apps/a.ts', 'apps/b.ts']) {
    const c = cenario();
    try {
      c.avanca(arq, 'x\n');
      const antes = readFileSync(c.arquivo, 'utf8');
      const r = atualizarBase({ repo: c.repo, arquivo: c.arquivo, para: 'main', aplicar: true });
      assert.equal(r.acao, 'mantida');
      assert.deepEqual(r.tocados, [arq]);
      assert.equal(readFileSync(c.arquivo, 'utf8'), antes);
    } finally { c.fim(); }
  }
});

test('teste que le o texto de um arquivo do contrato mudou: mantem a base', () => {
  const c = cenario();
  try {
    c.avanca('apps/c.test.ts', "readFileSync('apps/a.ts')\n");
    const r = atualizarBase({ repo: c.repo, arquivo: c.arquivo, para: 'main', aplicar: true });
    assert.equal(r.acao, 'mantida');
    assert.deepEqual(r.tocados, ['apps/c.test.ts']);
  } finally { c.fim(); }
});

test('contrato ja despachado: ignorado, texto intacto (evita GATE_DE_OUTRO_CONTRATO)', () => {
  const c = cenario();
  try {
    c.avanca('apps/c.ts', 'c2\n');
    const antes = readFileSync(c.arquivo, 'utf8');
    const r = atualizarBase({ repo: c.repo, arquivo: c.arquivo, para: 'main', despachado: true, aplicar: true });
    assert.equal(r.acao, 'ignorada');
    assert.equal(readFileSync(c.arquivo, 'utf8'), antes);
  } finally { c.fim(); }
});

test('base ja igual ao destino: em_dia, nada escrito', () => {
  const c = cenario();
  try {
    const antes = readFileSync(c.arquivo, 'utf8');
    const r = atualizarBase({ repo: c.repo, arquivo: c.arquivo, para: 'main', aplicar: true });
    assert.equal(r.acao, 'em_dia');
    assert.equal(readFileSync(c.arquivo, 'utf8'), antes);
  } finally { c.fim(); }
});
