// Cor e linhas em branco so para gente no terminal; saida redirecionada fica como sempre.
// Nao le FORCE_COLOR (o node --test o define nos filhos).
const ESC = '\x1b';
const CODIGOS = { ok: '32', erro: '31', aviso: '33', id: '36', suave: '37', forte: '1', rotulo: '1;37', agente: '38;5;208' };

export const modo = ({ isTTY, env }) => {
  if (env.NOTEBUS_COR === '0') return { cor: false, humano: false };
  const humano = env.NOTEBUS_COR === '1' || !!isTTY;
  return { humano, cor: humano && !env.NO_COLOR && env.TERM !== 'dumb' };
};

export const pintar = (papel, texto, ligada) => {
  const cods = papel.split('+').map((p) => {
    if (!CODIGOS[p]) throw new Error(`papel de cor desconhecido: ${p}`);
    return CODIGOS[p];
  });
  return ligada ? `${ESC}[${cods.join(';')}m${texto}${ESC}[0m` : texto;
};

export const semCor = (texto) => texto.replace(/\x1b\[[0-9;]*m/g, '');

const NIVEL = { FALTA: 'erro', AVISO: 'aviso', OK: 'ok' };
const VEREDITO = { APROVADO: 'ok+forte', REPROVADO: 'erro+forte', FALHOU: 'erro+forte', INCONCLUSIVO: 'aviso+forte' };
const ACAO = { atualizada: 'ok', atualizaria: 'ok', mantida: 'aviso', em_dia: 'suave', ignorada: 'suave' };
const ROTULOS = 'Tarefa|Agente|Limites|Arquivos|Gate|Duracao|Turnos|Custo \\(USD\\)|Tokens|Relatorio|Meta|Proximo passo';

const SEM_COR = new Set(['Relatorio:', 'Meta:', 'Proximo passo:']);

const valor = (rotulo, v, p) => {
  if (!v || SEM_COR.has(rotulo)) return v;
  if (rotulo !== 'Agente:') return p('id', v);
  const m = /^(\S+ \([^)]*\))(.*)$/s.exec(v);
  return m ? `${p('agente', m[1])}${m[2]}` : p('agente', v);
};

const linha = (l, c) => {
  const p = (papel, t) => pintar(papel, t, c);
  let m;
  if ((m = /^(FALTA|AVISO|OK) ([A-Z][A-Z0-9_]*)(.*)$/s.exec(l))) return `${p(NIVEL[m[1]], m[1])} ${p('forte', m[2])}${m[3]}`;
  if ((m = /^AVISO(.*)$/s.exec(l))) return `${p('aviso', 'AVISO')}${m[1]}`;
  if (l === 'PRONTO') return p('ok+forte', l);
  if (l === 'NAO PRONTO') return p('erro+forte', l);
  if ((m = /^Veredito: (\S+)$/.exec(l)) && VEREDITO[m[1]]) return `${p('rotulo', 'Veredito:')} ${p(VEREDITO[m[1]], m[1])}`;
  if ((m = /^FALHA ([A-Z][A-Z0-9_]*)(.*)$/s.exec(l))) return `${p('erro+forte', 'FALHA')} ${p('erro', m[1])}${m[2]}`;
  if ((m = /^(APROVADO|REPROVADO|INCONCLUSIVO) (\S+)(.*)$/s.exec(l))) return `${p(VEREDITO[m[1]], m[1])} ${p('id', m[2])}${m[3]}`;
  if ((m = new RegExp(`^((?:${ROTULOS}):)(\\s+)(.*)$`, 's').exec(l))) return `${p('rotulo', m[1])}${m[2]}${valor(m[1], m[3], p)}`;
  if ((m = /^(atualizada|atualizaria|mantida|em_dia|ignorada) (\S+)(.*)$/s.exec(l))) return `${p(ACAO[m[1]], m[1])} ${p('id', m[2])}${m[3]}`;
  return l;
};

export const colorirSaida = (texto, cor) => {
  if (!cor) return texto;
  return texto
    .split('\n')
    .map((l) => (l.endsWith('\r') ? `${linha(l.slice(0, -1), cor)}\r` : linha(l, cor)))
    .join('\n');
};

// Entrega so linhas completas coloridas; com cor desligada devolve o pedaco como veio.
export const filtroLinhas = (cor) => {
  let resto = '';
  return {
    empurrar(texto) {
      if (!cor) return texto;
      const tudo = resto + texto;
      const i = tudo.lastIndexOf('\n');
      if (i < 0) { resto = tudo; return ''; }
      resto = tudo.slice(i + 1);
      return colorirSaida(tudo.slice(0, i + 1), true);
    },
    terminar() {
      if (!cor) return '';
      const r = resto;
      resto = '';
      return colorirSaida(r, true);
    },
  };
};
