// Aceite do contrato v1-infra-26-permissao-do-agy (E-163). Escrito pela coordenacao; o worker nao o edita (D-456).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { conferir, veredito } from './predespacho.mjs';

const SCHEMA = fileURLToPath(new URL('./fixtures/contrato.schema.json', import.meta.url));
const git = (repo, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-C', repo, ...args], { encoding: 'utf8' }).trim();

// repo temporario com tools/x.mjs e tools/x.test.mjs na base; raiz com o gate vigente
const ambiente = () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'agy-negado-'));
  const repo = path.join(tmp, 'repo');
  const raiz = path.join(tmp, 'raiz');
  mkdirSync(path.join(repo, 'tools'), { recursive: true });
  mkdirSync(path.join(raiz, '_gate-bin', 'abc1234', 'tools', 'agents'), { recursive: true });
  writeFileSync(path.join(raiz, '_gate-bin', 'VIGENTE.txt'), 'abc1234\n');
  writeFileSync(path.join(raiz, '_gate-bin', 'abc1234', 'tools', 'agents', 'gate.mjs'), '');
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(repo, 'tools', 'x.mjs'), 'export const x = 1;\n');
  writeFileSync(path.join(repo, 'tools', 'x.test.mjs'), 'export const t = 1;\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'base');
  return { tmp, repo, raiz, base: git(repo, 'rev-parse', 'HEAD'), arquivo: path.join(tmp, 'tarefa-x.md') };
};

const SECAO10 = '\n## 10. Formato de entrega\nCopie o criterio palavra por palavra.\n';

const escreve = (amb, mudar = {}, extra = '') => {
  const cab = {
    id: 'tarefa-x', modo: 'agente normal', executor: { harness: 'claude', modelo: 'm' }, base: { branch: 'main', commit: amb.base },
    pista: 'pista-x', arquivos_permitidos: ['tools/y.mjs'], comandos_validacao: ['npm test --workspace=@notebus/mobile -- src/x.test.ts'],
    limites: { turnos: 20, minutos: 20 }, criterios: ['C1 um'], ...mudar,
  };
  writeFileSync(amb.arquivo, `# c\n\n\`\`\`json contrato\n${JSON.stringify(cab, null, 2)}\n\`\`\`\n${SECAO10}${extra}`);
};
const rodar = (amb) => conferir({ contrato: amb.arquivo, schemaPath: SCHEMA, raiz: amb.raiz, repo: amb.repo, agora: 1000, processos: () => [], login: () => ({ nivel: 'OK', texto: 'login valido' }) });
const nivel = (linhas, codigo) => linhas.filter((l) => l.codigo === codigo).map((l) => l.nivel);
const linha = (linhas, codigo) => linhas.find((l) => l.codigo === codigo);
const agy = { executor: { harness: 'agy', modelo: 'm' } };

const NEGADO = 'node --test tools/agents/lib/gate/estaticas.test.mjs';
const NPM = 'npm test --workspace=@notebus/mobile -- src/x.test.ts';
const permissao = (amb, executor, comandos) => {
  escreve(amb, { executor: { harness: executor, modelo: 'm' }, comandos_validacao: comandos });
  const linhas = rodar(amb);
  return { linhas, niveis: nivel(linhas, 'PERMISSAO_DO_EXECUTOR'), texto: linha(linhas, 'PERMISSAO_DO_EXECUTOR').texto };
};

test('E-163: node --test no contrato do agy sai como AVISO com o comando, e o veredito segue PRONTO', () => {
  const amb = ambiente();
  const r = permissao(amb, 'agy', [NPM, ` ${NEGADO}`]);
  assert.deepEqual(r.niveis, ['AVISO']);
  assert.ok(r.texto.includes('E-163'), r.texto);
  assert.ok(r.texto.includes(NEGADO), r.texto);
  assert.ok(!r.texto.includes(NPM), r.texto);
  assert.match(r.texto, /^[\x20-\x7E]+$/);
  assert.equal(veredito(r.linhas).texto, 'PRONTO');
  rmSync(amb.tmp, { recursive: true, force: true });
});

test('E-163: sem node --test o agy segue OK; claude e opencode nao recebem o aviso', () => {
  const amb = ambiente();
  assert.deepEqual(permissao(amb, 'agy', [NPM, 'npm run typecheck']).niveis, ['OK']);
  assert.deepEqual(permissao(amb, 'claude', [NEGADO]).niveis, ['OK']);
  assert.deepEqual(permissao(amb, 'opencode', [NEGADO]).niveis, ['OK']);
  rmSync(amb.tmp, { recursive: true, force: true });
});

test('E-163: comando fora da lista continua FALTA, em uma linha so', () => {
  const amb = ambiente();
  const r = permissao(amb, 'agy', [NEGADO, 'npm run test']);
  assert.deepEqual(r.niveis, ['FALTA']);
  assert.ok(r.texto.includes('npm run test'), r.texto);
  assert.equal(veredito(r.linhas).texto, 'NAO PRONTO');
  rmSync(amb.tmp, { recursive: true, force: true });
});

test('E-163: o aviso lista ate 3 comandos e diz e mais N', () => {
  const amb = ambiente();
  const cmds = ['a', 'b', 'c', 'd', 'e'].map((n) => `node --test tools/agents/${n}.test.mjs`);
  const r = permissao(amb, 'agy', cmds);
  assert.deepEqual(r.niveis, ['AVISO']);
  assert.ok(r.texto.endsWith(`${cmds.slice(0, 3).join(' | ')} e mais 2`), r.texto);
  rmSync(amb.tmp, { recursive: true, force: true });
});
