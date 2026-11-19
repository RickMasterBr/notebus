import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { candidatosRepeticao, repetirSeInstavel } from './repeticao.mjs';

const PAC = 'packages/domain';
const falho = (nome, msg = 'AssertionError: expected 62 to be less than 50\n  at x') => ({ status: 'failed', fullName: nome, failureMessages: [msg] });
const arq = (name, ...assertionResults) => ({ name, assertionResults });
const abs = (rel) => `C:\\Users\\x\\pistas\\x\\packages\\domain\\${rel.replaceAll('/', '\\')}`;
const json = (...testResults) => ({ testResults });

test('teste de tempo fora do diff repete', () => {
  const r = candidatosRepeticao(json(arq(abs('src/a.test.ts'), falho('tempo'))), { pacote: PAC, mudados: ['packages/domain/src/b.ts'] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.arquivos, ['src/a.test.ts']);
  assert.equal(r.falhos[0].primeira, 'AssertionError: expected 62 to be less than 50');
});

test('caminho de Windows com barra invertida vira relativo ao pacote', () => {
  const r = candidatosRepeticao(json(arq(abs('src/a.test.ts'), falho('t'))), { pacote: PAC, mudados: [] });
  assert.deepEqual(r.arquivos, ['src/a.test.ts']);
});

test('arquivo no diff nao repete', () => {
  const r = candidatosRepeticao(json(arq(abs('src/a.test.ts'), falho('t'))), { pacote: PAC, mudados: ['packages/domain/src/a.test.ts'] });
  assert.deepEqual(r, { ok: false, motivo: 'ARQUIVO_NO_DIFF' });
});

test('propriedade com contraexemplo nao repete', () => {
  const r = candidatosRepeticao(json(arq(abs('src/a.test.ts'), falho('p', 'Error: Property failed after 1491 tests'))), { pacote: PAC, mudados: [] });
  assert.deepEqual(r, { ok: false, motivo: 'PROPRIEDADE_COM_CONTRAEXEMPLO' });
});

test('mais de 3 arquivos nao repete', () => {
  const r = candidatosRepeticao(json(...[1, 2, 3, 4].map((i) => arq(abs(`src/f${i}.test.ts`), falho('t')))), { pacote: PAC, mudados: [] });
  assert.deepEqual(r, { ok: false, motivo: 'FALHAS_DEMAIS' });
});

test('sem teste falho e fora do pacote', () => {
  assert.equal(candidatosRepeticao(json(arq(abs('src/a.test.ts'), { status: 'passed' })), { pacote: PAC }).motivo, 'SEM_TESTE_FALHO');
  assert.equal(candidatosRepeticao(json(arq('C:\\outro\\a.test.ts', falho('t'))), { pacote: PAC }).motivo, 'CAMINHO_FORA_DO_PACOTE');
});

const entrada = (codigo) => {
  const chamadas = [];
  const executar = async (a) => (chamadas.push(a), { codigo_saida: codigo, duracao_s: 1, resumo: 'x' });
  return { chamadas, executar };
};
const args = (executar) => ({
  comandoExecutado: 'npm test -w packages/domain -- --reporter=json --outputFile=S/gate/vitest-2.json',
  pacote: PAC, json: json(arq(abs('src/a.test.ts'), falho('t'))), mudados: [], pista: 'p', saida: 'S', n: 2, tempoLimiteS: 9, executar,
});

test('repeticao com codigo 0 vira repetiu true, codigo 0, e o comando traz arquivo e json de repeticao', async () => {
  const { chamadas, executar } = entrada(0);
  const r = await repetirSeInstavel(args(executar));
  assert.equal(r.repetiu, true);
  assert.equal(r.codigo_saida, 0);
  assert.equal(chamadas.length, 1);
  assert.match(chamadas[0].comando, /--outputFile=S\/gate\/vitest-2-repeticao\.json/);
  assert.match(chamadas[0].comando, /src\/a\.test\.ts$/);
});

test('repeticao com codigo 1 mantem codigo 1', async () => {
  const r = await repetirSeInstavel(args(entrada(1).executar));
  assert.equal(r.codigo_saida, 1);
});

test('sem candidatos nao executa', async () => {
  const { chamadas, executar } = entrada(0);
  const r = await repetirSeInstavel({ ...args(executar), mudados: ['packages/domain/src/a.test.ts'] });
  assert.deepEqual(r, { repetiu: false, motivo: 'ARQUIVO_NO_DIFF' });
  assert.equal(chamadas.length, 0);
});

test('ligacao: gate.mjs importa e chama repetirSeInstavel e emite TESTE_INSTAVEL', () => {
  const src = readFileSync(fileURLToPath(new URL('../../gate.mjs', import.meta.url)), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.match(src, /import \{[^}]*repetirSeInstavel[^}]*\} from '\.\/lib\/gate\/repeticao\.mjs'/);
  assert.match(src, /repetirSeInstavel\(/);
  assert.match(src, /TESTE_INSTAVEL/);
});
