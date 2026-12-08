import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RodarErro, parseId, caminhosPadrao, lerCommitVigente, caminhoGate, resumoAntes, veredito, resumoFinal, motivoDe, lerPct, pastaLivre } from './rodar.mjs';
import path from 'node:path';

const cab = (harness = 'claude') => ({
  id: 'tarefa-x', executor: { harness, modelo: 'sonnet' }, limites: { turnos: 20, minutos: 30 },
  arquivos_permitidos: ['a', 'b'], areas_autorizadas: [],
});
const codigoDe = (f) => { try { f(); } catch (e) { return e instanceof RodarErro ? e.codigo : 'outro'; } return null; };

test('L2 parseId aceita o padrao do schema e recusa o resto', () => {
  assert.equal(parseId('m2-l1-rodar'), 'm2-l1-rodar');
  for (const ruim of ['Maiuscula', '../x', '-x', '', 'a b', undefined]) assert.equal(codigoDe(() => parseId(ruim)), 'ID_INVALIDO', String(ruim));
});

test('L1 caminhosPadrao deriva tudo da raiz', () => {
  const c = caminhosPadrao({ raiz: '/r' });
  assert.match(c.contrato('x').replace(/\\/g, '/'), /^\/r\/notebus-docs\/docs\/v1\/contratos\/x\.md$/);
  assert.match(c.schemas.replace(/\\/g, '/'), /^\/r\/notebus-docs\/docs\/v1\/infra\/modelos$/);
  assert.match(c.gateVigente.replace(/\\/g, '/'), /^\/r\/_gate-bin\/VIGENTE\.txt$/);
});

test('L3 lerCommitVigente tira espacos e quebra de linha e recusa lixo', () => {
  assert.equal(lerCommitVigente('  796e0fc \r\n'), '796e0fc');
  for (const ruim of ['xyz', '', '123456', 'g'.repeat(8), 'a'.repeat(41)]) assert.equal(codigoDe(() => lerCommitVigente(ruim)), 'GATE_VIGENTE_INVALIDO', ruim);
  assert.match(caminhoGate('/r', 'abc1234').replace(/\\/g, '/'), /_gate-bin\/abc1234\/tools\/agents\/gate\.mjs$/);
});

test('L4 resumoAntes tem as 5 linhas e a frase de gasto por harness', () => {
  const r = resumoAntes(cab(), { gateCommit: '796e0fc' }).split('\n');
  assert.equal(r.length, 6);
  assert.match(r[0], /^Tarefa:\s+tarefa-x$/);
  assert.match(r[1], /^Agente:\s+claude \(sonnet\)\s+-> gasta o limite de 5 h do Claude$/);
  assert.match(r[2], /^Limites:\s+20 turnos, 30 minutos$/);
  assert.match(r[3], /^Arquivos:\s+2 permitidos, 0 areas protegidas autorizadas$/);
  assert.match(r[4], /^Gate:\s+copia confiavel 796e0fc$/);
  assert.match(resumoAntes(cab('agy'), { gateCommit: 'x' }), /gasta o limite do Antigravity/);
  assert.match(resumoAntes(cab('opencode'), { gateCommit: 'x' }), /gratis \(limite invisivel do provedor\)/);
});

test('L8 veredito pelos codigos', () => {
  assert.equal(veredito(0, true), 'APROVADO');
  assert.equal(veredito(1, true), 'REPROVADO');
  assert.equal(veredito(1, false), 'FALHOU');
  assert.equal(veredito(3, true), 'INCONCLUSIVO');
  assert.equal(veredito(2, false), 'USO ERRADO');
});

test('D9 resumoFinal mostra tokens como total e fonte, omite sem total e nunca imprime [object Object]', () => {
  const com = resumoFinal({ meta: { tokens: { total: 1501397, fonte: 'claude usage' } } }, {}, 0, {});
  assert.ok(com.includes('Tokens: 1501397 (claude usage)'));
  for (const tokens of [{ total: null, fonte: 'x' }, undefined, {}]) {
    const sem = resumoFinal({ meta: { turnos: 1, tokens } }, {}, 0, {});
    assert.ok(!sem.includes('Tokens'));
  }
  assert.doesNotMatch(com, /\[object Object\]/);
});

test('L8 resumoFinal so mostra o que existe e nunca undefined, null ou NaN', () => {
  const meta = { duracao_s: 416.6, meta: { turnos: 27, custo_usd: 0.4, tokens: 1000 } };
  const cheio = resumoFinal(meta, {}, 0, { relatorio: '/d/relatorio.json', meta: '/d/meta.json' });
  for (const t of ['Veredito: APROVADO', 'Duracao: 416.6 s', 'Turnos: 27', 'Custo (USD): 0.4', 'Tokens: 1000', 'Relatorio: /d/relatorio.json', 'Meta: /d/meta.json', 'Proximo passo: avise a coordenacao que terminou']) assert.ok(cheio.includes(t), t);
  const sem = resumoFinal({ duracao_s: NaN, meta: { turnos: 3, custo_usd: null } }, null, 1, {});
  assert.ok(!sem.includes('Custo') && !sem.includes('Tokens') && !sem.includes('Duracao') && !sem.includes('Relatorio'));
  assert.ok(sem.includes('Veredito: FALHOU') && sem.includes('Turnos: 3'));
  assert.ok(resumoFinal(null, null, 2, {}).includes('Sem meta.json'));
  for (const t of [cheio, sem, resumoFinal(null, null, 2, {}), resumoFinal({}, null, 1, {})]) assert.doesNotMatch(t, /undefined|null|NaN/);
});

