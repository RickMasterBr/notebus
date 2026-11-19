// Aceite do v1-infra-19 (escrito pela coordenacao; o worker NAO edita este arquivo, D-456).
// Vermelho na base: lib/cor.mjs ainda nao existe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { modo, pintar, semCor, colorirSaida } from './cor.mjs';

const ESC = '\x1b';
const sgr = (codigo, texto) => `${ESC}[${codigo}m${texto}${ESC}[0m`;

// ---------- modo: decide cor e formato humano (linhas em branco) ----------

test('modo: terminal comum liga a cor e o formato humano', () => {
  assert.deepEqual(modo({ isTTY: true, env: {} }), { cor: true, humano: true });
});

test('modo: saida redirecionada (arquivo, pipe, gate) fica como sempre', () => {
  for (const isTTY of [false, undefined]) {
    assert.deepEqual(modo({ isTTY, env: {} }), { cor: false, humano: false });
  }
});

test('modo: NO_COLOR nao vazio desliga so a cor; NO_COLOR vazio nao conta', () => {
  assert.deepEqual(modo({ isTTY: true, env: { NO_COLOR: '1' } }), { cor: false, humano: true });
  assert.deepEqual(modo({ isTTY: true, env: { NO_COLOR: '' } }), { cor: true, humano: true });
});

test('modo: TERM=dumb desliga so a cor', () => {
  assert.deepEqual(modo({ isTTY: true, env: { TERM: 'dumb' } }), { cor: false, humano: true });
});

test('modo: NOTEBUS_COR=0 desliga tudo e NOTEBUS_COR=1 liga tudo, mesmo sem terminal', () => {
  assert.deepEqual(modo({ isTTY: true, env: { NOTEBUS_COR: '0' } }), { cor: false, humano: false });
  assert.deepEqual(modo({ isTTY: false, env: { NOTEBUS_COR: '1' } }), { cor: true, humano: true });
});

test('modo: NO_COLOR continua mandando na cor mesmo com NOTEBUS_COR=1', () => {
  assert.deepEqual(modo({ isTTY: false, env: { NOTEBUS_COR: '1', NO_COLOR: '1' } }), { cor: false, humano: true });
});

test('modo: nao olha FORCE_COLOR (o node --test o define nos filhos e quebraria os testes de saida)', () => {
  assert.deepEqual(modo({ isTTY: false, env: { FORCE_COLOR: '1' } }), { cor: false, humano: false });
});

// ---------- pintar ----------

test('pintar: cada papel tem o seu codigo e fecha com reset', () => {
  assert.equal(pintar('ok', 'x', true), sgr('32', 'x'));
  assert.equal(pintar('erro', 'x', true), sgr('31', 'x'));
  assert.equal(pintar('aviso', 'x', true), sgr('33', 'x'));
  assert.equal(pintar('id', 'x', true), sgr('36', 'x'));
  assert.equal(pintar('suave', 'x', true), sgr('37', 'x'));
  assert.equal(pintar('forte', 'x', true), sgr('1', 'x'));
});

test('pintar: papeis combinam com + num codigo so', () => {
  assert.equal(pintar('erro+forte', 'x', true), sgr('31;1', 'x'));
  assert.equal(pintar('ok+forte', 'x', true), sgr('32;1', 'x'));
});

test('pintar: com a cor desligada devolve o texto exatamente como veio', () => {
  assert.equal(pintar('erro', 'abc', false), 'abc');
  assert.equal(pintar('erro+forte', '', false), '');
});

test('pintar: papel desconhecido e erro de programacao', () => {
  assert.throws(() => pintar('rosa', 'x', true));
  assert.throws(() => pintar('erro+rosa', 'x', false));
});

test('semCor: tira os escapes de cor e so eles', () => {
  assert.equal(semCor(sgr('31;1', 'FALTA') + ' texto'), 'FALTA texto');
  assert.equal(semCor('sem cor'), 'sem cor');
});

// ---------- colorirSaida: decorador por linha ----------

test('colorirSaida: com a cor desligada devolve o texto identico', () => {
  const t = 'FALTA BASE_VELHA x\nPRONTO\nlinha qualquer\n';
  assert.equal(colorirSaida(t, false), t);
});

