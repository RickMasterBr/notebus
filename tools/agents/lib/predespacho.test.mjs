import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { adquirir } from './trava.mjs';
import { conferir, formatar, veredito, loginPadrao } from './predespacho.mjs';

const SCHEMA = fileURLToPath(new URL('./fixtures/contrato.schema.json', import.meta.url));
const AGORA = 1000;

const git = (repo, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-C', repo, ...args], { encoding: 'utf8' }).trim();

// repo temporario com a branch main, raiz com o gate vigente e o contrato padrao; nada fora do tmp
const ambiente = ({ arquivos = { 'tools/x.mjs': 'export const x = 1;\n', 'tools/x.test.mjs': "import { readFileSync } from 'node:fs';\nreadFileSync('tools/x.mjs');\n" } } = {}) => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'predesp-'));
  const repo = path.join(tmp, 'repo');
  const raiz = path.join(tmp, 'raiz');
  mkdirSync(repo);
  mkdirSync(path.join(raiz, '_gate-bin', 'abc1234', 'tools', 'agents'), { recursive: true });
  writeFileSync(path.join(raiz, '_gate-bin', 'VIGENTE.txt'), 'abc1234\n');
  writeFileSync(path.join(raiz, '_gate-bin', 'abc1234', 'tools', 'agents', 'gate.mjs'), '');
  git(repo, 'init', '-q', '-b', 'main');
  for (const [nome, texto] of Object.entries(arquivos)) {
    mkdirSync(path.dirname(path.join(repo, nome)), { recursive: true });
    writeFileSync(path.join(repo, nome), texto);
  }
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'base');
  const base = git(repo, 'rev-parse', 'HEAD');
  const arquivo = path.join(tmp, 'tarefa-x.md');
  return { tmp, repo, raiz, base, arquivo };
};

const SECAO10 = '\n## 10. Formato de entrega\nCopie o criterio palavra por palavra.\n\n## 11. Criterios\n';

const escreve = (amb, mudar = {}, secao10 = SECAO10) => {
  const cab = {
    id: 'tarefa-x', modo: 'agente normal', executor: { harness: 'claude', modelo: 'sonnet' }, base: { branch: 'main', commit: amb.base },
    pista: 'pista-x', arquivos_permitidos: ['tools/y.mjs'], comandos_validacao: ['node --test tools/y.test.mjs'],
    limites: { turnos: 20, minutos: 20 }, criterios: ['C1 um'], ...mudar,
  };
  for (const k of Object.keys(cab)) if (cab[k] === undefined) delete cab[k];
  writeFileSync(amb.arquivo, `# c\n\n\`\`\`json contrato\n${JSON.stringify(cab, null, 2)}\n\`\`\`\n${secao10}`);
};

const rodar = (amb, extra = {}) => conferir({ contrato: amb.arquivo, schemaPath: SCHEMA, raiz: amb.raiz, repo: amb.repo, agora: AGORA, processos: () => [], login: () => ({ nivel: 'OK', texto: 'claude com login valido' }), ...extra });
const nivel = (linhas, codigo) => linhas.filter((l) => l.codigo === codigo).map((l) => l.nivel);
const limpa = (amb) => rmSync(amb.tmp, { recursive: true, force: true });
const tudo = (dir) => readdirSync(dir, { recursive: true }).sort();

test('contrato bom: tudo OK, formato ASCII de uma linha e PRONTO', () => {
  const amb = ambiente();
  escreve(amb);
  const linhas = rodar(amb);
  assert.ok(linhas.every((l) => l.nivel === 'OK'), linhas.map(formatar).join('\n'));
  assert.deepEqual(veredito(linhas), { texto: 'PRONTO', codigo: 0 });
  for (const l of linhas) assert.match(formatar(l), /^(OK|FALTA|AVISO) [A-Z_]+ [\x20-\x7E]+$/);
  limpa(amb);
});

test('veredito: uma linha FALTA faz NAO PRONTO com codigo 1; AVISO sozinho nao', () => {
  assert.deepEqual(veredito([{ nivel: 'OK' }, { nivel: 'FALTA' }]), { texto: 'NAO PRONTO', codigo: 1 });
  assert.deepEqual(veredito([{ nivel: 'AVISO' }, { nivel: 'OK' }]), { texto: 'PRONTO', codigo: 0 });
});

test('BASE_VELHA: prefixo da base atual passa; commit antigo falha', () => {
  const amb = ambiente();
  escreve(amb, { base: { branch: 'main', commit: amb.base.slice(0, 7) } });
  assert.deepEqual(nivel(rodar(amb), 'BASE_VELHA'), ['OK']);
  writeFileSync(path.join(amb.repo, 'novo.txt'), 'n');
  git(amb.repo, 'add', 'novo.txt');
  git(amb.repo, 'commit', '-q', '-m', 'andou');
  assert.deepEqual(nivel(rodar(amb), 'BASE_VELHA'), ['FALTA']);
  escreve(amb, { base: { branch: 'main', commit: git(amb.repo, 'rev-parse', 'HEAD') } });
  assert.deepEqual(nivel(rodar(amb), 'BASE_VELHA'), ['OK']);
  limpa(amb);
});