test('R5 lerPct: vazio pula, virgula e ponto valem, fora de 0 a 100 e lixo sao invalidos', () => {
  assert.equal(lerPct(''), null);
  assert.equal(lerPct('  '), null);
  assert.equal(lerPct('0'), 0);
  assert.equal(lerPct('100'), 100);
  assert.equal(lerPct('12,5'), 13);
  assert.equal(lerPct('7.2'), 7);
  for (const ruim of ['abc', '150', '100.5', '-1', '1,2,3', '1e2']) assert.equal(lerPct(ruim), undefined, ruim);
});

test('R3 pastaLivre pula as pastas que existem', () => {
  const tem = new Set([path.join('a', 'x'), path.join('a', 'x--2')]);
  assert.equal(pastaLivre('a', 'x', (p) => tem.has(p)), path.join('a', 'x--3'));
  assert.equal(pastaLivre('a', 'y', (p) => tem.has(p)), path.join('a', 'y'));
});

// ---- v1-infra-07: limites de concorrencia deixam de parecer uso errado ----

test('L10 veredito so muda no codigo 2 e com um dos dois motivos', () => {
  assert.equal(veredito(2, false, 'GATE_OCUPADO'), 'GATE OCUPADO');
  assert.equal(veredito(2, true, 'GATE_OCUPADO'), 'GATE OCUPADO');
  assert.equal(veredito(2, false, 'TRAVA_CHEIA'), 'DESPACHOS EM ANDAMENTO');
  assert.equal(veredito(2, true, 'TRAVA_CHEIA'), 'DESPACHOS EM ANDAMENTO');
  for (const motivo of [undefined, null, '', 'OUTRO', 'gate_ocupado']) assert.equal(veredito(2, false, motivo), 'USO ERRADO', String(motivo));
  // o motivo nunca contamina os outros codigos
  for (const motivo of ['GATE_OCUPADO', 'TRAVA_CHEIA']) {
    assert.equal(veredito(0, true, motivo), 'APROVADO');
    assert.equal(veredito(3, true, motivo), 'INCONCLUSIVO');
    assert.equal(veredito(1, true, motivo), 'REPROVADO');
    assert.equal(veredito(1, false, motivo), 'FALHOU');
  }
});

test('L11 resumoFinal com motivo traz o proximo passo certo e o id da tarefa', () => {
  const gate = resumoFinal(null, null, 2, { motivo: 'GATE_OCUPADO', id: 'tarefa-x' });
  assert.ok(gate.includes('Veredito: GATE OCUPADO'), gate);
  assert.match(gate, /Proximo passo: espere o outro gate terminar e rode \.\\_gate-bin\\regate\.ps1 tarefa-x/);
  assert.ok(!gate.includes('avise a coordenacao'), gate);

  const trava = resumoFinal(null, null, 2, { motivo: 'TRAVA_CHEIA', id: 'tarefa-x' });
  assert.ok(trava.includes('Veredito: DESPACHOS EM ANDAMENTO'), trava);
  assert.match(trava, /Proximo passo: ha 4 despachos em andamento; espere um terminar e rode de novo \.\\notebus\\tools\\agents\\rodar\.ps1 tarefa-x/);
  assert.ok(!trava.includes('avise a coordenacao'), trava);

  const sem = resumoFinal(null, null, 2, { id: 'tarefa-x' });
  assert.ok(sem.includes('Veredito: USO ERRADO'), sem);
  assert.ok(sem.includes('Proximo passo: avise a coordenacao que terminou'), sem);
  for (const t of [gate, trava, sem]) assert.doesNotMatch(t, /undefined|null|NaN/);
});

test('L12 motivoDe so aceita a linha FALHA no inicio e o gate so explica GATE_OCUPADO', () => {
  assert.equal(motivoDe('FALHA TRAVA_CHEIA ativos: a, b\n', null), 'TRAVA_CHEIA');
  assert.equal(motivoDe('FALHA GATE_OCUPADO outro gate em andamento (tarefa-y)\n', null), 'GATE_OCUPADO');
  assert.equal(motivoDe('linha antes\nFALHA TRAVA_CHEIA ativos: a\nlinha depois\n', null), 'TRAVA_CHEIA');
  assert.equal(motivoDe(null, 'FALHA GATE_OCUPADO outro gate em andamento (tarefa-y)\n'), 'GATE_OCUPADO');
  // o gate-stderr.txt nao explica TRAVA_CHEIA
  assert.equal(motivoDe(null, 'FALHA TRAVA_CHEIA ativos: a\n'), null);
  for (const [err, gate] of [['', ''], [undefined, undefined], ['texto FALHA GATE_OCUPADO no meio', null], ['FALHA OUTRA coisa', null]]) {
    assert.equal(motivoDe(err, gate), null, String(err));
  }
});

test('D-535 ARQUIVO_EM_USO e reconhecido em motivoDe e resumoFinal', () => {
  assert.equal(motivoDe('FALHA ARQUIVO_EM_USO arquivo em uso: src/a.ts (t1)\n', null), 'ARQUIVO_EM_USO');
  const res = resumoFinal(null, null, 2, { motivo: 'ARQUIVO_EM_USO', id: 'tarefa-x' });
  assert.ok(res.includes('Veredito: ARQUIVO EM USO'), res);
  assert.ok(res.includes('outro despacho ativo usa o mesmo arquivo'), res);
  assert.ok(res.includes('rodar.ps1 tarefa-x'), res);
});
