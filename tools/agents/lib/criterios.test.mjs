import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarCriterios } from './criterios.mjs';

const item = (criterio) => ({ criterio, status: 'provado_por_teste', evidencia: 'teste' });

test('abreviado que e inicio de dois criterios fica como veio (ambiguo)', () => {
  const criterios = ['C1 alfa um', 'C2 alfa dois'];
  const { itens, alterados } = normalizarCriterios([item('C')], criterios);
  assert.equal(itens[0].criterio, 'C');
  assert.deepEqual(alterados, []);
});

test('rotulo repetido na lista de criterios nao e trocado', () => {
  const criterios = ['C1 primeiro', 'C1 segundo'];
  const { itens, alterados } = normalizarCriterios([item('C1'), item('C1 pri')], criterios);
  assert.deepEqual(itens.map((i) => i.criterio), ['C1', 'C1 pri']);
  assert.deepEqual(alterados, []);
});

test('texto completo sem o prefixo Cn restaura o criterio inteiro', () => {
  const criterios = ['C1 primeiro criterio inteiro', 'C2 segundo criterio inteiro'];
  const { itens, alterados } = normalizarCriterios([item('primeiro criterio inteiro'), item('segundo criterio inteiro')], criterios);
  assert.deepEqual(itens.map((i) => i.criterio), criterios);
  assert.deepEqual(alterados, [
    { indice: 0, original: 'primeiro criterio inteiro' },
    { indice: 1, original: 'segundo criterio inteiro' },
  ]);
});

test('prefixo unico do corpo sem Cn (>= 6 chars) restaura o criterio inteiro', () => {
  const criterios = ['C1 primeiro criterio inteiro', 'C2 segundo criterio inteiro'];
  const { itens, alterados } = normalizarCriterios([item('primeiro crit')], criterios);
  assert.deepEqual(itens.map((i) => i.criterio), ['C1 primeiro criterio inteiro']);
  assert.deepEqual(alterados, [{ indice: 0, original: 'primeiro crit' }]);
});

test('corpo sem Cn ambiguo entre dois criterios nao altera', () => {
  const criterios = ['C1 texto igual a', 'C2 texto igual b'];
  const { itens, alterados } = normalizarCriterios([item('texto igual')], criterios);
  assert.deepEqual(itens.map((i) => i.criterio), ['texto igual']);
  assert.deepEqual(alterados, []);
});

test('C1: com dois-pontos restaura C1 quando C1 e unico', () => {
  const criterios = ['C1 primeiro criterio inteiro', 'C2 segundo criterio inteiro'];
  const { itens, alterados } = normalizarCriterios([item('C1: primeiro')], criterios);
  assert.deepEqual(itens.map((i) => i.criterio), ['C1 primeiro criterio inteiro']);
  assert.deepEqual(alterados, [{ indice: 0, original: 'C1: primeiro' }]);
});