test('CONTRATO_INVALIDO e SEM_PISTA_NO_CABECALHO', () => {
  const amb = ambiente();
  escreve(amb, { criterios: undefined });
  assert.deepEqual(nivel(rodar(amb), 'CONTRATO_INVALIDO'), ['FALTA']);
  assert.deepEqual(nivel(rodar(amb), 'SEM_PISTA_NO_CABECALHO'), ['OK']);
  escreve(amb, { pista: undefined });
  const linhas = rodar(amb);
  assert.deepEqual(nivel(linhas, 'SEM_PISTA_NO_CABECALHO'), ['FALTA']);
  assert.deepEqual(nivel(linhas, 'CONTRATO_INVALIDO'), ['FALTA']);
  writeFileSync(amb.arquivo, 'sem cabecalho\n');
  assert.deepEqual(rodar(amb).map((l) => `${l.nivel} ${l.codigo}`), ['FALTA CONTRATO_INVALIDO']);
  limpa(amb);
});

test('SUITE_INTEIRA: ** e a pasta inteira falham; com manual vira AVISO; arquivo exato passa', () => {
  const amb = ambiente();
  for (const cmd of ['node --test tools/agents/**/*.test.mjs', 'node --test tools/agents', 'node --test tools\\agents\\']) {
    escreve(amb, { comandos_validacao: [cmd] });
    assert.deepEqual(nivel(rodar(amb), 'SUITE_INTEIRA'), ['FALTA'], cmd);
    assert.deepEqual(nivel(rodar(amb, { manual: true }), 'SUITE_INTEIRA'), ['AVISO'], cmd);
  }
  escreve(amb, { comandos_validacao: ['node --test tools/agents/lib/a.test.mjs', 'git status --short'] });
  assert.deepEqual(nivel(rodar(amb), 'SUITE_INTEIRA'), ['OK']);
  limpa(amb);
});

test('TRAVA_CHEIA: 3 ativos passam, 4 falham (maximo 4); GATE_OCUPADO e so AVISO', () => {
  const amb = ambiente();
  escreve(amb);
  adquirir({ raiz: amb.raiz, id: 'a', minutos: 5, max: 4, agora: AGORA });
  adquirir({ raiz: amb.raiz, id: 'b', minutos: 5, max: 4, agora: AGORA });
  adquirir({ raiz: amb.raiz, id: 'c', minutos: 5, max: 4, agora: AGORA });
  assert.deepEqual(nivel(rodar(amb), 'TRAVA_CHEIA'), ['OK']);
  adquirir({ raiz: amb.raiz, id: 'd', minutos: 5, max: 4, agora: AGORA });
  const linhas = rodar(amb);
  assert.deepEqual(nivel(linhas, 'TRAVA_CHEIA'), ['FALTA']);
  assert.match(linhas.find((l) => l.codigo === 'TRAVA_CHEIA').texto, /4 despachos ativos \(maximo 4\)/);
  assert.deepEqual(nivel(linhas, 'GATE_OCUPADO'), ['OK']);
  adquirir({ raiz: amb.raiz, id: 'g', minutos: 5, max: 1, agora: AGORA, pasta: '_trava-gate' });
  assert.deepEqual(nivel(rodar(amb), 'GATE_OCUPADO'), ['AVISO']);
  limpa(amb);
});

test('TRAVA_CHEIA nao conta a trava vencida e nao a apaga', () => {
  const amb = ambiente();
  escreve(amb);
  adquirir({ raiz: amb.raiz, id: 'a', minutos: 1, max: 2, agora: 0 });
  adquirir({ raiz: amb.raiz, id: 'b', minutos: 1, max: 2, agora: 0 });
  assert.deepEqual(nivel(rodar(amb, { agora: 10 * 60000 }), 'TRAVA_CHEIA'), ['OK']);
  assert.deepEqual(readdirSync(path.join(amb.raiz, '_despacho', '_trava')).sort(), ['a.lock', 'b.lock']);
  limpa(amb);
});

test('PISTA_ANTIGA: pasta existente ou branch tarefa/<id>', () => {
  const amb = ambiente();
  escreve(amb);
  mkdirSync(path.join(amb.raiz, 'pistas', 'pista-x'), { recursive: true });
  assert.deepEqual(nivel(rodar(amb), 'PISTA_ANTIGA'), ['FALTA']);
  rmSync(path.join(amb.raiz, 'pistas'), { recursive: true });
  assert.deepEqual(nivel(rodar(amb), 'PISTA_ANTIGA'), ['OK']);
  git(amb.repo, 'branch', 'tarefa/tarefa-x');
  assert.deepEqual(nivel(rodar(amb), 'PISTA_ANTIGA'), ['FALTA']);
  limpa(amb);
});

test('GATE_VIGENTE_AUSENTE: sem VIGENTE.txt, sem a copia, ou commit torto', () => {
  const amb = ambiente();
  escreve(amb);
  const vig = path.join(amb.raiz, '_gate-bin', 'VIGENTE.txt');
  writeFileSync(vig, 'ffff999\n');
  assert.deepEqual(nivel(rodar(amb), 'GATE_VIGENTE_AUSENTE'), ['FALTA']);
  writeFileSync(vig, 'lixo\n');
  assert.deepEqual(nivel(rodar(amb), 'GATE_VIGENTE_AUSENTE'), ['FALTA']);
  rmSync(vig);
  assert.deepEqual(nivel(rodar(amb), 'GATE_VIGENTE_AUSENTE'), ['FALTA']);
  writeFileSync(vig, 'abc1234\n');
  assert.deepEqual(nivel(rodar(amb), 'GATE_VIGENTE_AUSENTE'), ['OK']);
  limpa(amb);
});

test('JA_DESPACHADO: so AVISO quando _despacho/<id> existe', () => {
  const amb = ambiente();
  escreve(amb);
  assert.deepEqual(nivel(rodar(amb), 'JA_DESPACHADO'), ['OK']);
  mkdirSync(path.join(amb.raiz, '_despacho', 'tarefa-x'), { recursive: true });
  const linhas = rodar(amb);
  assert.deepEqual(nivel(linhas, 'JA_DESPACHADO'), ['AVISO']);
  assert.deepEqual(veredito(linhas).codigo, 0);
  limpa(amb);
});

