import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { extrairCabecalho, lerContrato, ContratoErro } from './contrato.mjs';
import { lerAceites, rodarNaBase } from './aceite.mjs';
import { lerCommitVigente, caminhoGate } from './rodar.mjs';
import { lerAtivasSemApagar, arquivosSobrepoem, MAX_DESPACHOS } from './trava.mjs';
import { lerJson } from './json.mjs';
import { resolverExecutavel, comandoParaSpawn } from './executavel.mjs';

const HEX = /^[0-9a-f]{7,40}$/i;
const barra = (p) => p.replace(/\\/g, '/');
const ascii = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7E]/g, '?');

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
const ehArquivoTesteOuJs = (t) => !t.includes('*') && /\.(?:[cm]?[jt]s|tsx?)$/i.test(t);
const tokenizar = (cmd) => (barra(cmd).trim().match(/(?:"[^"]*"|'[^']*'|\S+)/g) ?? []).map((t) => t.replace(/^['"]|['"]$/g, ''));

const argsPosicionais = (tokens, flagsComValor) => {
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '--') continue;
    if (t.startsWith('-')) {
      if (!t.includes('=') && flagsComValor.has(t)) i++;
      continue;
    }
    out.push(t);
  }
  return out;
};

const NODE_TEST_VAL = new Set(['--test-name-pattern', '--test-reporter', '--test-reporter-destination', '--test-concurrency', '--test-timeout', '--test-skip-pattern', '--import', '-r', '--require', '--loader']);
const NPM_TEST_VAL = new Set(['-w', '--workspace', '--reporter', '-t', '--testNamePattern', '--project', '--config', '-c', '--dir', '--root']);
const VITEST_VAL = new Set(['-c', '--config', '--dir', '--root', '-t', '--testNamePattern', '--project', '--reporter', '--pool', '--environment', '--bail', '--retry']);

const ehSuiteInteira = (cmd) => {
  const c = barra(cmd).trim();
  if (c.includes('**') || SUITE_PASTA.test(c)) return true;
  const tokens = tokenizar(c);
  if (!tokens.length) return false;
  if (tokens[0] === 'node' && tokens.includes('--test')) {
    const idx = tokens.indexOf('--test');
    const pos = argsPosicionais(tokens.slice(idx + 1), NODE_TEST_VAL);
    return pos.length === 0 || !pos.every(ehArquivoTesteOuJs);
  }
  if (/^npm\s+(?:test|t|run\s+test)(?:\s|$)/i.test(c)) {
    if (tokens.includes('--workspaces') || tokens.includes('-ws')) return true;
    const inicio = tokens[1] === 'run' ? 3 : 2;
    const pos = argsPosicionais(tokens.slice(inicio), NPM_TEST_VAL);
    return pos.length === 0 || !pos.every(ehArquivoTesteOuJs);
  }
  if (/^(?:npx\s+)?vitest(?:\s|$)/i.test(c)) {
    let inicio = tokens[0] === 'npx' ? 2 : 1;
    if (['run', 'watch', 'related', 'bench'].includes(tokens[inicio])) inicio++;
    else if (tokens[inicio] === 'typecheck') return false;
    const pos = argsPosicionais(tokens.slice(inicio), VITEST_VAL);
    return pos.length === 0 || !pos.every(ehArquivoTesteOuJs);
  }
  return false;
};

const ehComandoProibido = (cmd) => /^\s*git\s+(?:status|diff)(?:\s|$)/i.test(cmd) || /\bMeasure-Command\b/i.test(cmd);
const RE_MOBILIS = /(?:dados|referencias)[/\\]mobilis/i;
const semComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const CONTROLE_NOMES = ['.claude/settings.json', '.claude/settings.local.json', '.agents/hooks.json', 'opencode.json', 'autorizacao.json', 'tools/agents/hooks/'];

