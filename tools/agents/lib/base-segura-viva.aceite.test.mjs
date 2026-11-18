// Aceite do v1-infra-20 (escrito pela coordenacao; o worker NAO edita este arquivo, D-456).
// Vermelho na base: erro de um contrato derruba o lote, a troca vale para o texto todo e nao existe a acao `historica`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { atualizarBase } from './base-segura.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const cli = path.join(aqui, '..', 'atualizar-base.mjs');
const git = (repo, ...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim();
const C = '`'.repeat(3);

// contrato no formato real: nota de abertura, bloco json (com um comando que cita a base), prosa historica e secao 4
const contrato = ({ id = 'x', base, branch = 'main', eol = '\n' }) => [
  `# Contrato: \`${id}\``,
  '',
  `> Escrito com base \`${base}\` (nota de abertura).`,
  '',
  `${C}json contrato`,
  '{',
  `  "id": "${id}",`,
  `  "base": { "branch": "${branch}", "commit": "${base}" },`,
  '  "arquivos_permitidos": ["apps/a.ts"],',
  '  "arquivos_de_outro_worker": [],',
  `  "comandos_validacao": ["git diff --name-only ${base}"]`,
  '}',
  C,
  '',
  '## 3. Contexto',
  `Medido na base \`${base}\`: historia que nao muda. Outros hashes que contem o mesmo trecho: ${base}0ff e 1${base}.`,
  '',
  '## 4. Base',
  `\`main\`, commit \`${base}\`.`,
  '',
  '## 5. Arquivos',
  `Na base \`${base}\` nada disto muda.`,
  '',
].join(eol);

// repo com um commit base; `contratos` mora fora do repo
const cenario = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'base-viva-'));
  const repo = path.join(dir, 'repo');
  mkdirSync(path.join(repo, 'apps'), { recursive: true });
  git(dir, 'init', '-q', '-b', 'main', repo);
  git(repo, 'config', 'user.email', 't@t'); git(repo, 'config', 'user.name', 't'); git(repo, 'config', 'core.autocrlf', 'false');
  for (const f of ['a.ts', 'b.ts', 'c.ts']) writeFileSync(path.join(repo, 'apps', f), `${f}\n`);
  git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'base');
  const base = git(repo, 'rev-parse', '--short', 'HEAD');
  const avanca = (arq, texto) => { writeFileSync(path.join(repo, arq), texto); git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'm'); return git(repo, 'rev-parse', '--short', 'HEAD'); };
  const escreve = (nome, texto) => { const arquivo = path.join(dir, nome); writeFileSync(arquivo, texto); return arquivo; };
  return { dir, repo, base, avanca, escreve, fim: () => rmSync(dir, { recursive: true, force: true }) };
};

const lerArq = (a) => readFileSync(a, 'utf8');

test('so troca o hash (palavra inteira) no bloco json, na nota de abertura e no §4; o resto e a quebra de linha ficam iguais', () => {
  for (const eol of ['\n', '\r\n']) {
    const c = cenario();
    try {
      const novo = c.avanca('apps/c.ts', 'c2\n');
      const arquivo = c.escreve('x.md', contrato({ base: c.base, eol }));
      const antes = lerArq(arquivo);
      const r = atualizarBase({ repo: c.repo, arquivo, para: 'main', aplicar: true });
      assert.equal(r.acao, 'atualizada');
      const depois = lerArq(arquivo);
      assert.equal(depois.includes('\r\n'), eol === '\r\n', 'preserva o fim de linha');
      const a = antes.split(eol); const d = depois.split(eol);
      assert.equal(d.length, a.length);
      const troca = [/nota de abertura/, /"commit"/, /comandos_validacao/, /^`main`, commit/];
      let trocadas = 0;
      a.forEach((linha, i) => {
        if (troca.some((re) => re.test(linha))) { assert.equal(d[i], linha.split(c.base).join(novo)); trocadas += 1; }
        else assert.equal(d[i], linha, `linha ${i + 1} fora das tres regioes nao pode mudar`);
      });
      assert.equal(trocadas, 4);
    } finally { c.fim(); }
  }
});

