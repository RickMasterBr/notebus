import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { extrairCabecalho, lerContrato, ContratoErro } from './contrato.mjs';
import { lerAceites, rodarNaBase } from './aceite.mjs';
import { lerCommitVigente, caminhoGate } from './rodar.mjs';
import { lerAtivasSemApagar, MAX_DESPACHOS } from './trava.mjs';
import { lerJson } from './json.mjs';
import { resolverExecutavel, comandoParaSpawn } from './executavel.mjs';

const HEX = /^[0-9a-f]{7,40}$/i;
const barra = (p) => p.replace(/\\/g, '/');

// lista fechada do agy (A48); npm run test e negado
// node --test (D-517): um so arquivo; pasta sem ponto, entao .. nao casa
const PERMISSAO_AGY = [/^git (status|diff|log|show|add|commit)( |$)/, /^npm test( |$)/, /^npm run typecheck( |$)/, /^npx vitest( |$)/, /^node --test tools\/agents\/([\w-]+\/)*[\w.-]+\.test\.mjs$/];
const ENCADEIA = /;|&&|\|/; // cobre | e ||
const comandoLiberado = (harness, cmd) => {
  if (harness !== 'agy' && harness !== 'opencode') return true;
  const c = cmd.trim();
  if (ENCADEIA.test(c)) return false;
  return harness === 'opencode' || PERMISSAO_AGY.some((re) => re.test(c));
};
const topo = (p) => (p.includes('/') ? p.split('/')[0] : '');

// so leitura com --no-optional-locks (nunca cria .git/index.lock, E-151)
const SO_LEITURA = new Set(['rev-parse', 'show', 'grep', 'branch', 'status', 'diff']);
const gitLer = (repo, args) => {
  if (!SO_LEITURA.has(args[0])) throw new Error(`GIT_COMANDO_PROIBIDO: ${args[0]}`);
  try {
    return execFileSync('git', ['--no-optional-locks', '-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
  } catch (e) {
    if (args[0] === 'grep' && e.status === 1) return '';
    throw e;
  }
};

const SUITE_PASTA = /(^|\s)["']?(\.\/)?tools\/agents\/?["']?(\s|$)/;
const ehSuiteInteira = (cmd) => cmd.includes('**') || SUITE_PASTA.test(barra(cmd));

const leOTexto = (repo, c) => {
  const permitidos = new Set(c.arquivos_permitidos.filter((x) => typeof x === 'string').map(barra));
  const achados = [];
  for (const arq of permitidos) {
    if (/\.test\.[^/]*$/.test(arq)) continue;
    let testes = '';
    try {
      testes = gitLer(repo, ['grep', '-l', '-F', '-e', arq, '-e', path.posix.basename(arq), c.base.commit, '--', '*.test.*']);
    } catch {
      continue; // base inexistente: BASE_VELHA ja avisa
    }
    for (const l of testes.split('\n').filter(Boolean)) {
      const teste = l.slice(c.base.commit.length + 1);
      if (permitidos.has(teste)) continue;
      try {
        const corpo = gitLer(repo, ['show', `${c.base.commit}:${teste}`]);
        // so o nome do arquivo no texto: conta apenas na mesma pasta de topo (A48/E-33)
        if (corpo.includes('readFileSync') && (corpo.includes(arq) || topo(teste) === topo(arq))) achados.push({ teste, arq });
      } catch {
        // some entre os dois comandos: ignora
      }
    }
  }
  return achados;
};

// Devolve [{ nivel: 'OK'|'FALTA'|'AVISO', codigo, texto }]; nao escreve em lugar nenhum.
// nomes de imagem dos processos; fora do Windows ou em qualquer falha, lista vazia
export const processosPadrao = () => {
  if (process.platform !== 'win32') return [];
  try {
    const saida = execFileSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 });
    return saida.split('\n').map((l) => /^"([^"]*)"/.exec(l.trim())?.[1]).filter(Boolean);
  } catch {
    return [];
  }
};