const checarItensSecao10 = (secao10, criterios) => {
  const blocos = [...secao10.matchAll(/```json\s*\r?\n([\s\S]*?)```/gi)].map((m) => m[1]).filter((b) => /"itens"\s*:|"criterio"\s*:/.test(b));
  let raw = blocos[0];
  if (raw === undefined) {
    const idx = secao10.search(/"itens"\s*:\s*\[/);
    if (idx < 0) return '';
    raw = secao10.slice(idx);
  }
  let obj = null;
  for (const cand of [raw.trim(), `{${raw.trim().replace(/,\s*$/, '')}}`]) {
    try {
      obj = JSON.parse(cand);
      break;
    } catch {
      // tenta formato fragmentado
    }
  }
  if (!obj || !Array.isArray(obj.itens)) return 'bloco json itens da secao 10 malformado';
  const esperados = Array.isArray(criterios) ? criterios : [];
  const achados = obj.itens.map((x) => x?.criterio);
  if (achados.length !== esperados.length) return `secao 10 tem ${achados.length} item(ns), mas criterios tem ${esperados.length}`;
  for (let i = 0; i < esperados.length; i++) {
    if (achados[i] !== esperados[i]) return `item ${i + 1} da secao 10 difere de criterios[${i}] do cabecalho`;
  }
  return '';
};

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
  const wtDir = path.join(gitDir, 'worktrees');
  if (existsSync(wtDir)) {
    for (const w of readdirSync(wtDir, { recursive: true })) {
      const s = barra(String(w));
      if (s.endsWith('.lock') || s === 'locked' || s.endsWith('/locked')) locks.push(`worktrees/${s}`);
    }
  }
  return locks.sort();
};

const estadoArvore = (repo) => {
  let raw = '';
  try {
    // Q5 (D-535): inclui nao rastreados (alinhado com merge.mjs e abrir.mjs)
    raw = gitLer(repo, ['status', '--porcelain', '--untracked-files=all']);
  } catch {
    return { tipo: 'limpa', arquivos: [] };
  }
  const linhas = raw.split(/\r?\n/).filter((l) => l.length >= 4);
  if (!linhas.length) return { tipo: 'limpa', arquivos: [] };
  const arquivos = [...new Set(linhas.map((l) => barra(l.slice(3).trim())))];
  const temIndexOuDelOuUntracked = linhas.some((l) => l[0] !== ' ' || l[1] !== 'M');
  if (!temIndexOuDelOuUntracked) {
    try {
      gitLer(repo, ['diff', '--ignore-cr-at-eol', '--quiet']);
      return { tipo: 'eol', arquivos };
    } catch {
      // se o diff falhar (ex.: saida 1 = conteudo real), trata como conteudo sujo
    }
  }
  return { tipo: 'conteudo', arquivos };
};

