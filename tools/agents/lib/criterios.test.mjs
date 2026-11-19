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