test('LE_O_TEXTO: teste de fora que le o arquivo permitido avisa; teste na lista ou sem readFileSync nao', () => {
  const amb = ambiente({ arquivos: {
    'tools/x.mjs': 'export const x = 1;\n',
    'tools/x.test.mjs': "import { readFileSync } from 'node:fs';\nreadFileSync('tools/x.mjs');\n",
    'tools/z.test.mjs': "import { x } from './x.mjs';\n",
  } });
  escreve(amb, { arquivos_permitidos: ['tools/x.mjs'] });
  let linhas = rodar(amb).filter((l) => l.codigo === 'LE_O_TEXTO');
  assert.equal(linhas.length, 1);
  assert.equal(linhas[0].nivel, 'AVISO');
  assert.match(linhas[0].texto, /tools\/x\.test\.mjs.*tools\/x\.mjs/);
  assert.doesNotMatch(linhas[0].texto, /z\.test/);
  escreve(amb, { arquivos_permitidos: ['tools/x.mjs', 'tools/x.test.mjs'] });
  linhas = rodar(amb).filter((l) => l.codigo === 'LE_O_TEXTO');
  assert.deepEqual(linhas.map((l) => l.nivel), ['OK']);
  limpa(amb);
});

test('LE_O_TEXTO_SEM_COMANDO: teste que le o texto e nao esta nos comandos da FALTA; citado da OK; manual vira AVISO', () => {
  const amb = ambiente({ arquivos: {
    'tools/x.mjs': 'export const x = 1;\n',
    'tools/x.test.mjs': "import { readFileSync } from 'node:fs';\nreadFileSync('tools/x.mjs');\n",
    'tools/w.test.mjs': "import { readFileSync } from 'node:fs';\nreadFileSync('tools/x.mjs');\n",
  } });
  escreve(amb, { arquivos_permitidos: ['tools/x.mjs'], comandos_validacao: ['node --test tools\\x.test.mjs'] });
  const linhas = rodar(amb).filter((l) => l.codigo === 'LE_O_TEXTO_SEM_COMANDO');
  assert.deepEqual(linhas.map((l) => l.nivel), ['FALTA']);
  assert.match(linhas[0].texto, /tools\/w\.test\.mjs/);
  assert.doesNotMatch(linhas[0].texto, /x\.test/);
  assert.deepEqual(nivel(rodar(amb, { manual: true }), 'LE_O_TEXTO_SEM_COMANDO'), ['AVISO']);
  escreve(amb, { arquivos_permitidos: ['tools/x.mjs'], comandos_validacao: ['node --test tools/x.test.mjs', 'node --test w.test.mjs'] });
  assert.deepEqual(nivel(rodar(amb), 'LE_O_TEXTO_SEM_COMANDO'), ['OK']);
  limpa(amb);
});

test('LE_O_TEXTO_SEM_COMANDO: lista ate 5 testes e diz e mais N; sem achado da OK', () => {
  const leitor = "import { readFileSync } from 'node:fs';\nreadFileSync('tools/x.mjs');\n";
  const arquivos = { 'tools/x.mjs': 'export const x = 1;\n' };
  for (let i = 1; i <= 7; i++) arquivos[`tools/t${i}.test.mjs`] = leitor;
  const amb = ambiente({ arquivos });
  escreve(amb, { arquivos_permitidos: ['tools/x.mjs'] });
  const linhas = rodar(amb).filter((l) => l.codigo === 'LE_O_TEXTO_SEM_COMANDO');
  assert.equal(linhas.length, 1);
  assert.equal((linhas[0].texto.match(/\.test\.mjs/g) ?? []).length, 5);
  assert.match(linhas[0].texto, /e mais 2$/);
  limpa(amb);
  const vazio = ambiente();
  escreve(vazio, { arquivos_permitidos: ['tools/outro.mjs'] });
  assert.deepEqual(nivel(rodar(vazio), 'LE_O_TEXTO_SEM_COMANDO'), ['OK']);
  limpa(vazio);
});

test('SEM_FRASE_CRITERIOS: sem secao ou sem a expressao FALTA; com a expressao (qualquer caixa) OK; manual vira AVISO', () => {
  const amb = ambiente();
  escreve(amb, {}, '');
  assert.deepEqual(nivel(rodar(amb), 'SEM_FRASE_CRITERIOS'), ['FALTA']);
  assert.deepEqual(nivel(rodar(amb, { manual: true }), 'SEM_FRASE_CRITERIOS'), ['AVISO']);
  escreve(amb, {}, '\n## 10. Formato\nResuma os criterios.\n\n## 11. Criterios\nPALAVRA POR PALAVRA fora da secao.\n');
  assert.deepEqual(nivel(rodar(amb), 'SEM_FRASE_CRITERIOS'), ['FALTA']);
  escreve(amb, {}, '\n## 10. Formato\nCopie PALAVRA POR PALAVRA.\n\n## 11. Criterios\n');
  assert.deepEqual(nivel(rodar(amb), 'SEM_FRASE_CRITERIOS'), ['OK']);
  limpa(amb);
});

