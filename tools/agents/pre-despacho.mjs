import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RodarErro, parseId, caminhosPadrao } from './lib/rodar.mjs';
import { conferir, formatar, veredito } from './lib/predespacho.mjs';
import { modo, colorirSaida } from './lib/cor.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url));
// toda saida e ASCII: o PowerShell do Rick mostra acento mal
const ascii = (s) => s.replace(/[^\x00-\x7F]/g, '?');

const COM_VALOR = ['--raiz', '--docs', '--repo', '--schemas'];

const lerArgs = (argv) => {
  const o = { posicionais: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--manual') o.manual = true;
    else if (COM_VALOR.includes(a)) {
      if (argv[i + 1] === undefined) throw new RodarErro('USO', `${a} pede um valor`);
      o[a.slice(2)] = argv[++i];
    } else if (a.startsWith('--')) throw new RodarErro('USO', `flag desconhecida: ${a}`);
    else o.posicionais.push(a);
  }
  if (o.posicionais.length !== 1) throw new RodarErro('USO', 'uso: pre-despacho <id> [--manual] [--raiz p] [--docs p] [--repo p]');
  return o;
};

const principal = (argv) => {
  const o = lerArgs(argv);
  const id = parseId(o.posicionais[0]);
  const repo = path.resolve(o.repo ?? execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: aqui, encoding: 'utf8' }).trim());
  const raiz = path.resolve(o.raiz ?? path.dirname(repo));
  const docs = o.docs ? path.resolve(o.docs) : caminhosPadrao({ raiz }).docs;
  const schemas = path.resolve(o.schemas ?? path.join(docs, 'v1', 'infra', 'modelos'));
  const contrato = path.join(docs, 'v1', 'contratos', `${id}.md`);
  if (!existsSync(contrato)) throw new RodarErro('CONTRATO_AUSENTE', `contrato nao encontrado: ${contrato}`);
  // PREDESPACHO_PROCESSOS_TESTE e PREDESPACHO_LOGIN_TESTE: ganchos so de teste
  const processos = process.env.PREDESPACHO_PROCESSOS_TESTE !== undefined
    ? () => process.env.PREDESPACHO_PROCESSOS_TESTE.split(',').filter(Boolean)
    : undefined;
  const login = process.env.PREDESPACHO_LOGIN_TESTE
    ? () => {
        const i = process.env.PREDESPACHO_LOGIN_TESTE.indexOf(':');
        return { nivel: process.env.PREDESPACHO_LOGIN_TESTE.slice(0, i), texto: process.env.PREDESPACHO_LOGIN_TESTE.slice(i + 1) };
      }
    : undefined;
  const linhas = conferir({ contrato, schemaPath: path.join(schemas, 'contrato.schema.json'), raiz, repo, manual: !!o.manual, ...(processos && { processos }), ...(login && { login }) });
  const so = modo({ isTTY: process.stdout.isTTY, env: process.env });
  if (so.humano) console.log();
  for (const l of linhas) console.log(colorirSaida(ascii(formatar(l)), so.cor));
  const v = veredito(linhas);
  if (so.humano) console.log();
  console.log(colorirSaida(v.texto, so.cor));
  return v.codigo;
};

try {
  process.exitCode = principal(process.argv.slice(2));
} catch (e) {
  const { cor } = modo({ isTTY: process.stderr.isTTY, env: process.env });
  if (e instanceof RodarErro) console.error(colorirSaida(ascii(`FALHA ${e.codigo} ${e.message}`), cor));
  else console.error(colorirSaida(ascii(`FALHA ERRO_INESPERADO ${e.stack ?? e}`), cor));
  process.exitCode = 2;
}
