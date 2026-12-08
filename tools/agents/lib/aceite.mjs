import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { planejar } from './despacho.mjs';
import { removerJuncao } from './juncao.mjs';

const barra = (p) => p.replace(/\\/g, '/');
const texto = (v) => typeof v === 'string' && v.length > 0;

// aceites do cabecalho com a origem resolvida: relativa a pasta do contrato; entrada malformada e ignorada
export const lerAceites = (contrato, arquivoContrato) =>
  (Array.isArray(contrato?.aceite) ? contrato.aceite : [])
    .filter((a) => typeof a === 'object' && a !== null && texto(a.origem) && texto(a.destino) && texto(a.comando))
    .map((a) => ({
      origem: path.resolve(path.dirname(arquivoContrato), a.origem),
      origemRel: a.origem,
      destino: barra(a.destino),
      comando: a.comando,
    }));

export const sha256De = (caminho) => createHash('sha256').update(readFileSync(caminho)).digest('hex');

// sha256 do texto com fim de linha normalizado: o git (autocrlf) pode trocar CRLF por LF ao comitar
export const sha256Texto = (dados) => createHash('sha256').update(Buffer.from(dados).toString('utf8').replace(/\r\n/g, '\n')).digest('hex');

const git = (repo, ...args) => execFileSync('git', ['--no-optional-locks', '-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// roda o comando do aceite numa copia limpa da base extraida via git archive (100% leitura no repo: nunca escreve em .git/worktrees nem cria .lock, E-151/D-535).
// Devolve { estado: 'vermelho' | 'verde' | 'nao_rodou', resumo }.
export const rodarNaBase = ({ contrato, aceite, repo, raiz, timeoutMs = 180000 }) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'aceite-'));
  const arvore = path.join(dir, 'base');
  const arquivoTar = path.join(dir, 'base.tar');
  const juncoesCriadas = [];
  try {
    mkdirSync(arvore, { recursive: true });
    git(repo, 'archive', '--format=tar', `--output=${arquivoTar}`, contrato.base.commit);
    execFileSync('tar', ['-xf', arquivoTar, '-C', arvore], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    rmSync(arquivoTar, { force: true });
    const plano = planejar(contrato, { raiz, repo });
    for (const { de, para } of plano.junctions) {
      const alvo = path.join(arvore, path.relative(plano.pista.caminho, para));
      if (existsSync(de) && existsSync(path.dirname(alvo)) && !existsSync(alvo)) {
        symlinkSync(de, alvo, 'junction');
        juncoesCriadas.push(alvo);
      }
    }
    const destino = path.join(arvore, aceite.destino);
    mkdirSync(path.dirname(destino), { recursive: true });
    copyFileSync(aceite.origem, destino);
    // sem NODE_TEST_CONTEXT: dentro de um node --test o filho pularia a execucao dos testes
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    const r = spawnSync(aceite.comando, { cwd: arvore, shell: true, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 1 << 26, env });
    const linhas = `${r.stdout ?? ''}\n${r.stderr ?? ''}`.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    // so ASCII imprimivel: a linha do pre-despacho tem de ser ASCII
    const linha = (linhas.find((l) => /not ok|# fail|error|fail/i.test(l)) ?? linhas[0] ?? '').replace(/[^\x20-\x7E]+/g, ' ').trim();
    // 127 (sh) e 9009 (cmd): o comando nem existe; isso nao e "vermelho"
    // shortcut: o cmd.exe do Node sai com 1 e a mensagem no idioma do sistema; reconheco pelo texto (pt/en), trocar se aparecer outro idioma
    const naoAchou = r.status === 1 && /n.o . reconhecido|nao e reconhecido|not recognized|not found/i.test(r.stderr ?? '');
    if (r.error || r.status === null || r.status === 127 || r.status === 9009 || naoAchou) return { estado: 'nao_rodou', resumo: r.error ? r.error.message.replace(/[^\x20-\x7E]+/g, ' ') : r.status === null ? `sem codigo de saida (${r.signal ?? 'tempo'})` : `comando nao encontrado (codigo ${r.status})` };
    if (r.status === 0) return { estado: 'verde', resumo: linha.slice(0, 120) };
    return { estado: 'vermelho', resumo: `codigo ${r.status}: ${linha.slice(0, 120)}` };
  } catch (e) {
    return { estado: 'nao_rodou', resumo: String(e.stderr || e.message).split('\n')[0].replace(/[^\x20-\x7E]+/g, ' ').trim().slice(0, 160) };
  } finally {
    // remove as junctions antes do rmSync para nunca seguir link de node_modules
    for (const j of juncoesCriadas) {
      try { removerJuncao(j); } catch { /* segue para retentativa */ }
    }
    // retentativas: apos o tempo esgotado o processo neto pode segurar a pasta por instantes (Windows)
    for (let i = 0; i < 30 && existsSync(dir); i++) {
      try { rmSync(dir, { recursive: true, force: true }); } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200); }
    }
  }
};