test('EDITOR_ABERTO: code, Code.exe e CODE.EXE avisam; Codex.exe, node.exe e funcao que lanca dao OK; nunca FALTA', () => {
  const amb = ambiente();
  escreve(amb);
  for (const nome of ['Code.exe', 'code', 'CODE.EXE']) {
    const linhas = rodar(amb, { processos: () => ['node.exe', nome] });
    assert.deepEqual(nivel(linhas, 'EDITOR_ABERTO'), ['AVISO'], nome);
    assert.match(formatar(linhas.find((l) => l.codigo === 'EDITOR_ABERTO')), /^AVISO EDITOR_ABERTO feche o VS Code antes do rodar \(A16\)$/);
    assert.equal(veredito(linhas).codigo, 0);
  }
  assert.deepEqual(nivel(rodar(amb, { processos: () => ['Codex.exe', 'node.exe'] }), 'EDITOR_ABERTO'), ['OK']);
  assert.deepEqual(nivel(rodar(amb, { processos: () => { throw new Error('x'); } }), 'EDITOR_ABERTO'), ['OK']);
  limpa(amb);
});

const exec = (harness) => ({ harness, modelo: 'm' });

test('PERMISSAO_DO_EXECUTOR: agy fora da lista falha; dentro da lista passa; opencode com pipe falha; claude nao confere', () => {
  const amb = ambiente();
  for (const cmd of ['node --test x', 'npm run test', 'npm test && npm run typecheck']) {
    escreve(amb, { executor: exec('agy'), comandos_validacao: [cmd] });
    assert.deepEqual(nivel(rodar(amb), 'PERMISSAO_DO_EXECUTOR'), ['FALTA'], cmd);
  }
  escreve(amb, { executor: exec('agy'), comandos_validacao: ['npm test --workspace=@notebus/mobile -- x', ' git status --short', 'npm run typecheck', 'npx vitest run'] });
  assert.deepEqual(nivel(rodar(amb), 'PERMISSAO_DO_EXECUTOR'), ['OK']);
  escreve(amb, { executor: exec('opencode'), comandos_validacao: ['cmd1 | cmd2'] });
  assert.deepEqual(nivel(rodar(amb), 'PERMISSAO_DO_EXECUTOR'), ['FALTA']);
  escreve(amb, { executor: exec('opencode'), comandos_validacao: ['node --test x'] });
  assert.deepEqual(nivel(rodar(amb), 'PERMISSAO_DO_EXECUTOR'), ['OK']);
  escreve(amb, { executor: exec('claude'), comandos_validacao: ['node --test x', 'a | b'] });
  assert.deepEqual(nivel(rodar(amb), 'PERMISSAO_DO_EXECUTOR'), ['OK']);
  limpa(amb);
});

test('PERMISSAO_DO_EXECUTOR: lista ate 3 comandos e diz e mais N', () => {
  const amb = ambiente();
  escreve(amb, { executor: exec('agy'), comandos_validacao: ['a1', 'a2', 'a3', 'a4', 'a5'] });
  const l = rodar(amb).find((x) => x.codigo === 'PERMISSAO_DO_EXECUTOR');
  assert.equal(l.nivel, 'FALTA');
  assert.match(l.texto, /a1 \| a2 \| a3 e mais 2$/);
  limpa(amb);
});

test('D-522: agy sem regras de texto fica PRONTO sem AGY_SEM_*; TOOLS_AGENTS_SEM_EXCECAO e FALTA e trunca acima de 3', () => {
  const amb = ambiente();
  escreve(amb, { executor: exec('agy'), comandos_validacao: ['npm test --workspace=@notebus/mobile -- src/x.test.ts'] });
  const linhas = rodar(amb);
  assert.deepEqual(nivel(linhas, 'AGY_SEM_REGRA_DE_ESPERA'), []);
  assert.deepEqual(nivel(linhas, 'AGY_SEM_UM_COMANDO'), []);
  assert.deepEqual(veredito(linhas), { texto: 'PRONTO', codigo: 0 });

  escreve(amb, { arquivos_permitidos: ['tools/agents/a1.mjs', 'tools/agents/a2.mjs', 'tools/agents/a3.mjs', 'tools/agents/a4.mjs'] });
  const g06 = rodar(amb);
  const item = g06.find((x) => x.codigo === 'TOOLS_AGENTS_SEM_EXCECAO');
  assert.equal(item.nivel, 'FALTA');
  assert.match(item.texto, /a1\.mjs, tools\/agents\/a2\.mjs, tools\/agents\/a3\.mjs e mais 1$/);
  assert.equal(veredito(g06).codigo, 1);
  limpa(amb);
});

test('LE_O_TEXTO: so o nome do arquivo conta na mesma pasta de topo; caminho completo conta em qualquer pasta', () => {
  const leitor = (alvo) => `import { readFileSync } from 'node:fs';\nreadFileSync('${alvo}');\n`;
  const amb = ambiente({ arquivos: {
    'tools/lib/x.mjs': 'export const x = 1;\n',
    'tools/lib/mesma.test.mjs': leitor('x.mjs'),
    'apps/outra.test.mjs': leitor('x.mjs'),
    'apps/completo.test.mjs': leitor('tools/lib/x.mjs'),
  } });
  escreve(amb, { arquivos_permitidos: ['tools/lib/x.mjs'] });
  const achados = rodar(amb).filter((l) => l.codigo === 'LE_O_TEXTO').map((l) => l.texto.split(' ')[0]).sort();
  assert.deepEqual(achados, ['apps/completo.test.mjs', 'tools/lib/mesma.test.mjs']);
  limpa(amb);
});

