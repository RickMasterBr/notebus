// Aceite do v1-infra-21 (escrito pela coordenacao; o worker NAO edita este arquivo, D-456).
// Vermelho na base: o papel `suave` ainda e cinza escuro, nao ha `rotulo` nem `agente`, os valores dos
// rotulos ficam sem cor, a linha `REPROVADO <id> ...` nao e pintada e `filtroLinhas` nao existe.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as COR from './cor.mjs';

const { pintar, semCor, colorirSaida } = COR;
const ESC = '\x1b';
const sgr = (codigo, texto) => `${ESC}[${codigo}m${texto}${ESC}[0m`;
const ROT = '1;37'; // rotulo: branco brilhante em negrito
const VAL = '36'; // valor: ciano (o mesmo do id)
const AGE = '38;5;208'; // agente: laranja

// ---------- papeis ----------

test('papeis: suave deixa de ser cinza escuro; rotulo e agente existem', () => {
  assert.equal(pintar('suave', 'x', true), sgr('37', 'x'));
  assert.equal(pintar('rotulo', 'x', true), sgr(ROT, 'x'));
  assert.equal(pintar('agente', 'x', true), sgr(AGE, 'x'));
});

// ---------- resumo antes de despachar ----------

test('resumo inicial: rotulo em negrito claro e valor colorido (Tarefa, Limites, Arquivos, Gate)', () => {
  assert.equal(colorirSaida('Tarefa:       v1-x', true), `${sgr(ROT, 'Tarefa:')}       ${sgr(VAL, 'v1-x')}`);
  assert.equal(colorirSaida('Limites:      45 turnos, 35 minutos', true), `${sgr(ROT, 'Limites:')}      ${sgr(VAL, '45 turnos, 35 minutos')}`);
  assert.equal(
    colorirSaida('Arquivos:     3 permitidos, 0 areas protegidas autorizadas', true),
    `${sgr(ROT, 'Arquivos:')}     ${sgr(VAL, '3 permitidos, 0 areas protegidas autorizadas')}`,
  );
  assert.equal(colorirSaida('Gate:         copia confiavel 23a2c34', true), `${sgr(ROT, 'Gate:')}         ${sgr(VAL, 'copia confiavel 23a2c34')}`);
});

test('resumo inicial: so o agente e o modelo ficam laranja, o resto da linha fica como veio', () => {
  assert.equal(
    colorirSaida('Agente:       claude (sonnet)  -> gasta o limite de 5 h do Claude', true),
    `${sgr(ROT, 'Agente:')}       ${sgr(AGE, 'claude (sonnet)')}  -> gasta o limite de 5 h do Claude`,
  );
  assert.equal(
    colorirSaida('Agente:       agy (padrao)  -> gasta o limite do Antigravity', true),
    `${sgr(ROT, 'Agente:')}       ${sgr(AGE, 'agy (padrao)')}  -> gasta o limite do Antigravity`,
  );
  assert.equal(colorirSaida('Agente:       outro', true), `${sgr(ROT, 'Agente:')}       ${sgr(AGE, 'outro')}`);
});

// ---------- resumo final ----------

test('resumo final: numeros em ciano; caminhos e proximo passo sem cor no valor', () => {
  assert.equal(colorirSaida('Duracao: 64.251 s', true), `${sgr(ROT, 'Duracao:')} ${sgr(VAL, '64.251 s')}`);
  assert.equal(colorirSaida('Turnos: 13', true), `${sgr(ROT, 'Turnos:')} ${sgr(VAL, '13')}`);
  assert.equal(colorirSaida('Custo (USD): 0.38', true), `${sgr(ROT, 'Custo (USD):')} ${sgr(VAL, '0.38')}`);
  assert.equal(colorirSaida('Tokens: 437999 (claude usage)', true), `${sgr(ROT, 'Tokens:')} ${sgr(VAL, '437999 (claude usage)')}`);
  assert.equal(colorirSaida('Relatorio: C:\\x\\y.md', true), `${sgr(ROT, 'Relatorio:')} C:\\x\\y.md`);
  assert.equal(colorirSaida('Meta: C:\\x\\meta.json', true), `${sgr(ROT, 'Meta:')} C:\\x\\meta.json`);
  assert.equal(colorirSaida('Proximo passo: avise a coordenacao que terminou', true), `${sgr(ROT, 'Proximo passo:')} avise a coordenacao que terminou`);
});

test('veredito do rodar: o rotulo usa o mesmo papel dos outros', () => {
  assert.equal(colorirSaida('Veredito: APROVADO', true), `${sgr(ROT, 'Veredito:')} ${sgr('32;1', 'APROVADO')}`);
  assert.equal(colorirSaida('Veredito: REPROVADO', true), `${sgr(ROT, 'Veredito:')} ${sgr('31;1', 'REPROVADO')}`);
});

