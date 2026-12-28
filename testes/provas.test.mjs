// As provas provam o que dizem? O que já enganou uma vez fica proibido aqui. E o que se publica é o que está no GitHub.
import './casa.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { motivo } from '../tools/pode-publicar.mjs';

test('nenhuma prova recarrega a janela com location.reload(): ela recusa calada, e a prova seguia na mesma página', () => {
  const tools = new URL('../tools/', import.meta.url), ruins = [];
  // `cel`, no Covil, é uma página comum do navegador, e lá o recarregar funciona.
  for (const f of readdirSync(tools).filter((x) => x.endsWith('.mjs'))) readFileSync(new URL(f, tools), 'utf8').split('\n').forEach((l, i) => { if (/location\.reload\(/.test(l.replace(/^\s*(\/\/|\/?\*).*/, '').replace(/\bcel\.js\([^)]*\)+/g, ''))) ruins.push(`${f}:${i + 1}`); });
  assert.deepEqual(ruins, [], 'use j.recarregar(), de janela-de-prova.mjs');
});

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-publicar-')); after(() => rmSync(dir, { recursive: true, force: true }));
test('publicar o celular: só com a pasta igual à main do GitHub; documento mexido não trava', () => {
  const la = path.join(dir, 'la.git'), a = path.join(dir, 'a'), b = path.join(dir, 'b'), git = (p, ...x) => execFileSync('git', ['-C', p, '-c', 'user.name=x', '-c', 'user.email=x@x.invalid', ...x], { stdio: 'pipe' });
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', la]); execFileSync('git', ['clone', '-q', la, a], { stdio: 'pipe' }); git(a, 'checkout', '-q', '-B', 'main');
  const por = (n, t) => { mkdirSync(path.dirname(path.join(a, n)), { recursive: true }); writeFileSync(path.join(a, n), t); };
  por('celular/x.ts', '1'); git(a, 'add', 'celular/x.ts'); git(a, 'commit', '-qm', 'um'); git(a, 'push', '-q', 'origin', 'main'); assert.equal(motivo(a), '');
  por('docs/nota.txt', 'x'); por('CLAUDE.md', 'x'); assert.equal(motivo(a), '');
  por('celular/x.ts', '2'); assert.match(motivo(a), /celular\/x\.ts/); git(a, 'commit', '-qam', 'dois'); assert.match(motivo(a), /não é o da main/); git(a, 'push', '-q', 'origin', 'main'); assert.equal(motivo(a), '');
  por('ponto/novo ação.ts', 'x'); assert.match(motivo(a), /novo ação/, 'arquivo novo também'); rmSync(path.join(a, 'ponto'), { recursive: true });
  execFileSync('git', ['clone', '-q', la, b], { stdio: 'pipe' }); writeFileSync(path.join(b, 'y'), '1'); git(b, 'add', 'y'); git(b, 'commit', '-qm', 'outro computador'); git(b, 'push', '-q', 'origin', 'HEAD:main'); assert.match(motivo(a), /não é o da main/, 'o outro computador enviou depois');
  rmSync(la, { recursive: true }); assert.match(motivo(a), /GitHub/, 'sem conseguir comparar, não publica');
});
const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8'), lista = (p, r) => readdirSync(new URL(`../${p}/`, import.meta.url)).filter((n) => r.test(n)).map((n) => `${p}/${n}`);
test('publicar o celular começa pela trava, e um passo só segue se o anterior passou', () => {
  const passos = JSON.parse(ler('ponto/package.json')).scripts.deploy.split(' && '), n = (x) => passos.findIndex((p) => p.includes(x));
  assert.equal(n('tools/pode-publicar.mjs'), 1, 'logo depois do cd'); for (const x of ['tipos', 'ponto.test', 'celular', 'wrangler deploy']) assert.ok(n(x) > 1, x); assert.equal(n('wrangler deploy'), passos.length - 1); assert.doesNotMatch(passos.join(' '), /;|\|\|/);
});
test('todo teste nasce na pasta pessoal de mentira, e toda prova limpa o que abriu', () => {
  assert.deepEqual(lista('testes', /\.test\.mjs$/).filter((a) => ler(a).match(/^import .*$/m)?.[0] !== "import './casa.mjs';"), [], 'o primeiro import é ./casa.mjs');
  assert.deepEqual(lista('tools', /^(provar|medir).*\.mjs$/).filter((a) => /mkdtemp|spawn\(/.test(ler(a)) && !/from '\.\/janela-de-prova\.mjs'|import '\.\/limpeza\.mjs'/.test(ler(a))), []);
  assert.notEqual(os.homedir(), os.userInfo().homedir); assert.ok(os.tmpdir().startsWith(path.dirname(os.homedir())));
});
test('interrompido no meio, não deixa pasta nem processo', async () => {
  const { spawn } = await import('node:child_process'), { existsSync } = await import('node:fs'), limpeza = new URL('../tools/limpeza.mjs', import.meta.url);
  const p = spawn(process.execPath, ['--input-type=module', '-e', `const { base } = await import(${JSON.stringify(limpeza.href)}); const { spawn } = await import('node:child_process'); const f = spawn('sleep', ['60'], { detached: true, stdio: 'ignore' }); f.unref(); console.log(base + ' ' + f.pid); setInterval(() => {}, 1000)`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const [base, filho] = String(await new Promise((ok) => p.stdout.once('data', ok))).trim().split(' '), vivo = () => { try { return !/^\d+ \(.*\) Z/s.test(readFileSync(`/proc/${filho}/stat`, 'utf8')); } catch { return false; } };
  assert.ok(existsSync(base) && vivo()); p.kill('SIGTERM'); assert.equal(await new Promise((ok) => p.once('exit', ok)), 143); assert.ok(!existsSync(base)); assert.ok(!vivo(), 'o filho solto ficou');
});