test('so le: nada muda na raiz nem no repositorio, mesmo com FALTA', () => {
  const amb = ambiente();
  escreve(amb, { comandos_validacao: ['node --test tools/agents'] });
  adquirir({ raiz: amb.raiz, id: 'a', minutos: 1, max: 2, agora: 0 });
  const antesRaiz = tudo(amb.raiz);
  const antesRepo = git(amb.repo, 'status', '--porcelain');
  const antesRefs = git(amb.repo, 'for-each-ref');
  rodar(amb, { agora: 10 * 60000 });
  assert.deepEqual(tudo(amb.raiz), antesRaiz);
  assert.equal(git(amb.repo, 'status', '--porcelain'), antesRepo);
  assert.equal(git(amb.repo, 'for-each-ref'), antesRefs);
  limpa(amb);
});

// aceite vermelho (ideia 311)
const CMD_ACEITE = 'node --test tools/x.aceite.test.mjs';
const ACEITE = { origem: 'x.aceite.test.mjs', destino: 'tools/x.aceite.test.mjs', comando: CMD_ACEITE };
const corpoAceite = (esperado) => `import { x } from './x.mjs';\nimport { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('a', () => assert.equal(x, ${esperado}));\n`;
const comAceite = (amb, esperado, aceite = ACEITE, mudar = {}) => {
  if (esperado !== null) writeFileSync(path.join(amb.tmp, 'x.aceite.test.mjs'), corpoAceite(esperado));
  escreve(amb, { comandos_validacao: [CMD_ACEITE], aceite: [aceite], ...mudar });
  return rodar(amb);
};
const codigosAceite = (linhas) => linhas.filter((l) => l.codigo.startsWith('ACEITE_')).map((l) => `${l.nivel} ${l.codigo}`);

test('aceite: vermelho na base da OK ACEITE_VERMELHO e PRONTO', () => {
  const amb = ambiente();
  const linhas = comAceite(amb, 2);
  assert.deepEqual(codigosAceite(linhas), ['OK ACEITE_VERMELHO']);
  assert.deepEqual(veredito(linhas), { texto: 'PRONTO', codigo: 0 }, linhas.map(formatar).join('\n'));
  for (const l of linhas) assert.match(formatar(l), /^(OK|FALTA|AVISO) [A-Z_]+ [\x20-\x7E]+$/);
  limpa(amb);
});

test('aceite: que ja passa na base da FALTA ACEITE_JA_PASSA e NAO PRONTO', () => {
  const amb = ambiente();
  const linhas = comAceite(amb, 1);
  assert.deepEqual(codigosAceite(linhas), ['FALTA ACEITE_JA_PASSA']);
  assert.equal(veredito(linhas).texto, 'NAO PRONTO');
  limpa(amb);
});

test('aceite: origem ausente da FALTA ACEITE_ORIGEM', () => {
  const amb = ambiente();
  assert.deepEqual(codigosAceite(comAceite(amb, null)), ['FALTA ACEITE_ORIGEM']);
  limpa(amb);
});

test('aceite: destino ja na base da FALTA ACEITE_NA_BASE', () => {
  const amb = ambiente({ arquivos: { 'tools/x.mjs': 'export const x = 1;\n', 'tools/x.aceite.test.mjs': '//\n' } });
  assert.deepEqual(codigosAceite(comAceite(amb, 2)), ['FALTA ACEITE_NA_BASE']);
  limpa(amb);
});

test('aceite: comando que nao existe da FALTA ACEITE_NAO_RODOU', () => {
  const amb = ambiente();
  const linhas = comAceite(amb, 2, { ...ACEITE, comando: 'naoexiste123' }, { comandos_validacao: ['naoexiste123'] });
  assert.deepEqual(codigosAceite(linhas), ['FALTA ACEITE_NAO_RODOU']);
  limpa(amb);
});

test('aceite: contrato sem aceite nao ganha nenhuma linha ACEITE_*', () => {
  const amb = ambiente();
  escreve(amb);
  assert.deepEqual(codigosAceite(rodar(amb)), []);
  limpa(amb);
});

test('aceite: entrada malformada com base valida nao lanca e nao ganha linha', () => {
  const amb = ambiente();
  assert.deepEqual(codigosAceite(comAceite(amb, null, { origem: 3 })), []);
  limpa(amb);
});

test('EXECUTOR_LOGIN: OK, AVISO e FALTA por injeção e loginPadrao real com PATH controlado', () => {
  const amb = ambiente();
  escreve(amb);
  assert.deepEqual(nivel(rodar(amb, { login: () => ({ nivel: 'AVISO', texto: 'agy sem conferencia' }) }), 'EXECUTOR_LOGIN'), ['AVISO']);
  assert.equal(veredito(rodar(amb, { login: () => ({ nivel: 'AVISO', texto: 'agy sem conferencia' }) })).codigo, 0);
  const f = rodar(amb, { login: () => ({ nivel: 'FALTA', texto: 'sem login' }) });
  assert.deepEqual(nivel(f, 'EXECUTOR_LOGIN'), ['FALTA']);
  assert.equal(veredito(f).texto, 'NAO PRONTO');

  const bin = path.join(amb.tmp, 'bin');
  mkdirSync(bin);
  assert.equal(loginPadrao('claude', AGORA, { env: { PATH: bin }, plataforma: 'win32' }).nivel, 'FALTA');

  if (process.platform === 'win32') {
    writeFileSync(path.join(bin, 'agy.exe'), '');
    writeFileSync(path.join(bin, 'opencode.cmd'), '@echo off\r\n');
    assert.equal(loginPadrao('agy', AGORA, { env: { PATH: bin }, plataforma: 'win32' }).nivel, 'AVISO');
    assert.equal(loginPadrao('opencode', AGORA, { env: { PATH: bin }, plataforma: 'win32' }).nivel, 'AVISO');

    const stub = path.join(bin, 'claude-stub.mjs');
    const fazClaude = (json) => {
      writeFileSync(stub, `process.stdout.write(${JSON.stringify(JSON.stringify(json))});`);
      writeFileSync(path.join(bin, 'claude.cmd'), `@echo off\r\n"${process.execPath}" "${stub}"\r\n`);
    };
    fazClaude({ loggedIn: true, loginExpiresAt: '2099-01-01T00:00:00Z' });
    assert.equal(loginPadrao('claude', Date.parse('2026-12-07T00:00:00Z'), { env: { PATH: bin, ComSpec: process.env.ComSpec }, plataforma: 'win32' }).nivel, 'OK');
    fazClaude({ loggedIn: true, loginExpiresAt: '2026-01-01T00:00:00Z' });
    const vencido = loginPadrao('claude', Date.parse('2026-12-07T00:00:00Z'), { env: { PATH: bin, ComSpec: process.env.ComSpec }, plataforma: 'win32' });
    assert.equal(vencido.nivel, 'FALTA');
    assert.match(vencido.texto, /vencido/);
    fazClaude({ loggedIn: false });
    assert.equal(loginPadrao('claude', AGORA, { env: { PATH: bin, ComSpec: process.env.ComSpec }, plataforma: 'win32' }).nivel, 'FALTA');
  }
  limpa(amb);
});