test('base zerada (0000000, como no v1-e1-07): vira acao erro com motivo, sem lancar e sem escrever, mesmo com aplicar', () => {
  const c = cenario();
  try {
    const arquivo = c.escreve('x.md', contrato({ base: '0000000' }));
    const antes = lerArq(arquivo);
    const r = atualizarBase({ repo: c.repo, arquivo, para: 'main', aplicar: true });
    assert.equal(r.acao, 'erro');
    assert.equal(typeof r.motivo, 'string');
    assert.ok(r.motivo.length > 0 && !/\n/.test(r.motivo));
    assert.equal(lerArq(arquivo), antes);
  } finally { c.fim(); }
});

test('commit que nao existe no repo: erro, sem escrever', () => {
  const c = cenario();
  try {
    const arquivo = c.escreve('x.md', contrato({ base: 'deadbee' }));
    const antes = lerArq(arquivo);
    const r = atualizarBase({ repo: c.repo, arquivo, para: 'main', aplicar: true });
    assert.equal(r.acao, 'erro');
    assert.equal(lerArq(arquivo), antes);
  } finally { c.fim(); }
});

test('commit que existe mas nao e ancestral da main (outra branch): erro, sem escrever', () => {
  const c = cenario();
  try {
    git(c.repo, 'checkout', '-q', '-b', 'outra');
    const solto = c.avanca('apps/b.ts', 'solto\n');
    git(c.repo, 'checkout', '-q', 'main');
    c.avanca('apps/c.ts', 'c2\n');
    const arquivo = c.escreve('x.md', contrato({ base: solto }));
    const antes = lerArq(arquivo);
    const r = atualizarBase({ repo: c.repo, arquivo, para: 'main', aplicar: true });
    assert.equal(r.acao, 'erro');
    assert.equal(lerArq(arquivo), antes);
  } finally { c.fim(); }
});

test('JSON do cabecalho quebrado: erro, nao excecao', () => {
  const c = cenario();
  try {
    const arquivo = c.escreve('x.md', contrato({ base: c.base }).replace('"id": "x",', '"id": "x" ,,'));
    const antes = lerArq(arquivo);
    const r = atualizarBase({ repo: c.repo, arquivo, para: 'main', aplicar: true });
    assert.equal(r.acao, 'erro');
    assert.equal(lerArq(arquivo), antes);
  } finally { c.fim(); }
});

test('contrato de outra branch (base.branch diferente de para): historica, intacto mesmo com aplicar', () => {
  const c = cenario();
  try {
    c.avanca('apps/c.ts', 'c2\n');
    const arquivo = c.escreve('x.md', contrato({ base: c.base, branch: 'infra/m2' }));
    const antes = lerArq(arquivo);
    const r = atualizarBase({ repo: c.repo, arquivo, para: 'main', aplicar: true });
    assert.equal(r.acao, 'historica');
    assert.equal(lerArq(arquivo), antes);
  } finally { c.fim(); }
});

test('contrato ja mesclado na main (id em `mesclados`): historica, intacto mesmo com aplicar', () => {
  const c = cenario();
  try {
    c.avanca('apps/c.ts', 'c2\n');
    const arquivo = c.escreve('x.md', contrato({ base: c.base }));
    const antes = lerArq(arquivo);
    const r = atualizarBase({ repo: c.repo, arquivo, para: 'main', aplicar: true, mesclados: new Set(['x']) });
    assert.equal(r.acao, 'historica');
    assert.equal(lerArq(arquivo), antes);
  } finally { c.fim(); }
});