// claude auth status responde JSON em < 1s; agy e opencode travam sem TTY no Windows (medido na S-336)
// Nunca le nem imprime email/orgId/orgName (D-091).
export const loginPadrao = (harness, agora = Date.now(), { env = process.env, plataforma = process.platform } = {}) => {
  if (typeof harness !== 'string' || !harness) return { nivel: 'AVISO', texto: 'executor indefinido; login nao conferido' };
  const resolvido = resolverExecutavel(harness, { plataforma, env });
  if (!resolvido) return { nivel: 'FALTA', texto: `executavel ${harness} nao encontrado no PATH` };
  if (harness !== 'claude') return { nivel: 'AVISO', texto: `login e cota do ${harness} nao conferidos (sem comando rapido confiavel)` };
  try {
    const cmd = comandoParaSpawn({ exe: 'claude', args: ['auth', 'status'] }, { resolvido, env });
    const r = spawnSync(cmd.exe, cmd.args, { encoding: 'utf8', timeout: 5000, windowsHide: true, env, ...cmd.opcoes });
    if (r.error?.code === 'ETIMEDOUT' || r.status === null) return { nivel: 'AVISO', texto: 'login do claude nao conferido (tempo esgotado)' };
    let st = null;
    try {
      st = JSON.parse(String(r.stdout ?? '').replace(/^\uFEFF/, ''));
    } catch {
      st = null;
    }
    if (st && typeof st === 'object') {
      if (st.loggedIn === false) return { nivel: 'FALTA', texto: 'claude sem login (rode claude auth login)' };
      if (typeof st.loginExpiresAt === 'string') {
        const exp = Date.parse(st.loginExpiresAt);
        if (Number.isFinite(exp) && exp <= agora) return { nivel: 'FALTA', texto: 'login do claude vencido (rode claude auth login)' };
      }
      if (r.status === 0 && st.loggedIn === true) return { nivel: 'OK', texto: 'claude com login valido' };
    }
    if (r.status !== 0) return { nivel: 'FALTA', texto: `claude auth status falhou (saida ${r.status}; rode claude auth login)` };
    return { nivel: 'AVISO', texto: 'login do claude nao conferido (saida inesperada)' };
  } catch {
    return { nivel: 'AVISO', texto: 'login do claude nao conferido (erro ao consultar)' };
  }
};

const acharGitLocks = (repo) => {
  const gitDir = path.join(repo, '.git');
  try {
    if (!statSync(gitDir).isDirectory()) return [];
  } catch {
    return [];
  }
  const locks = [];
  for (const n of readdirSync(gitDir)) if (n.endsWith('.lock')) locks.push(n);
  const refsDir = path.join(gitDir, 'refs');
  if (existsSync(refsDir)) {
    for (const r of readdirSync(refsDir, { recursive: true })) {
      const s = barra(String(r));
      if (s.endsWith('.lock')) locks.push(`refs/${s}`);
    }
  }
  return locks.sort();
};

const estadoArvore = (repo) => {
  let raw = '';
  try {
    raw = gitLer(repo, ['status', '--porcelain', '-uno']);
  } catch {
    return { tipo: 'limpa', arquivos: [] };
  }
  const linhas = raw.split(/\r?\n/).filter((l) => l.length >= 4);
  if (!linhas.length) return { tipo: 'limpa', arquivos: [] };
  const arquivos = [...new Set(linhas.map((l) => barra(l.slice(3).trim())))];
  const temIndexOuDel = linhas.some((l) => l[0] !== ' ' || l[1] === 'D');
  if (!temIndexOuDel) {
    try {
      gitLer(repo, ['diff', '--ignore-cr-at-eol', '--quiet']);
      return { tipo: 'eol', arquivos };
    } catch {
      // se o diff falhar (ex.: saida 1 = conteudo real), trata como conteudo sujo
    }
  }
  return { tipo: 'conteudo', arquivos };
};