test('GIT_LOCK: .git/*.lock e .git/refs/**/*.lock dao FALTA e somem ao apagar', () => {
  const amb = ambiente();
  escreve(amb);
  const idxLock = path.join(amb.repo, '.git', 'index.lock');
  const refLock = path.join(amb.repo, '.git', 'refs', 'heads', 'main.lock');
  writeFileSync(idxLock, '');
  writeFileSync(refLock, '');
  const linhas = rodar(amb);
  const item = linhas.find((l) => l.codigo === 'GIT_LOCK');
  assert.equal(item.nivel, 'FALTA');
  assert.match(item.texto, /index\.lock/);
  assert.match(item.texto, /refs\/heads\/main\.lock/);
  assert.equal(veredito(linhas).codigo, 1);
  rmSync(idxLock);
  rmSync(refLock);
  assert.deepEqual(nivel(rodar(amb), 'GIT_LOCK'), ['OK']);
  limpa(amb);
});

test('ARVORE_SUJA: so fim de linha da AVISO com git restore; conteudo ou staged da FALTA', () => {
  const amb = ambiente({ arquivos: { 'tools/x.mjs': 'linha1\nlinha2\n' } });
  escreve(amb);
  assert.deepEqual(nivel(rodar(amb), 'ARVORE_SUJA'), ['OK']);

  writeFileSync(path.join(amb.repo, 'tools', 'x.mjs'), 'linha1\r\nlinha2\r\n');
  const soEol = rodar(amb);
  const itemEol = soEol.find((l) => l.codigo === 'ARVORE_SUJA');
  assert.equal(itemEol.nivel, 'AVISO');
  assert.match(itemEol.texto, /git -C notebus restore \./);
  assert.equal(veredito(soEol).codigo, 0);

  writeFileSync(path.join(amb.repo, 'tools', 'x.mjs'), 'linha1\nmodificado\n');
  const suja = rodar(amb);
  assert.deepEqual(nivel(suja, 'ARVORE_SUJA'), ['FALTA']);
  assert.equal(veredito(suja).codigo, 1);

  git(amb.repo, 'add', 'tools/x.mjs');
  assert.deepEqual(nivel(rodar(amb), 'ARVORE_SUJA'), ['FALTA']);
  limpa(amb);
});

test('ARQUIVO_EM_USO (A8): trava ativa com arquivo em comum ou pasta sobreposta da FALTA; disjunto e proprio id passam', () => {
  const amb = ambiente();
  escreve(amb, { arquivos_permitidos: ['tools/y.mjs', 'apps/tela.tsx'] });
  adquirir({ raiz: amb.raiz, id: 'outra', minutos: 10, max: 4, agora: AGORA });
  mkdirSync(path.join(amb.raiz, '_despacho', 'outra'), { recursive: true });
  writeFileSync(path.join(amb.raiz, '_despacho', 'outra', 'autorizacao.json'), JSON.stringify({ arquivos_permitidos: ['tools/'] }));
  const conflito = rodar(amb);
  const item = conflito.find((l) => l.codigo === 'ARQUIVO_EM_USO');
  assert.equal(item.nivel, 'FALTA');
  assert.match(item.texto, /tools\/y\.mjs \(outra\)/);
  assert.equal(veredito(conflito).codigo, 1);

  writeFileSync(path.join(amb.raiz, '_despacho', 'outra', 'autorizacao.json'), JSON.stringify({ arquivos_permitidos: ['tools/outro.mjs'] }));
  assert.deepEqual(nivel(rodar(amb), 'ARQUIVO_EM_USO'), ['OK']);

  // fallback para contrato irmao quando autorizacao.json ainda nao foi gravado
  rmSync(path.join(amb.raiz, '_despacho', 'outra', 'autorizacao.json'));
  writeFileSync(path.join(amb.tmp, 'outra.md'), '# c\n\n```json contrato\n' + JSON.stringify({ arquivos_permitidos: ['apps/'] }) + '\n```\n');
  assert.deepEqual(nivel(rodar(amb), 'ARQUIVO_EM_USO'), ['FALTA']);

  // trava com o mesmo id da tarefa nao acusa conflito consigo mesma
  adquirir({ raiz: amb.raiz, id: 'tarefa-x', minutos: 10, max: 4, agora: AGORA });
  rmSync(path.join(amb.tmp, 'outra.md'));
  assert.deepEqual(nivel(rodar(amb), 'ARQUIVO_EM_USO'), ['OK']);
  limpa(amb);
});