test('colorirSaida: linhas do pre-despacho (nivel, codigo e veredito)', () => {
  assert.equal(colorirSaida('FALTA BASE_VELHA a main mudou', true), `${sgr('31', 'FALTA')} ${sgr('1', 'BASE_VELHA')} a main mudou`);
  assert.equal(colorirSaida('AVISO JA_DESPACHADO _despacho/x ja existe', true), `${sgr('33', 'AVISO')} ${sgr('1', 'JA_DESPACHADO')} _despacho/x ja existe`);
  assert.equal(colorirSaida('OK PISTA_ANTIGA pista e branch livres', true), `${sgr('32', 'OK')} ${sgr('1', 'PISTA_ANTIGA')} pista e branch livres`);
  assert.equal(colorirSaida('PRONTO', true), sgr('32;1', 'PRONTO'));
  assert.equal(colorirSaida('NAO PRONTO', true), sgr('31;1', 'NAO PRONTO'));
});

test('colorirSaida: veredito do rodar', () => {
  assert.equal(colorirSaida('Veredito: APROVADO', true), `${sgr('1;37', 'Veredito:')} ${sgr('32;1', 'APROVADO')}`);
  assert.equal(colorirSaida('Veredito: REPROVADO', true), `${sgr('1;37', 'Veredito:')} ${sgr('31;1', 'REPROVADO')}`);
  assert.equal(colorirSaida('Veredito: FALHOU', true), `${sgr('1;37', 'Veredito:')} ${sgr('31;1', 'FALHOU')}`);
  assert.equal(colorirSaida('Veredito: INCONCLUSIVO', true), `${sgr('1;37', 'Veredito:')} ${sgr('33;1', 'INCONCLUSIVO')}`);
});

test('colorirSaida: FALHA, AVISO sem codigo e rotulos do resumo', () => {
  assert.equal(colorirSaida('FALHA CONTRATO_AUSENTE contrato nao encontrado: x', true), `${sgr('31;1', 'FALHA')} ${sgr('31', 'CONTRATO_AUSENTE')} contrato nao encontrado: x`);
  assert.equal(colorirSaida('AVISO trace falhou (1)', true), `${sgr('33', 'AVISO')} trace falhou (1)`);
  assert.equal(colorirSaida('Tarefa:       v1-infra-19-cores', true), `${sgr('1;37', 'Tarefa:')}       ${sgr('36', 'v1-infra-19-cores')}`);
  assert.equal(colorirSaida('Gate:         copia confiavel 23a2c34', true), `${sgr('1;37', 'Gate:')}         ${sgr('36', 'copia confiavel 23a2c34')}`);
});

test('colorirSaida: acoes do atualizar-base', () => {
  assert.equal(colorirSaida('atualizada v1-e2-08 ', true), `${sgr('32', 'atualizada')} ${sgr('36', 'v1-e2-08')} `);
  assert.equal(colorirSaida('atualizaria v1-e2-08', true), `${sgr('32', 'atualizaria')} ${sgr('36', 'v1-e2-08')}`);
  assert.equal(colorirSaida('mantida v1-e2-06b apps/a.ts', true), `${sgr('33', 'mantida')} ${sgr('36', 'v1-e2-06b')} apps/a.ts`);
  assert.equal(colorirSaida('em_dia v1-x', true), `${sgr('37', 'em_dia')} ${sgr('36', 'v1-x')}`);
  assert.equal(colorirSaida('ignorada v1-x', true), `${sgr('37', 'ignorada')} ${sgr('36', 'v1-x')}`);
});

test('colorirSaida: linha desconhecida, vazia e a pergunta do ENTER ficam intactas', () => {
  const t = 'ENTER para despachar, Ctrl+C para cancelar\n\numa linha qualquer: com dois pontos\n';
  assert.equal(colorirSaida(t, true), t);
});

test('colorirSaida: so acrescenta escapes (semCor devolve o original), com CRLF e texto sem acento', () => {
  const t = [
    'FALTA BASE_VELHA x', 'AVISO JA_DESPACHADO y', 'OK PISTA_ANTIGA z', 'Tarefa:       t', 'Veredito: REPROVADO',
    'FALHA USO uso: x', 'mantida a b c', 'ENTER para despachar', '', 'NAO PRONTO',
  ].join('\r\n') + '\r\n';
  const c = colorirSaida(t, true);
  assert.notEqual(c, t);
  assert.equal(semCor(c), t);
  const u = t.replaceAll('\r\n', '\n');
  assert.equal(semCor(colorirSaida(u, true)), u);
});
