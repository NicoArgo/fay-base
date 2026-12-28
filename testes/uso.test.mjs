// Cota e consumo: o que se lê, o que se mostra e quando se avisa. Sem rede e sem a conta do dono.
import './casa.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-')), aqui = (n) => fileURLToPath(new URL(n, import.meta.url));
Object.assign(process.env, { FAY_DIR: dir, CLAUDE_CONFIG_DIR: path.join(dir, 'claude'), FAY_AGY: aqui('./agy-falso.sh'), FAY_OPENCODE_BANCO: path.join(dir, 'nao-existe.db') });
const { Uso, avisosDeCota, daLinha, discosDe, juntarCotas, linhaDeEstado, maquina, valendo } = await import('../nucleo/uso.mjs');
const { nomeDoModelo } = await import('../nucleo/consumo.mjs');
after(() => rmSync(dir, { recursive: true, force: true }));
const linha = (cinco, volta = 2e9) => ({ model: { display_name: 'Opus 5.6' }, context_window: { used_percentage: 9.4 }, rate_limits: { five_hour: { used_percentage: cinco, resets_at: volta } } });

test('a linha de estado vira cota, e o que falta não vira zero', () => {
  assert.deepEqual(daLinha(linha(16)), { cotas: [{ grupo: '', nome: '5 horas', usado: 16, volta: 2e12 }], conversa: { modelo: 'Opus 5.6', cheio: 9 } });
  assert.deepEqual(daLinha({}), { cotas: [], conversa: { modelo: null, cheio: null } });
  assert.equal(valendo([{ usado: 80, volta: 1000 }], 2000)[0].usado, null, 'janela vencida não mostra número velho');
});
test('sessão parada com número velho não baixa a cota', () => {
  const c = (usado, volta) => ({ grupo: '', nome: '5 horas', usado, volta });
  assert.equal(juntarCotas([c(40, 10)], [c(16, 10)])[0].usado, 40); assert.equal(juntarCotas([c(40, 10)], [c(41, 10)])[0].usado, 41);
  assert.equal(juntarCotas([c(90, 10)], [c(2, 20)])[0].usado, 2, 'renovou'); assert.equal(juntarCotas([c(2, 20)], [c(90, 10)])[0].usado, 2, 'atrasada');
});
test('avisa uma vez por degrau, e de novo na janela seguinte', () => {
  const a = (usado, volta = 9e12) => [{ id: 'claude', nome: 'Claude', cotas: [{ grupo: '', nome: 'Semana', usado, volta }] }], dados = {};
  const avisa = (x) => avisosDeCota(x, dados).map(([k, t]) => { dados[k] = 1; return t; });
  assert.deepEqual(avisa(a(69)), []); assert.deepEqual(avisa(a(71)), ['Claude: 71% da cota da semana já foi.']); assert.deepEqual(avisa(a(75)), []);
  assert.equal(avisa(a(93)).length, 1); assert.deepEqual(avisa(a(95)), []); assert.equal(avisa(a(72, 9.1e12)).length, 1);
});
test('consumo por modelo: sem repetir resposta, e só o que cresceu na segunda volta', async () => {
  const p = path.join(dir, 'claude/projects/-x'); mkdirSync(p, { recursive: true });
  const r = (id, modelo, escrito, quando = Date.now()) => JSON.stringify({ type: 'assistant', timestamp: new Date(quando).toISOString(), message: { id, model: modelo, usage: { input_tokens: 1, cache_creation_input_tokens: 2, cache_read_input_tokens: 5, output_tokens: escrito } } }) + '\n';
  writeFileSync(path.join(p, 'a.jsonl'), r('1', 'claude-opus-5-6', 1) + r('1', 'claude-opus-5-6', 30) + r('2', 'claude-haiku-5-5', 4) + r('velha', 'claude-opus-5-6', 999, Date.now() - 9 * 86400e3) + r('3', '<synthetic>', 7) + '{"type":"assis');
  writeFileSync(path.join(p, 'copia.jsonl'), r('1', 'claude-opus-5-6', 30));
  const roda = () => JSON.parse(execFileSync(process.execPath, ['--no-warnings', aqui('../nucleo/consumo.mjs')], { env: process.env, stdio: ['ignore', 'pipe', 'ignore'] }));
  const um = roda(); assert.deepEqual(um.claude.map((x) => [x.nome, x.respostas, x.escrito, x.novo]), [['Opus 5.6', 1, 30, 3], ['Haiku 5.5', 1, 4, 3]]); assert.equal(um.opencode, null, 'sem banco é "não sei", não zero');
  writeFileSync(path.join(p, 'a.jsonl'), r('1', 'claude-opus-5-6', 30) + r('2', 'claude-haiku-5-5', 4)); appendFileSync(path.join(p, 'copia.jsonl'), r('4', 'claude-opus-5-6', 10));
  assert.deepEqual(roda().claude.map((x) => x.escrito), [40, 4]);
  assert.equal(nomeDoModelo('claude-sonnet-4-5-20250929'), 'Sonnet 4.5'); assert.equal(nomeDoModelo('opencode/big-pickle'), 'big-pickle');
});
test('as fichas juntas: Antigravity pelo comando, Claude pela linha, e o aviso sai', async () => {
  const saiu = []; const u = new Uso({ avisar: (d, avisos) => saiu.push(...avisos), env: () => process.env });
  await u.ler(); u.linha(linha(91));
  const [claude, agy, open] = u.dados;
  assert.equal(claude.cotas[0].usado, 91); assert.equal(open.semCota, true); assert.equal(agy.erro, null);
  assert.deepEqual(agy.cotas.map((c) => [c.grupo, c.nome, c.usado]), [['Gemini', '5 horas', 40], ['Gemini', 'Semana', 75], ['Claude e GPT', '5 horas', 0], ['Claude e GPT', 'Semana', 0]]);
  assert.deepEqual(saiu, ['Antigravity, Gemini: 75% da cota da semana já foi.', 'Claude: 91% da cota de 5 horas já foi.']);
  assert.equal(new Uso({ avisar() {}, env: () => process.env }).dados[0].cotas[0].usado, 91, 'fica guardado');
});
test('os discos: um por aparelho, nome com espaço e acento, sem partida nem pacote; e a medida bate com o df', async () => {
  const montados = Buffer.from(['/dev/nvme0n1p2 / ext4 rw 0 0', '/dev/nvme0n1p1 /boot/efi vfat rw 0 0', '/dev/sda1 /media/ana/Área\\040de\\040jogos fuseblk rw 0 0', '/dev/sda1 /home/ana/jogos fuseblk rw 0 0', '/dev/loop3 /snap/core/1 squashfs ro 0 0', 'tmpfs /tmp tmpfs rw 0 0', '/dev/sdc1 /recovery vfat rw 0 0', ''].join('\n')).toString('latin1');
  assert.deepEqual(discosDe(montados), [{ nome: 'Sistema', onde: '/' }, { nome: 'Área de jogos', onde: '/media/ana/Área de jogos' }]);
  const m = await maquina(); assert.ok(m.memoria.usado > 0 && m.memoria.usado < m.memoria.total);
  const [usado, livre] = execFileSync('df', ['-BM', '--output=used,avail', '/'], { encoding: 'utf8' }).split('\n')[1].match(/\d+/g).map(Number), d = m.discos.find((x) => x.onde === '/');
  if (d) { assert.ok(Math.abs(d.usado - usado) < 200, `${d.usado} x ${usado}`); assert.ok(Math.abs(d.livre - livre) < 200, `${d.livre} x ${livre}`); }
});
test('a linha de estado do dono continua aparecendo, e a FAY recebe o mesmo dado', async () => {
  const meu = path.join(dir, 'da-fay.json'), avisa = `cat > '${meu}' || true`, dado = JSON.stringify({ a: "coração 'x' $HOME \\n %s" });
  assert.deepEqual(linhaDeEstado(avisa, undefined), { type: 'command', command: avisa });
  const { command, padding } = linhaDeEstado(avisa, { type: 'command', padding: 0, command: 'printf "dele: "; cat # nota' }); assert.equal(padding, 0);
  for (const sh of ['/bin/sh', '/bin/bash']) {
    rmSync(meu, { force: true }); assert.equal(execFileSync(sh, ['-c', command], { input: dado, encoding: 'utf8' }), 'dele: ' + dado);
    for (let i = 0; i < 40 && !(existsSync(meu) && readFileSync(meu, 'utf8') === dado); i++) await new Promise((ok) => setTimeout(ok, 25));
    assert.equal(readFileSync(meu, 'utf8'), dado, sh);
  }
});