// ---------- linhas que o rodar repassa do dispatch e do gate ----------

test('linha do gate: veredito em negrito, id em ciano, codigos como vieram', () => {
  assert.equal(colorirSaida('REPROVADO v1-x NAO_COMMITADO,SEM_COMMIT', true), `${sgr('31;1', 'REPROVADO')} ${sgr(VAL, 'v1-x')} NAO_COMMITADO,SEM_COMMIT`);
  assert.equal(colorirSaida('APROVADO v1-x bd2e381', true), `${sgr('32;1', 'APROVADO')} ${sgr(VAL, 'v1-x')} bd2e381`);
  assert.equal(colorirSaida('INCONCLUSIVO v1-x G09', true), `${sgr('33;1', 'INCONCLUSIVO')} ${sgr(VAL, 'v1-x')} G09`);
});

test('linha do gate: a palavra sozinha ou dentro de outra frase fica como veio', () => {
  for (const t of ['REPROVADO', 'APROVADOS v1-x', 'o gate APROVADO v1-x']) assert.equal(colorirSaida(t, true), t);
});

test('linha FALHA do dispatch continua vermelha', () => {
  assert.equal(
    colorirSaida('FALHA GATE_REPROVADO v1-x {"a":1}', true),
    `${sgr('31;1', 'FALHA')} ${sgr('31', 'GATE_REPROVADO')} v1-x {"a":1}`,
  );
});

// ---------- acoes do atualizar-base ----------

test('acoes em_dia e ignorada usam o cinza claro', () => {
  assert.equal(colorirSaida('em_dia v1-x', true), `${sgr('37', 'em_dia')} ${sgr(VAL, 'v1-x')}`);
  assert.equal(colorirSaida('ignorada v1-x', true), `${sgr('37', 'ignorada')} ${sgr(VAL, 'v1-x')}`);
});

// ---------- nada de cinza escuro ----------

test('nenhuma linha conhecida sai com cinza escuro (codigo 90)', () => {
  const linhas = [
    'Tarefa:       v1-x', 'Agente:       claude (sonnet)  -> x', 'Limites:      1 turnos, 2 minutos', 'Arquivos:     1 permitidos, 0 areas',
    'Gate:         copia confiavel a', 'Veredito: REPROVADO', 'Duracao: 1 s', 'Relatorio: r', 'Proximo passo: p',
    'em_dia v1-x', 'ignorada v1-x', 'mantida v1-x a', 'atualizada v1-x', 'REPROVADO v1-x A', 'FALHA X y', 'OK X y', 'PRONTO',
  ];
  for (const l of linhas) assert.ok(!colorirSaida(l, true).includes(`${ESC}[90m`), l);
});

test('cor desligada: as linhas novas saem identicas e semCor devolve o original, com CRLF', () => {
  const t = ['Agente:       claude (sonnet)  -> x', 'Gate:         copia confiavel a', 'REPROVADO v1-x A,B', 'Turnos: 3', ''].join('\r\n');
  assert.equal(colorirSaida(t, false), t);
  assert.equal(semCor(colorirSaida(t, true)), t);
});

// ---------- filtroLinhas: o repasse do stderr/stdout do filho, pedaco a pedaco ----------

test('filtroLinhas: junta pedacos, so devolve linha completa e terminar entrega o resto', () => {
  assert.equal(typeof COR.filtroLinhas, 'function');
  const f = COR.filtroLinhas(true);
  assert.equal(f.empurrar('FALHA GATE_REPR'), '');
  assert.equal(f.empurrar('OVADO v1-x\nPRONTO'), `${sgr('31;1', 'FALHA')} ${sgr('31', 'GATE_REPROVADO')} v1-x\n`);
  assert.equal(f.terminar(), sgr('32;1', 'PRONTO'));
  assert.equal(f.terminar(), '');
});

test('filtroLinhas: varias linhas num pedaco e CRLF dao o mesmo que colorirSaida', () => {
  const t = 'Veredito: REPROVADO\r\nREPROVADO v1-x A\r\nlinha qualquer\r\n';
  const f = COR.filtroLinhas(true);
  assert.equal(f.empurrar(t) + f.terminar(), colorirSaida(t, true));
});

test('filtroLinhas: com a cor desligada devolve cada pedaco exatamente como veio, sem guardar nada', () => {
  const f = COR.filtroLinhas(false);
  assert.equal(f.empurrar('FALHA GATE_REPR'), 'FALHA GATE_REPR');
  assert.equal(f.empurrar('OVADO\n'), 'OVADO\n');
  assert.equal(f.terminar(), '');
});