test('despachado vem antes de qualquer erro: base zerada despachada e ignorada, nao erro', () => {
  const c = cenario();
  try {
    const arquivo = c.escreve('x.md', contrato({ base: '0000000' }));
    const r = atualizarBase({ repo: c.repo, arquivo, para: 'main', despachado: true, aplicar: true });
    assert.equal(r.acao, 'ignorada');
  } finally { c.fim(); }
});

// ---- o comando: lote com um contrato de cada tipo ----
const lote = () => {
  const c = cenario();
  const pasta = path.join(c.dir, 'docs', 'v1', 'contratos');
  mkdirSync(pasta, { recursive: true });
  mkdirSync(path.join(c.dir, '_despacho', 'dsp'), { recursive: true });
  git(c.repo, 'checkout', '-q', '-b', 'tarefa/mescl');
  c.avanca('apps/b.ts', 'feito\n');
  git(c.repo, 'checkout', '-q', 'main');
  git(c.repo, 'merge', '--no-ff', '-q', '-m', 'merge: mescl', 'tarefa/mescl');
  const novo = c.avanca('apps/c.ts', 'c2\n');
  const arquivos = {
    seguro: contrato({ id: 'seguro', base: c.base }),
    zerado: contrato({ id: 'zerado', base: '0000000' }),
    fora: contrato({ id: 'fora', base: c.base, branch: 'infra/m2' }),
    mescl: contrato({ id: 'mescl', base: c.base }),
    dsp: contrato({ id: 'dsp', base: c.base }),
  };
  for (const [id, texto] of Object.entries(arquivos)) writeFileSync(path.join(pasta, `${id}.md`), texto);
  const rodar = (...extra) => spawnSync(process.execPath, [cli, '--raiz', c.dir, '--docs', path.join(c.dir, 'docs'), '--repo', c.repo, ...extra], { encoding: 'utf8', env: { ...process.env, NOTEBUS_COR: '0' } });
  const ler = (id) => lerArq(path.join(pasta, `${id}.md`));
  return { c, novo, arquivos, rodar, ler };
};

test('comando sem --aplicar: erro de um contrato nao derruba o lote, historicos nao saem na lista, nada e escrito', () => {
  const l = lote();
  try {
    const r = l.rodar();
    assert.equal(r.status, 1, 'sai 1 quando ha erro');
    assert.match(r.stdout, /^erro zerado \S+/m);
    assert.match(r.stdout, /^atualizaria seguro$/m);
    assert.match(r.stdout, /^ignorada dsp$/m);
    assert.doesNotMatch(r.stdout, /^\S+ (fora|mescl)\b/m);
    assert.match(r.stdout, /\d+ contratos: .*historica/);
    for (const [id, texto] of Object.entries(l.arquivos)) assert.equal(l.ler(id), texto, `${id} nao pode mudar sem --aplicar`);
  } finally { l.c.fim(); }
});

test('comando com --aplicar: so o seguro e reescrito; erro, historicos e despachado ficam byte a byte iguais', () => {
  const l = lote();
  try {
    const r = l.rodar('--aplicar');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^atualizada seguro$/m);
    assert.match(r.stdout, /^erro zerado \S+/m);
    assert.ok(l.ler('seguro').includes(`"commit": "${l.novo}"`));
    assert.ok(!l.ler('seguro').includes(`"commit": "${l.c.base}"`));
    for (const id of ['zerado', 'fora', 'mescl', 'dsp']) assert.equal(l.ler(id), l.arquivos[id], `${id} nao pode mudar`);
  } finally { l.c.fim(); }
});

test('comando sem nenhum erro sai 0 (mantida e ignorada continuam sendo aviso)', () => {
  const l = lote();
  try {
    writeFileSync(path.join(l.c.dir, 'docs', 'v1', 'contratos', 'zerado.md'), contrato({ id: 'zerado', base: l.c.base, branch: 'infra/m2' }));
    const r = l.rodar();
    assert.equal(r.status, 0);
    assert.doesNotMatch(r.stdout, /^erro /m);
  } finally { l.c.fim(); }
});