const normCaminho = (p) => barra(p).toLowerCase().replace(/\/+$/, '');
const sobrepoe = (a, b) => {
  const x = normCaminho(a);
  const y = normCaminho(b);
  return Boolean(x && y) && (x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`));
};

const arquivosDeAtivo = (raiz, dirContratos, outroId) => {
  try {
    const aut = lerJson(path.join(raiz, '_despacho', outroId, 'autorizacao.json'));
    if (Array.isArray(aut?.arquivos_permitidos)) return aut.arquivos_permitidos.filter((x) => typeof x === 'string');
  } catch {
    // trava recem-criada antes do autorizacao.json: cai no contrato irmao se existir
  }
  try {
    const cab = extrairCabecalho(readFileSync(path.join(dirContratos, `${outroId}.md`), 'utf8')).cabecalho;
    if (Array.isArray(cab?.arquivos_permitidos)) return cab.arquivos_permitidos.filter((x) => typeof x === 'string');
  } catch {
    // sem arquivo legivel
  }
  return [];
};

export const conferir = ({ contrato, schemaPath, raiz, repo, manual = false, agora = Date.now(), processos = processosPadrao, login = loginPadrao, rodarAceite = true }) => {
  const r = [];
  const add = (nivel, codigo, texto) => r.push({ nivel, codigo, texto });
  const confere = (codigo, problema, ok, nivel = 'FALTA') => (problema ? add(nivel, codigo, problema) : add('OK', codigo, ok));

  let c;
  let texto = '';
  try {
    texto = readFileSync(contrato, 'utf8');
    c = extrairCabecalho(texto).cabecalho;
  } catch (e) {
    if (!(e instanceof ContratoErro)) throw e;
    add('FALTA', 'CONTRATO_INVALIDO', e.erros[0].mensagem);
    return r;
  }
  try {
    c = lerContrato(contrato, { schemaPath });
    add('OK', 'CONTRATO_INVALIDO', 'o contrato passa no schema');
  } catch (e) {
    if (!(e instanceof ContratoErro)) throw e;
    add('FALTA', 'CONTRATO_INVALIDO', `${e.erros[0].caminho} ${e.erros[0].mensagem}`);
  }
  const id = String(c.id ?? '');
  const pista = typeof c.pista === 'string' ? c.pista : '';
  confere('SEM_PISTA_NO_CABECALHO', pista ? '' : 'o contrato nao traz pista', `pista ${pista}`);

  const harness = c.executor?.harness;
  let lg = { nivel: 'AVISO', texto: 'login nao conferido' };
  try {
    const res = login(harness, agora);
    if (res && (res.nivel === 'OK' || res.nivel === 'FALTA' || res.nivel === 'AVISO') && typeof res.texto === 'string') lg = res;
  } catch {
    // falha do verificador vira aviso
  }
  add(lg.nivel, 'EXECUTOR_LOGIN', lg.texto);

  const locks = acharGitLocks(repo);
  const locksLista = locks.slice(0, 3).join(', ') + (locks.length > 3 ? ` e mais ${locks.length - 3}` : '');
  confere('GIT_LOCK', locks.length ? `arquivo .lock em .git: ${locksLista}` : '', 'nenhum .lock em .git');

  const arv = estadoArvore(repo);
  const arvLista = arv.arquivos.slice(0, 3).join(', ') + (arv.arquivos.length > 3 ? ` e mais ${arv.arquivos.length - 3}` : '');
  if (arv.tipo === 'conteudo') add('FALTA', 'ARVORE_SUJA', `arvore suja por conteudo: ${arvLista}`);
  else if (arv.tipo === 'eol') add('AVISO', 'ARVORE_SUJA', `so fim de linha modificado (${arvLista}); rode git -C notebus restore .`);
  else add('OK', 'ARVORE_SUJA', 'arvore limpa');

  const { branch, commit } = c.base ?? {};
  if (typeof branch !== 'string' || typeof commit !== 'string' || !HEX.test(commit)) {
    add('FALTA', 'BASE_VELHA', 'base.branch ou base.commit ausente ou invalido');
  } else {
    let atual = null;
    try {
      atual = gitLer(repo, ['rev-parse', branch]).trim();
    } catch {
      add('FALTA', 'BASE_VELHA', `nao consegui ler a branch ${branch}`);
    }
    if (atual !== null) confere('BASE_VELHA', atual.startsWith(commit.toLowerCase()) ? '' : `base ${commit} mas ${branch} esta em ${atual.slice(0, 7)}`, `base ${commit} e a ${branch} de agora`);
  }

  const suites = (Array.isArray(c.comandos_validacao) ? c.comandos_validacao : []).filter((x) => typeof x === 'string' && ehSuiteInteira(x));
  confere('SUITE_INTEIRA', suites.length ? `suite inteira no worker: ${suites.join(' | ')}` : '', 'nenhum comando de suite inteira', manual ? 'AVISO' : 'FALTA');

  const todos = (Array.isArray(c.comandos_validacao) ? c.comandos_validacao : []).filter((x) => typeof x === 'string');
  const negados = todos.filter((x) => !comandoLiberado(harness, x));
  const negLista = negados.slice(0, 3).join(' | ') + (negados.length > 3 ? ` e mais ${negados.length - 3}` : '');
  confere('PERMISSAO_DO_EXECUTOR', negados.length ? `comando fora da permissao do ${harness}: ${negLista}` : '', `comandos dentro da permissao do ${harness}`);

  // mesma regra do gate (estaticas.mjs): G06 cobre arquivo exato ou pasta terminada em /
  const g06 = (Array.isArray(c.excecoes_gate) ? c.excecoes_gate : []).filter((e) => e?.verificacao === 'G06' && typeof e.caminho === 'string').map((e) => barra(e.caminho));
  const semG06 = (Array.isArray(c.arquivos_permitidos) ? c.arquivos_permitidos : [])
    .filter((x) => typeof x === 'string')
    .map(barra)
    .filter((p) => p.startsWith('tools/agents/') && !g06.some((e) => (e.endsWith('/') ? p.startsWith(e) : p === e)));
  const semLista = semG06.slice(0, 3).join(', ') + (semG06.length > 3 ? ` e mais ${semG06.length - 3}` : '');
  confere('TOOLS_AGENTS_SEM_EXCECAO', semG06.length ? `sem excecao G06: ${semLista}` : '', 'nenhum arquivo de tools/agents sem excecao G06');

  const ativas = lerAtivasSemApagar(raiz, '_trava', agora);
  const workers = ativas.length;
  confere('TRAVA_CHEIA', workers >= MAX_DESPACHOS ? `${workers} despachos ativos (maximo ${MAX_DESPACHOS})` : '', `${workers} despacho(s) ativo(s)`);

  const meusArquivos = (Array.isArray(c.arquivos_permitidos) ? c.arquivos_permitidos : []).filter((x) => typeof x === 'string');
  const dirContratos = path.dirname(contrato);
  const emUso = [];
  for (const t of ativas) {
    if (!t?.id || t.id === id) continue;
    const outros = arquivosDeAtivo(raiz, dirContratos, t.id);
    for (const meu of meusArquivos) {
      if (outros.some((o) => sobrepoe(meu, o))) emUso.push(`${barra(meu)} (${t.id})`);
    }
  }
  const emUsoUnicos = [...new Set(emUso)];
  const usoLista = emUsoUnicos.slice(0, 3).join(', ') + (emUsoUnicos.length > 3 ? ` e mais ${emUsoUnicos.length - 3}` : '');
  confere('ARQUIVO_EM_USO', emUsoUnicos.length ? `arquivo em uso por despacho ativo: ${usoLista}` : '', 'nenhum arquivo em comum com despacho ativo');
  const gates = lerAtivasSemApagar(raiz, '_trava-gate', agora).length;
  confere('GATE_OCUPADO', gates ? 'ha gate ativo; o gate espera a vez' : '', 'nenhum gate ativo', 'AVISO');

  const velhas = [];
  if (pista && existsSync(path.join(raiz, 'pistas', pista))) velhas.push(`pasta pistas/${pista}`);
  if (id) {
    try {
      if (gitLer(repo, ['branch', '--list', `tarefa/${id}`]).trim()) velhas.push(`branch tarefa/${id}`);
    } catch {
      // sem repo legivel: BASE_VELHA ja falou
    }
  }
  confere('PISTA_ANTIGA', velhas.length ? `ja existe ${velhas.join(' e ')}` : '', 'pista e branch livres');

  let vigente = '';
  try {
    const arq = path.join(raiz, '_gate-bin', 'VIGENTE.txt');
    if (!existsSync(arq)) vigente = 'VIGENTE.txt nao existe';
    else {
      const gate = caminhoGate(raiz, lerCommitVigente(readFileSync(arq, 'utf8')));
      if (!existsSync(gate)) vigente = `a copia do gate nao existe: ${gate}`;
    }
  } catch (e) {
    vigente = e.message;
  }
  confere('GATE_VIGENTE_AUSENTE', vigente, 'gate vigente presente');

  confere('JA_DESPACHADO', id && existsSync(path.join(raiz, '_despacho', id)) ? `_despacho/${id} ja existe` : '', 'nunca despachado', 'AVISO');

  const le = Array.isArray(c.arquivos_permitidos) && typeof commit === 'string' && HEX.test(commit) ? leOTexto(repo, c) : [];
  if (le.length) for (const { teste, arq } of le) add('AVISO', 'LE_O_TEXTO', `${teste} le o texto de ${arq}`);
  else add('OK', 'LE_O_TEXTO', 'nenhum teste fora da lista le o texto de arquivo permitido');

  const cmds = barra((Array.isArray(c.comandos_validacao) ? c.comandos_validacao : []).filter((x) => typeof x === 'string').join('\n'));
  const fora = [...new Set(le.map((x) => x.teste))].filter((t) => !cmds.includes(barra(t)) && !cmds.includes(path.posix.basename(barra(t))));
  const lista = fora.slice(0, 5).join(', ') + (fora.length > 5 ? ` e mais ${fora.length - 5}` : '');
  confere('LE_O_TEXTO_SEM_COMANDO', fora.length ? `teste que le o texto fora dos comandos de validacao: ${lista}` : '', 'todo teste que le o texto de arquivo permitido esta nos comandos', manual ? 'AVISO' : 'FALTA');

  // aceite vermelho (ideia 311): o teste entregue com o contrato tem de existir, ser novo na base e FALHAR na base
  if (Array.isArray(c.aceite) && c.aceite.length && typeof commit === 'string' && HEX.test(commit)) {
    for (const a of lerAceites(c, contrato)) {
      if (!existsSync(a.origem)) {
        add('FALTA', 'ACEITE_ORIGEM', `arquivo de aceite nao existe: ${a.origemRel}`);
        continue;
      }
      let naBase = true;
      try {
        gitLer(repo, ['show', `${commit}:${a.destino}`]);
      } catch {
        naBase = false;
      }
      if (naBase) {
        add('FALTA', 'ACEITE_NA_BASE', `${a.destino} ja existe na base: o aceite nao pode sobrescrever arquivo rastreado`);
        continue;
      }
      if (rodarAceite) {
        const r = rodarNaBase({ contrato: c, aceite: a, repo, raiz });
        if (r.estado === 'vermelho') add('OK', 'ACEITE_VERMELHO', `${a.destino} falha na base (${r.resumo})`);
        else if (r.estado === 'verde') add('FALTA', 'ACEITE_JA_PASSA', `${a.destino} ja passa na base: o contrato pede o que ja existe`);
        else add('FALTA', 'ACEITE_NAO_RODOU', `${a.destino} nao rodou na base: ${r.resumo}`);
      }
    }
  }

  const ini = texto.search(/^## 10\./m);
  const resto = ini < 0 ? '' : texto.slice(ini);
  const fim = resto.slice(1).search(/^## 11\./m);
  const secao10 = fim < 0 ? resto : resto.slice(0, fim + 1);
  confere('SEM_FRASE_CRITERIOS', /palavra por palavra/i.test(secao10) ? '' : 'a secao ## 10. do contrato falta ou nao manda copiar os criterios palavra por palavra', 'a secao ## 10. manda copiar os criterios palavra por palavra', manual ? 'AVISO' : 'FALTA');

  let nomes = [];
  try {
    nomes = processos();
  } catch {
    // sem lista de processos: nao avisa
  }
  confere('EDITOR_ABERTO', nomes.some((n) => /^code(\.exe)?$/i.test(String(n).trim())) ? 'feche o VS Code antes do rodar (A16)' : '', 'VS Code fechado', 'AVISO');
  return r;
};

export const veredito = (linhas) => (linhas.some((l) => l.nivel === 'FALTA') ? { texto: 'NAO PRONTO', codigo: 1 } : { texto: 'PRONTO', codigo: 0 });
export const formatar = (l) => `${l.nivel} ${l.codigo} ${l.texto}`;