test('rodarAceite: false pula rodarNaBase mas mantem origem e destino na base', () => {
  const amb = ambiente();
  const linhas = comAceite(amb, 2, ACEITE, {});
  assert.deepEqual(codigosAceite(linhas), ['OK ACEITE_VERMELHO']);
  const semRodar = conferir({ contrato: amb.arquivo, schemaPath: SCHEMA, raiz: amb.raiz, repo: amb.repo, agora: AGORA, processos: () => [], login: () => ({ nivel: 'OK', texto: 'ok' }), rodarAceite: false });
  assert.deepEqual(codigosAceite(semRodar), []);
  const semOrig = conferir({ contrato: amb.arquivo, schemaPath: SCHEMA, raiz: amb.raiz, repo: amb.repo, agora: AGORA, processos: () => [], login: () => ({ nivel: 'OK', texto: 'ok' }), rodarAceite: false });
  assert.deepEqual(codigosAceite(semOrig), []);
  rmSync(path.join(amb.tmp, 'x.aceite.test.mjs'));
  assert.deepEqual(codigosAceite(conferir({ contrato: amb.arquivo, schemaPath: SCHEMA, raiz: amb.raiz, repo: amb.repo, agora: AGORA, processos: () => [], login: () => ({ nivel: 'OK', texto: 'ok' }), rodarAceite: false })), ['FALTA ACEITE_ORIGEM']);
  limpa(amb);
});

test('SUITE_INTEIRA expandida: npm test, npm test -w, npx vitest run e node --test pasta falham; arquivo exato passa', () => {
  const amb = ambiente();
  for (const cmd of [
    'npm test',
    'npm run test',
    'npm test -w packages/domain',
    'npm test --workspace=@notebus/mobile',
    'npm test --workspaces -- src/a.test.ts',
    'npm test -ws -- src/a.test.ts',
    'npx vitest run',
    'vitest',
    'node --test tools/agents/lib',
    'node --test',
  ]) {
    escreve(amb, { comandos_validacao: [cmd] });
    assert.deepEqual(nivel(rodar(amb), 'SUITE_INTEIRA'), ['FALTA'], cmd);
    assert.deepEqual(nivel(rodar(amb, { manual: true }), 'SUITE_INTEIRA'), ['AVISO'], cmd);
  }
  for (const cmd of [
    'npm test --workspace=@notebus/mobile -- src/a.test.ts',
    'npx vitest run -t "caso" src/a.test.ts',
    'node --test tools/agents/lib/a.test.mjs',
  ]) {
    escreve(amb, { comandos_validacao: [cmd] });
    assert.deepEqual(nivel(rodar(amb), 'SUITE_INTEIRA'), ['OK'], cmd);
  }
  limpa(amb);
});

test('COMANDO_CABECALHO_PROIBIDO: git status, git diff e Measure-Command falham; git log passa', () => {
  const amb = ambiente();
  for (const cmd of ['git status --short', 'git diff --name-only main', 'Measure-Command { npm test -- a.test.ts }']) {
    escreve(amb, { comandos_validacao: [cmd] });
    assert.deepEqual(nivel(rodar(amb), 'COMANDO_CABECALHO_PROIBIDO'), ['FALTA'], cmd);
    assert.deepEqual(nivel(rodar(amb, { manual: true }), 'COMANDO_CABECALHO_PROIBIDO'), ['AVISO'], cmd);
  }
  escreve(amb, { comandos_validacao: ['node --test tools/y.test.mjs'] });
  assert.deepEqual(nivel(rodar(amb), 'COMANDO_CABECALHO_PROIBIDO'), ['OK']);
  limpa(amb);
});

test('DADOS_MOBILIS_NO_TESTE (A13): ignora comentario, barra codigo em teste/aceite e libera tools/mobilis-seed', () => {
  const amb = ambiente({
    arquivos: {
      'apps/mobile/src/comentario.test.ts': "// privado: `docs/dados/mobilis/x.ts`\nexport const ok = 1;\n",
      'apps/mobile/src/real.test.ts': "import { readFileSync } from 'node:fs';\nreadFileSync('docs/dados/mobilis/rede.json');\n",
      'tools/mobilis-seed/src/cli.test.ts': "const p = 'docs/dados/mobilis/rede.json';\n",
    },
  });
  escreve(amb, { arquivos_permitidos: ['apps/mobile/src/comentario.test.ts'] });
  assert.deepEqual(nivel(rodar(amb), 'DADOS_MOBILIS_NO_TESTE'), ['OK']);

  escreve(amb, { arquivos_permitidos: ['apps/mobile/src/real.test.ts'] });
  assert.deepEqual(nivel(rodar(amb), 'DADOS_MOBILIS_NO_TESTE'), ['FALTA']);
  assert.deepEqual(nivel(rodar(amb, { manual: true }), 'DADOS_MOBILIS_NO_TESTE'), ['AVISO']);

  escreve(amb, { arquivos_permitidos: ['tools/mobilis-seed/src/cli.test.ts'] });
  assert.deepEqual(nivel(rodar(amb), 'DADOS_MOBILIS_NO_TESTE'), ['OK']);

  writeFileSync(path.join(amb.tmp, 'mob.aceite.test.mjs'), "const x = 'dados/mobilis/a.json';\n");
  escreve(amb, {
    comandos_validacao: ['node --test apps/mobile/src/mob.aceite.test.mjs'],
    aceite: [{ origem: 'mob.aceite.test.mjs', destino: 'apps/mobile/src/mob.aceite.test.mjs', comando: 'node --test apps/mobile/src/mob.aceite.test.mjs' }],
  });
  assert.deepEqual(nivel(rodar(amb, { rodarAceite: false }), 'DADOS_MOBILIS_NO_TESTE'), ['FALTA']);
  limpa(amb);
});