const arquivosDeAtivo = (raiz, dirContratos, trava) => {
  if (Array.isArray(trava?.arquivos) && trava.arquivos.length) return trava.arquivos;
  const outroId = trava?.id;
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
  confere('SUITE_INTEIRA', suites.length ? `suite inteira no worker: ${ascii(suites.join(' | '))}` : '', 'nenhum comando de suite inteira', manual ? 'AVISO' : 'FALTA');

  const todos = (Array.isArray(c.comandos_validacao) ? c.comandos_validacao : []).filter((x) => typeof x === 'string');
  const proibidos = todos.filter(ehComandoProibido);
  const proLista = proibidos.slice(0, 3).map(ascii).join(' | ') + (proibidos.length > 3 ? ` e mais ${proibidos.length - 3}` : '');
  confere('COMANDO_CABECALHO_PROIBIDO', proibidos.length ? `comando proibido no cabecalho (G04/E-03): ${proLista}` : '', 'nenhum git status, git diff ou Measure-Command nos comandos', manual ? 'AVISO' : 'FALTA');

  const negados = todos.filter((x) => !comandoLiberado(harness, x));
  const negLista = negados.slice(0, 3).map(ascii).join(' | ') + (negados.length > 3 ? ` e mais ${negados.length - 3}` : '');
  const nodeTest = harness === 'agy' ? todos.map((x) => x.trim()).filter((x) => x.startsWith('node --test ')) : []; // a regra real que nega esta no settings.json do agy, fora do repositorio
  if (!negados.length && nodeTest.length) add('AVISO', 'PERMISSAO_DO_EXECUTOR', `o agy ja negou node --test (E-163): o gate roda, o executor pode nao rodar: ${nodeTest.slice(0, 3).map(ascii).join(' | ')}${nodeTest.length > 3 ? ` e mais ${nodeTest.length - 3}` : ''}`);
  else confere('PERMISSAO_DO_EXECUTOR', negados.length ? `comando fora da permissao do ${harness}: ${negLista}` : '', `comandos dentro da permissao do ${harness}`);

  // mesma regra do gate (estaticas.mjs): G06 cobre arquivo exato ou pasta terminada em /
  const g06 = (Array.isArray(c.excecoes_gate) ? c.excecoes_gate : []).filter((e) => e?.verificacao === 'G06' && typeof e.caminho === 'string').map((e) => barra(e.caminho));
  const permitidos = (Array.isArray(c.arquivos_permitidos) ? c.arquivos_permitidos : []).filter((x) => typeof x === 'string').map(barra);
  const semG06 = permitidos.filter((p) => p.startsWith('tools/agents/') && !g06.some((e) => (e.endsWith('/') ? p.startsWith(e) : p === e)));
  const semLista = semG06.slice(0, 3).join(', ') + (semG06.length > 3 ? ` e mais ${semG06.length - 3}` : '');
  confere('TOOLS_AGENTS_SEM_EXCECAO', semG06.length ? `sem excecao G06: ${ascii(semLista)}` : '', 'nenhum arquivo de tools/agents sem excecao G06');

  const permitidosNorm = permitidos.map((p) => p.replace(/\/+$/, ''));

  const achadosMobilis = [];
  for (const p of permitidosNorm) if (!p.startsWith('tools/mobilis-seed/') && RE_MOBILIS.test(p)) achadosMobilis.push(p);
  for (const cmd of todos) if (RE_MOBILIS.test(barra(cmd))) achadosMobilis.push(cmd);
  for (const a of lerAceites(c, contrato)) {
    if (!barra(a.destino).startsWith('tools/mobilis-seed/') && existsSync(a.origem)) {
      if (RE_MOBILIS.test(semComentarios(readFileSync(a.origem, 'utf8')))) achadosMobilis.push(a.destino);
    }
  }
  if (typeof commit === 'string' && HEX.test(commit)) {
    for (const arq of permitidosNorm) {
      if (!/\.(?:test|spec)\.[^/]+$/i.test(arq) || arq.startsWith('tools/mobilis-seed/')) continue;
      try {
        const conteudo = gitLer(repo, ['show', `${commit}:${arq}`]);
        if (RE_MOBILIS.test(semComentarios(conteudo))) achadosMobilis.push(arq);
      } catch {
        // arquivo novo ou base inexistente
      }
    }
  }
  const mobUnicos = [...new Set(achadosMobilis)].map(ascii);
  confere('DADOS_MOBILIS_NO_TESTE', mobUnicos.length ? `dados/mobilis em teste proibido (D-091): ${mobUnicos.slice(0, 3).join(', ')}` : '', 'nenhum uso de dados/mobilis em teste', manual ? 'AVISO' : 'FALTA');

  const fontesControle = [];
  for (const a of lerAceites(c, contrato)) {
    if (existsSync(a.origem)) fontesControle.push(barra(readFileSync(a.origem, 'utf8')).toLowerCase());
  }
  if (typeof commit === 'string' && HEX.test(commit)) {
    for (const arq of permitidosNorm) {
      if (!/\.(?:test|spec)\.[^/]+$/i.test(arq) || arq.endsWith('/') || !arq) continue;
      try {
        fontesControle.push(barra(gitLer(repo, ['show', `${commit}:${arq}`])).toLowerCase());
      } catch {
        // arquivo novo ou base inexistente
      }
    }
  }
  const citadosControle = CONTROLE_NOMES.filter((n) => fontesControle.some((f) => f.includes(n)));
  confere('NOME_DE_CONTROLE', citadosControle.length ? `arquivo de teste cita nome de CONTROLE (${citadosControle.slice(0, 3).join(', ')}); de mensagem de commit pronta sem esse nome (A29)` : '', 'nenhum nome de CONTROLE citado em teste', 'AVISO');

  const ativas = lerAtivasSemApagar(raiz, '_trava', agora);
  const workers = ativas.length;
  confere('TRAVA_CHEIA', workers >= MAX_DESPACHOS ? `${workers} despachos ativos (maximo ${MAX_DESPACHOS})` : '', `${workers} despacho(s) ativo(s)`);

  const meusArquivos = (Array.isArray(c.arquivos_permitidos) ? c.arquivos_permitidos : []).filter((x) => typeof x === 'string');
  const dirContratos = path.dirname(contrato);
  const emUso = [];
  for (const t of ativas) {
    if (!t?.id || t.id === id) continue;
    const outros = arquivosDeAtivo(raiz, dirContratos, t);
    for (const meu of meusArquivos) {
      if (outros.some((o) => arquivosSobrepoem(meu, o))) emUso.push(`${barra(meu)} (${t.id})`);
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
  const erroItens = checarItensSecao10(secao10, c.criterios);
  const semBloco = !/"itens"\s*:\s*\[/.test(secao10) && !/```json[\s\S]*?(?:"itens"|"criterio")\s*:[\s\S]*?```/i.test(secao10);
  confere('ITENS_DO_CONTRATO', erroItens, semBloco ? 'secao 10 sem bloco itens explicito' : 'itens da secao 10 batem com criterios do cabecalho', manual ? 'AVISO' : 'FALTA');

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
