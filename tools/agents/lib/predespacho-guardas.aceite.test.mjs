// Aceite do contrato v1-infra-25-guardas-do-pre-despacho (S-335). Escrito pela coordenacao; o worker nao o edita (D-456).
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
  const tmp = mkdtempSync(path.join(tmpdir(), 'guardas-'));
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
const REGRAS_AGY = '\nUm comando por chamada, sem ponto e virgula. Nao termine com tarefa em segundo plano.\n';

const escreve = (amb, mudar = {}, extra = '') => {
  const cab = {
    id: 'tarefa-x', modo: 'agente normal', executor: { harness: 'claude', modelo: 'm' }, base: { branch: 'main', commit: amb.base },
    pista: 'pista-x', arquivos_permitidos: ['tools/y.mjs'], comandos_validacao: ['npm test'],
    limites: { turnos: 20, minutos: 20 }, criterios: ['C1 um'], ...mudar,
  };
  writeFileSync(amb.arquivo, `# c\n\n\`\`\`json contrato\n${JSON.stringify(cab, null, 2)}\n\`\`\`\n${SECAO10}${extra}`);
};
const rodar = (amb) => conferir({ contrato: amb.arquivo, schemaPath: SCHEMA, raiz: amb.raiz, repo: amb.repo, agora: 1000, processos: () => [] });
const nivel = (linhas, codigo) => linhas.filter((l) => l.codigo === codigo).map((l) => l.nivel);
const linha = (linhas, codigo) => linhas.find((l) => l.codigo === codigo);
const agy = { executor: { harness: 'agy', modelo: 'm' } };
const g = (verificacao, caminho) => ({ verificacao, caminho, motivo: 'teste' });

test('E-31: contrato do agy sem a regra de segundo plano da FALTA e NAO PRONTO', () => {
  const amb = ambiente();
  escreve(amb, agy, '\nUm comando por chamada.\n');
  const linhas = rodar(amb);
  assert.deepEqual(nivel(linhas, 'AGY_SEM_REGRA_DE_ESPERA'), ['FALTA']);
  assert.equal(veredito(linhas).texto, 'NAO PRONTO');
  rmSync(amb.tmp, { recursive: true, force: true });
});

test('ideia 501: contrato do agy sem "um comando por chamada" da FALTA; com as duas regras, as duas linhas dao OK', () => {
  const amb = ambiente();
  escreve(amb, agy, '\nNao termine com tarefa em segundo plano.\n');
  assert.deepEqual(nivel(rodar(amb), 'AGY_SEM_UM_COMANDO'), ['FALTA']);
  escreve(amb, agy, REGRAS_AGY.toUpperCase());
  const linhas = rodar(amb);
  assert.deepEqual(nivel(linhas, 'AGY_SEM_UM_COMANDO'), ['OK']);
  assert.deepEqual(nivel(linhas, 'AGY_SEM_REGRA_DE_ESPERA'), ['OK']);
  for (const h of ['claude', 'opencode']) {
    escreve(amb, { executor: { harness: h, modelo: 'm' } });
    assert.deepEqual(nivel(rodar(amb), 'AGY_SEM_UM_COMANDO'), [], h);
  }
  rmSync(amb.tmp, { recursive: true, force: true });
});

test('D-517: o agy pode rodar node --test em um arquivo .test.mjs de tools/agents e nada alem disso', () => {
  const amb = ambiente();
  for (const cmd of ['node --test tools/agents/lib/predespacho.test.mjs', 'node --test tools/agents/merge.test.mjs']) {
    escreve(amb, { ...agy, comandos_validacao: [cmd] }, REGRAS_AGY);
    assert.deepEqual(nivel(rodar(amb), 'PERMISSAO_DO_EXECUTOR'), ['OK'], cmd);
  }
  for (const cmd of ['node --test tools/agents/', 'node --test "tools/agents/**/*.test.mjs"', 'node --test apps/mobile/x.test.mjs', 'node --test tools/agents/../../x.test.mjs', 'node --test tools/agents/lib/x.mjs', 'node tools/agents/lib/x.test.mjs', 'node --test tools/agents/a.test.mjs tools/agents/b.test.mjs']) {
    escreve(amb, { ...agy, comandos_validacao: [cmd] }, REGRAS_AGY);
    assert.deepEqual(nivel(rodar(amb), 'PERMISSAO_DO_EXECUTOR'), ['FALTA'], cmd);
  }
  rmSync(amb.tmp, { recursive: true, force: true });
});

test('A86: arquivo de tools/agents/ sem excecao G06 da AVISO com o arquivo; G06 na pasta ou no arquivo da OK; o veredito nao muda', () => {
  const amb = ambiente();
  const permitidos = { arquivos_permitidos: ['tools/agents/lib/a.mjs', 'tools/y.mjs'] };
  escreve(amb, permitidos);
  let linhas = rodar(amb);
  assert.deepEqual(nivel(linhas, 'TOOLS_AGENTS_SEM_EXCECAO'), ['AVISO']);
  assert.match(linha(linhas, 'TOOLS_AGENTS_SEM_EXCECAO').texto, /tools\/agents\/lib\/a\.mjs/);
  assert.doesNotMatch(linha(linhas, 'TOOLS_AGENTS_SEM_EXCECAO').texto, /tools\/y\.mjs/);
  assert.equal(veredito(linhas).texto, 'PRONTO');
  escreve(amb, { ...permitidos, excecoes_gate: [g('G07', 'tools/agents/lib/a.mjs')] });
  assert.deepEqual(nivel(rodar(amb), 'TOOLS_AGENTS_SEM_EXCECAO'), ['AVISO'], 'G07 nao cobre G06');
  for (const caminho of ['tools/agents/', 'tools/agents/lib/a.mjs']) {
    escreve(amb, { ...permitidos, excecoes_gate: [g('G06', caminho)] });
    assert.deepEqual(nivel(rodar(amb), 'TOOLS_AGENTS_SEM_EXCECAO'), ['OK'], caminho);
  }
  escreve(amb);
  assert.deepEqual(nivel(rodar(amb), 'TOOLS_AGENTS_SEM_EXCECAO'), ['OK']);
  rmSync(amb.tmp, { recursive: true, force: true });
});
