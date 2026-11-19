// Aceite do v1-infra-24 (escrito pela coordenacao; o worker NAO edita este arquivo, D-456).
// Vermelho na base: lib/criterios.mjs ainda nao existe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarCriterios } from './criterios.mjs';

const CRITERIOS = ['C1 primeiro criterio inteiro', 'C2 segundo criterio inteiro', 'C3 terceiro criterio inteiro'];
const item = (criterio) => ({ criterio, status: 'provado_por_teste', evidencia: 'teste' });

test('criterio so com o rotulo Cn vira o texto inteiro do contrato; o resto do item fica igual', () => {
  const entrada = [item('C1'), item('c2'), item('C3 ')];
  const { itens, alterados } = normalizarCriterios(entrada, CRITERIOS);
  assert.deepEqual(itens.map((i) => i.criterio), CRITERIOS);
  assert.deepEqual(alterados, [
    { indice: 0, original: 'C1' },
    { indice: 1, original: 'c2' },
    { indice: 2, original: 'C3 ' },
  ]);
  assert.equal(itens[0].status, 'provado_por_teste');
  assert.equal(itens[0].evidencia, 'teste');
});

test('criterio abreviado (comeco do texto do contrato) tambem e restaurado', () => {
  const { itens, alterados } = normalizarCriterios([item('C1 primeiro'), item(CRITERIOS[1]), item('C3 terceiro criterio')], CRITERIOS);
  assert.deepEqual(itens.map((i) => i.criterio), CRITERIOS);
  assert.deepEqual(alterados.map((a) => a.indice), [0, 2]);
});

test('texto exato nao e alterado e nao gera registro', () => {
  const { itens, alterados } = normalizarCriterios(CRITERIOS.map(item), CRITERIOS);
  assert.deepEqual(itens.map((i) => i.criterio), CRITERIOS);
  assert.deepEqual(alterados, []);
});

test('o que nao e rotulo nem comeco do criterio fica como veio (o gate decide)', () => {
  const entrada = [item('fiz a coisa'), item('C9'), item('')];
  const { itens, alterados } = normalizarCriterios(entrada, CRITERIOS);
  assert.deepEqual(itens.map((i) => i.criterio), ['fiz a coisa', 'C9', '']);
  assert.deepEqual(alterados, []);
});

test('a entrada nao e alterada; itens que nao e lista volta igual', () => {
  const entrada = [item('C1')];
  normalizarCriterios(entrada, CRITERIOS);
  assert.equal(entrada[0].criterio, 'C1');
  assert.deepEqual(normalizarCriterios(undefined, CRITERIOS), { itens: undefined, alterados: [] });
});
