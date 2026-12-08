import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { lerAceites, rodarNaBase, sha256De, sha256Texto } from './aceite.mjs';

const git = (repo, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-C', repo, ...args], { encoding: 'utf8' }).trim();
const aceitesTmp = () => readdirSync(tmpdir()).filter((n) => n.startsWith('aceite-')).sort();

// repo temporario com um commit base; nada fora do tmp
const ambiente = () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'aceite-amb-'));
  const repo = path.join(tmp, 'repo');
  const raiz = path.join(tmp, 'raiz');
  mkdirSync(repo);
  mkdirSync(raiz);
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(repo, 'x.mjs'), 'export const x = 1;\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'base');
  const base = git(repo, 'rev-parse', 'HEAD');
  const contrato = { id: 'tarefa-x', pista: 'pista-x', base: { branch: 'main', commit: base } };
  return { tmp, repo, raiz, base, contrato };
};

const estado = (amb) => ({ head: git(amb.repo, 'rev-parse', 'HEAD'), status: git(amb.repo, 'status', '--short'), arvores: git(amb.repo, 'worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('worktree ')).length });

// roda e confere que nada ficou: main intacta, so a arvore principal, sem pasta aceite-*
const roda = (amb, aceite, extra = {}) => {
  const antes = estado(amb);
  const pastas = aceitesTmp();
  const r = rodarNaBase({ contrato: amb.contrato, aceite, repo: amb.repo, raiz: amb.raiz, ...extra });
  assert.deepEqual(estado(amb), antes);
  assert.equal(antes.arvores, 1);
  assert.deepEqual(aceitesTmp(), pastas);
  return r;
};

const aceiteDe = (amb, corpo, comando = 'node --test') => {
  const origem = path.join(amb.tmp, 'a.aceite.test.mjs');
  writeFileSync(origem, corpo);
  return { origem, destino: 'tests/a.aceite.test.mjs', comando };
};

const VERMELHO = "import { x } from '../x.mjs';\nimport { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('a', () => assert.equal(x, 2));\n";
const VERDE = VERMELHO.replace('x, 2', 'x, 1');

test('lerAceites: origem resolvida a partir da pasta do contrato, destino com barra normal', () => {
  const [a] = lerAceites({ aceite: [{ origem: 'sub/a.js', destino: 'tests\\a.aceite.test.js', comando: 'c' }] }, path.join('pasta', 'c.md'));
  assert.equal(a.origem, path.resolve('pasta', 'sub', 'a.js'));
  assert.equal(a.origemRel, 'sub/a.js');
  assert.equal(a.destino, 'tests/a.aceite.test.js');
  assert.equal(a.comando, 'c');
});

test('lerAceites: sem aceite devolve lista vazia e entrada malformada e ignorada', () => {
  assert.deepEqual(lerAceites({}, 'c.md'), []);
  assert.deepEqual(lerAceites({ aceite: 'x' }, 'c.md'), []);
  const ruins = [null, 3, 'x', [], { origem: 'a' }, { origem: 'a', destino: 'b', comando: 7 }, { origem: '', destino: 'b', comando: 'c' }];
  assert.deepEqual(lerAceites({ aceite: ruins }, 'c.md'), []);
  assert.equal(lerAceites({ aceite: [...ruins, { origem: 'a', destino: 'b', comando: 'c' }] }, 'c.md').length, 1);
});

test('sha256De: valor conhecido', () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'aceite-sha-'));
  const f = path.join(tmp, 'f.txt');
  writeFileSync(f, 'abc');
  assert.equal(sha256De(f), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  rmSync(tmp, { recursive: true, force: true });
});

test('rodarNaBase: vermelho quando o comando sai com codigo diferente de 0', () => {
  const amb = ambiente();
  const r = roda(amb, aceiteDe(amb, VERMELHO));
  assert.equal(r.estado, 'vermelho', r.resumo);
  assert.match(r.resumo, /^codigo 1/);
  rmSync(amb.tmp, { recursive: true, force: true });
});

test('rodarNaBase: verde quando sai com 0', () => {
  const amb = ambiente();
  const r = roda(amb, aceiteDe(amb, VERDE));
  assert.equal(r.estado, 'verde', r.resumo);
  rmSync(amb.tmp, { recursive: true, force: true });
});

test('rodarNaBase: nao_rodou quando o comando nao existe', () => {
  const amb = ambiente();
  const r = roda(amb, aceiteDe(amb, VERDE, 'naoexiste123'));
  assert.equal(r.estado, 'nao_rodou', r.resumo);
  rmSync(amb.tmp, { recursive: true, force: true });
});

test('rodarNaBase: nao_rodou quando estoura o tempo', () => {
  const amb = ambiente();
  const r = roda(amb, aceiteDe(amb, VERDE, 'node -e "setTimeout(()=>{},2000)"'), { timeoutMs: 300 });
  assert.equal(r.estado, 'nao_rodou', r.resumo);
  rmSync(amb.tmp, { recursive: true, force: true });
});

test('rodarNaBase: nao_rodou com base inexistente, sem worktree nem pasta sobrando', () => {
  const amb = ambiente();
  amb.contrato.base.commit = 'deadbeefdeadbeef';
  const r = roda(amb, aceiteDe(amb, VERDE));
  assert.equal(r.estado, 'nao_rodou', r.resumo);
  rmSync(amb.tmp, { recursive: true, force: true });
});

test('rodarNaBase: o arquivo de aceite so existe na copia, nao no repositorio', () => {
  const amb = ambiente();
  roda(amb, aceiteDe(amb, VERMELHO));
  assert.equal(readdirSync(amb.repo).includes('tests'), false);
  rmSync(amb.tmp, { recursive: true, force: true });
});

test('N0 sha256Texto: CRLF e LF dao o mesmo valor; texto diferente, outro', () => {
  assert.equal(sha256Texto('a\r\nb\r\n'), sha256Texto('a\nb\n'));
  assert.equal(sha256Texto(Buffer.from('a\r\nb\r\n')), sha256Texto('a\nb\n'));
  assert.notEqual(sha256Texto('a\nb\n'), sha256Texto('a\nc\n'));
});

test('D-535 rodarNaBase: nao escreve em .git/worktrees, nao cria .lock e preserva node_modules alvo ao remover junction', () => {
  const amb = ambiente();
  mkdirSync(path.join(amb.repo, 'node_modules'), { recursive: true });
  writeFileSync(path.join(amb.repo, 'node_modules', 'marcador.txt'), 'intacto');
  const r = roda(amb, aceiteDe(amb, VERMELHO));
  assert.equal(r.estado, 'vermelho', r.resumo);
  assert.equal(existsSync(path.join(amb.repo, '.git', 'worktrees')), false);
  assert.deepEqual(readdirSync(path.join(amb.repo, '.git')).filter((n) => n.endsWith('.lock')), []);
  assert.equal(readFileSync(path.join(amb.repo, 'node_modules', 'marcador.txt'), 'utf8'), 'intacto');
  rmSync(amb.tmp, { recursive: true, force: true });
});