test('NOME_DE_CONTROLE (A29): cita nome de CONTROLE em arquivo de teste ou aceite da AVISO; corpo do contrato e arquivo nao-teste dao OK', () => {
  const amb = ambiente({
    arquivos: {
      'tools/a.test.mjs': "const cfg = 'autorizacao.json';\n",
      'tools/prod.mjs': "const ref = 'tools/agents/hooks/';\n",
    },
  });
  escreve(amb, { arquivos_permitidos: ['tools/a.test.mjs'] });
  const porArquivo = rodar(amb);
  assert.deepEqual(nivel(porArquivo, 'NOME_DE_CONTROLE'), ['AVISO']);
  assert.equal(veredito(porArquivo).codigo, 0);

  writeFileSync(path.join(amb.tmp, 'ctrl.aceite.test.mjs'), "const ref = 'opencode.json';\n");
  escreve(amb, {
    arquivos_permitidos: ['tools/y.mjs'],
    comandos_validacao: ['node --test tools/ctrl.aceite.test.mjs'],
    aceite: [{ origem: 'ctrl.aceite.test.mjs', destino: 'tools/ctrl.aceite.test.mjs', comando: 'node --test tools/ctrl.aceite.test.mjs' }],
  });
  assert.deepEqual(nivel(rodar(amb, { rodarAceite: false }), 'NOME_DE_CONTROLE'), ['AVISO']);

  escreve(amb, { arquivos_permitidos: ['tools/prod.mjs'] }, `${SECAO10}\n## 7. O que fazer\nNao citar opencode.json nem tools/agents/hooks/ no commit.\n`);
  assert.deepEqual(nivel(rodar(amb), 'NOME_DE_CONTROLE'), ['OK']);
  limpa(amb);
});

test('ITENS_DO_CONTRATO: fragmento itens igual passa; divergente ou malformado falha; sem bloco passa', () => {
  const amb = ambiente();
  const comItens = (bloco) => `\n## 10. Formato de entrega\nCopie o criterio palavra por palavra.\n\n\`\`\`json\n${bloco}\n\`\`\`\n\n## 11. Criterios\n`;
  escreve(amb, { criterios: ['C1 alfa', 'C2 beta'] }, comItens('"itens": [\n  { "criterio": "C1 alfa", "status": "nao_feito", "evidencia": "" },\n  { "criterio": "C2 beta", "status": "nao_feito", "evidencia": "" }\n]'));
  const ok = rodar(amb);
  assert.deepEqual(nivel(ok, 'ITENS_DO_CONTRATO'), ['OK']);
  assert.equal(veredito(ok).codigo, 0);

  escreve(amb, { criterios: ['C1 alfa', 'C2 beta'] }, comItens('"itens": [\n  { "criterio": "C1 alfa", "status": "nao_feito", "evidencia": "" },\n  { "criterio": "C2 outro", "status": "nao_feito", "evidencia": "" }\n]'));
  assert.deepEqual(nivel(rodar(amb), 'ITENS_DO_CONTRATO'), ['FALTA']);
  assert.deepEqual(nivel(rodar(amb, { manual: true }), 'ITENS_DO_CONTRATO'), ['AVISO']);

  escreve(amb, { criterios: ['C1 alfa', 'C2 beta'] }, comItens('"itens": [ { "criterio": "C1 alfa"'));
  assert.deepEqual(nivel(rodar(amb), 'ITENS_DO_CONTRATO'), ['FALTA']);

  escreve(amb, { criterios: ['C1 alfa'] });
  assert.deepEqual(nivel(rodar(amb), 'ITENS_DO_CONTRATO'), ['OK']);
  limpa(amb);
});

test('Q5 D-535 ARVORE_SUJA reprova arquivo nao rastreado na main e GIT_LOCK detecta worktrees locked/HEAD.lock', () => {
  const amb = ambiente();
  escreve(amb);
  assert.deepEqual(nivel(rodar(amb), 'ARVORE_SUJA'), ['OK']);
  writeFileSync(path.join(amb.repo, 'solto.txt'), 'untracked\n');
  const comSolto = rodar(amb);
  assert.deepEqual(nivel(comSolto, 'ARVORE_SUJA'), ['FALTA']);
  assert.match(comSolto.find((l) => l.codigo === 'ARVORE_SUJA').texto, /solto\.txt/);
  rmSync(path.join(amb.repo, 'solto.txt'));
  assert.deepEqual(nivel(rodar(amb), 'ARVORE_SUJA'), ['OK']);

  const wt = path.join(amb.repo, '.git', 'worktrees', 'base1');
  mkdirSync(wt, { recursive: true });
  writeFileSync(path.join(wt, 'HEAD.lock'), '');
  writeFileSync(path.join(wt, 'locked'), 'initializing\n');
  const comWt = rodar(amb);
  const item = comWt.find((l) => l.codigo === 'GIT_LOCK');
  assert.equal(item.nivel, 'FALTA');
  assert.match(item.texto, /worktrees\/base1\/HEAD\.lock/);
  assert.match(item.texto, /worktrees\/base1\/locked/);
  rmSync(wt, { recursive: true, force: true });
  assert.deepEqual(nivel(rodar(amb), 'GIT_LOCK'), ['OK']);
  limpa(amb);
});
