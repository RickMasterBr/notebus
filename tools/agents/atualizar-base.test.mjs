// Prova C2 e C3 do infra-18: dry-run nao escreve, --aplicar escreve so os seguros, despachado intacto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), 'atualizar-base.mjs');
const git = (repo, ...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim();
// nota de abertura e §4 declaram a base (trocados); a linha solta no fim e historia (nao troca)
const contrato = (id, base, arq) => `# ${id}\n\n> base \`${base}\`\n\n\`\`\`json contrato\n${JSON.stringify({ id, base: { branch: 'main', commit: base }, arquivos_permitidos: [arq] })}\n\`\`\`\n\n## 3. Contexto\nhistoria na base \`${base}\`\n\n## 4. Base\n\`main\`, commit \`${base}\`.\n`;

test('lista sem escrever; --aplicar troca so o seguro; despachado intacto', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'atualizar-base-'));
  try {
    const repo = path.join(dir, 'repo');
    const pasta = path.join(dir, 'docs', 'v1', 'contratos');
    mkdirSync(repo); mkdirSync(pasta, { recursive: true }); mkdirSync(path.join(dir, '_despacho', 'dsp'), { recursive: true });
    git(dir, 'init', '-q', '-b', 'main', repo);
    git(repo, 'config', 'user.email', 't@t'); git(repo, 'config', 'user.name', 't'); git(repo, 'config', 'core.autocrlf', 'false');
    for (const f of ['a.ts', 'b.ts', 'c.ts']) writeFileSync(path.join(repo, f), f);
    git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'base');
    const base = git(repo, 'rev-parse', '--short', 'HEAD');
    writeFileSync(path.join(repo, 'b.ts'), 'novo'); git(repo, 'commit', '-qam', 'm');
    const novo = git(repo, 'rev-parse', '--short', 'HEAD');
    const arqs = { seguro: 'a.ts', travado: 'b.ts', dsp: 'c.ts' };
    for (const [id, arq] of Object.entries(arqs)) writeFileSync(path.join(pasta, `${id}.md`), contrato(id, base, arq));
    const ler = (id) => readFileSync(path.join(pasta, `${id}.md`), 'utf8');
    const antes = Object.fromEntries(Object.keys(arqs).map((id) => [id, ler(id)]));
    const rodar = (...extra) => execFileSync(process.execPath, [cli, '--raiz', dir, '--docs', path.join(dir, 'docs'), '--repo', repo, ...extra], { encoding: 'utf8' });

    const seco = rodar();
    assert.match(seco, /^atualizaria seguro$/m);
    assert.match(seco, /^mantida travado b\.ts$/m);
    assert.match(seco, /^ignorada dsp$/m);
    for (const id of Object.keys(arqs)) assert.equal(ler(id), antes[id], 'dry-run nao escreve');

    rodar('--aplicar');
    const esperado = antes.seguro.split('\n').map((l) => (/^(> base|\{|`main`)/.test(l) ? l.split(base).join(novo) : l)).join('\n');
    assert.equal(ler('seguro'), esperado);
    assert.ok(ler('seguro').includes(`historia na base \`${base}\``), 'prosa historica fica');
    assert.equal(ler('travado'), antes.travado);
    assert.equal(ler('dsp'), antes.dsp);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('cor (infra-19): NOTEBUS_COR=1 pinta as acoes e abre linha em branco antes das contagens; NOTEBUS_COR=0 fica como sempre', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'atualizar-base-cor-'));
  try {
    const pasta = path.join(dir, 'docs', 'v1', 'contratos');
    mkdirSync(pasta, { recursive: true }); mkdirSync(path.join(dir, '_despacho', 'dsp'), { recursive: true });
    writeFileSync(path.join(pasta, 'dsp.md'), contrato('dsp', 'abc1234', 'c.ts'));
    const repo = path.join(dir, 'repo');
    mkdirSync(repo);
    git(dir, 'init', '-q', '-b', 'main', repo);
    git(repo, 'config', 'user.email', 't@t'); git(repo, 'config', 'user.name', 't');
    writeFileSync(path.join(repo, 'c.ts'), 'c'); git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'base');
    const sai = (cor) => execFileSync(process.execPath, [cli, '--raiz', dir, '--docs', path.join(dir, 'docs'), '--repo', repo], { encoding: 'utf8', env: { ...process.env, NOTEBUS_COR: cor, NO_COLOR: '', TERM: 'xterm' } });
    const com = sai('1');
    const sem = sai('0');
    assert.ok(com.includes('\x1b['));
    assert.ok(!sem.includes('\x1b['));
    assert.equal(sem, 'ignorada dsp\n1 contratos: 1 ignorada\n');
    assert.equal(com.replace(/\x1b\[[0-9;]*m/g, ''), 'ignorada dsp\n\n1 contratos: 1 ignorada\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Q6 D-535 arquivos_permitidos com pasta terminada em / mantem base quando arquivo dentro da pasta muda na main', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'atualizar-base-pasta-'));
  try {
    const repo = path.join(dir, 'repo');
    const pasta = path.join(dir, 'docs', 'v1', 'contratos');
    mkdirSync(path.join(repo, 'src'), { recursive: true });
    mkdirSync(pasta, { recursive: true });
    git(dir, 'init', '-q', '-b', 'main', repo);
    git(repo, 'config', 'user.email', 't@t'); git(repo, 'config', 'user.name', 't'); git(repo, 'config', 'core.autocrlf', 'false');
    writeFileSync(path.join(repo, 'src', 'a.ts'), 'v1\n');
    writeFileSync(path.join(repo, 'outro.ts'), 'o1\n');
    git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'base');
    const base = git(repo, 'rev-parse', '--short', 'HEAD');
    writeFileSync(path.join(repo, 'src', 'a.ts'), 'v2\n');
    git(repo, 'commit', '-qam', 'muda src/a.ts');
    writeFileSync(path.join(pasta, 'por-pasta.md'), contrato('por-pasta', base, 'src/'));
    const out = execFileSync(process.execPath, [cli, '--raiz', dir, '--docs', path.join(dir, 'docs'), '--repo', repo], { encoding: 'utf8' });
    assert.match(out, /^mantida por-pasta src\/a\.ts$/m);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
