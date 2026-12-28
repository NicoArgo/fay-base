// O trabalho e a memória entre dois computadores: aqui, duas pastas e um "GitHub" local. Git de verdade, sem rede.
import './casa.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-git-')), la = path.join(dir, 'github');
Object.assign(process.env, { FAY_DIR: path.join(dir, 'fay'), FAY_REMOTOS_DE_TESTE: la, GIT_CONFIG_GLOBAL: path.join(dir, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1' });
mkdirSync(process.env.FAY_DIR, { recursive: true });
const soMeu = (d) => writeFileSync(path.join(d, 'dono.json'), JSON.stringify({ nome: 'Ana', github: 'ana', respondeu: true })); soMeu(process.env.FAY_DIR);
writeFileSync(path.join(process.env.FAY_DIR, 'sincronia.json'), JSON.stringify({ publicam: ['loja'] }));
writeFileSync(process.env.GIT_CONFIG_GLOBAL, '[user]\nname = Teste\nemail = teste@exemplo.invalid\n[init]\ndefaultBranch = main\n');
const { Memorias, chaveDaMemoria, classificar, doRemoto, enviar, publica, puxar } = await import('../nucleo/sincronia.mjs'), { temSegredo } = await import('../nucleo/segredos.mjs');
after(() => rmSync(dir, { recursive: true, force: true }));
const git = (p, ...a) => execFileSync('git', ['-C', p, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const por = (p, f, t) => { mkdirSync(path.dirname(path.join(p, f)), { recursive: true }); writeFileSync(path.join(p, f), t); };
const commit = (p, f, t) => { por(p, f, t); git(p, 'add', f); git(p, 'commit', '-qm', f); };
/** O mesmo repositório nos dois computadores, em pastas de nomes diferentes. */
function dupla(nome) {
  const remoto = path.join(la, nome + '.git'); mkdirSync(remoto, { recursive: true }); git(remoto, 'init', '-q', '--bare');
  const a = path.join(dir, 'pop', 'Área de trabalho', nome + ' a'), b = path.join(dir, 'zorin', nome);
  for (const p of [a, b]) mkdirSync(path.dirname(p), { recursive: true });
  git(dir, 'clone', '-q', remoto, a); commit(a, 'um.txt', '1'); git(a, 'push', '-qu', 'origin', 'main'); git(dir, 'clone', '-q', remoto, b);
  return { a, b, remoto };
}

test('o que se termina num computador aparece ao abrir no outro', async () => {
  const { a, b } = dupla('ida');
  assert.equal(await puxar(b), null); assert.equal(await enviar(a), null, 'nada a dizer');
  commit(a, 'novo.txt', 'feito'); assert.equal(await enviar(a), 'Enviei 1 commit.');
  assert.equal(await puxar(b), 'Puxei 1 novidade do outro computador.'); assert.equal(readFileSync(path.join(b, 'novo.txt'), 'utf8'), 'feito');
  commit(b, 'volta.txt', 'x'); await enviar(b); await puxar(a); assert.ok(existsSync(path.join(a, 'volta.txt')), 'e na volta');
});
test('arquivo sem commit não é guardado, nem perdido, nem atropelado', async () => {
  const { a, b } = dupla('solto');
  por(a, 'rascunho.txt', 'meu'); assert.equal(await enviar(a), '1 arquivo sem commit: o outro computador ainda não vê.'); assert.equal(git(a, 'log', '--oneline').split('\n').length, 1);
  commit(b, 'um.txt', '2'); await enviar(b); writeFileSync(path.join(a, 'um.txt'), 'mexido');
  assert.match(await puxar(a), /^Há 1 novidade.*arquivo mexido/); assert.equal(readFileSync(path.join(a, 'um.txt'), 'utf8'), 'mexido');
  git(a, 'checkout', '-q', 'um.txt'); assert.match(await puxar(a, { ocupado: () => true }), /outro terminal está trabalhando/); assert.equal(await puxar(a), 'Puxei 1 novidade do outro computador.'); assert.equal(readFileSync(path.join(a, 'rascunho.txt'), 'utf8'), 'meu');
});
test('andou nos dois: avisa, não junta e não força', async () => {
  const { a, b, remoto } = dupla('dois'); commit(a, 'a.txt', 'a'); commit(b, 'b.txt', 'b'); await enviar(a); const antes = git(remoto, 'rev-parse', 'main'), meu = git(b, 'rev-parse', 'HEAD');
  assert.match(await enviar(b), /O outro computador enviou antes/); assert.match(await puxar(b), /andou nos dois computadores \(1 daqui, 1 de lá\)/);
  assert.equal(git(remoto, 'rev-parse', 'main'), antes); assert.equal(git(b, 'rev-parse', 'HEAD'), meu);
});
test('onde enviar publica, ela não envia; e repositório de outra pessoa não é tocado', async () => {
  const { a, remoto } = dupla('loja'), antes = git(remoto, 'rev-parse', 'main'); commit(a, 'x.txt', 'x');
  assert.match(await enviar(a), /enviar publica, então fica com você/); assert.equal(git(remoto, 'rev-parse', 'main'), antes);
  const f = dupla('com-fluxo'); por(f.a, '.github/workflows/no-ar.yml', 'on:\n  push:\n    branches: [main]\njobs:\n  d:\n    steps:\n      - run: npx wrangler deploy\n'); assert.equal(publica({ raiz: f.a, nome: 'com-fluxo' }), true);
  por(f.a, '.github/workflows/no-ar.yml', 'on:\n  push:\njobs:\n  t:\n    steps:\n      - run: npm test\n'); assert.equal(publica({ raiz: f.a, nome: 'com-fluxo' }), false);
  git(a, 'remote', 'set-url', 'origin', 'https://github.com/barbara/x.git'); assert.equal(await enviar(a), null); assert.equal(await puxar(a), null);
  assert.deepEqual(doRemoto('git@github.com:ana/fay.git'), { dono: 'ana', nome: 'fay' }); assert.deepEqual(doRemoto('https://github.com/ana/fay'), { dono: 'ana', nome: 'fay' }); assert.equal(doRemoto('https://github.com.mau.example/ana/fay'), null);
});
test('projeto com Cloudflare não sai sozinho até o dono dizer; ele diz uma vez', async () => {
  const { a, remoto } = dupla('na-duvida'), la0 = git(remoto, 'rev-parse', 'main'); commit(a, 'ponto/wrangler.jsonc', '{}');
  assert.match(await enviar(a), /Enviar publica\?$/); assert.equal(git(remoto, 'rev-parse', 'main'), la0);
  await classificar(a, true); assert.match(await enviar(a), /fica com você/); assert.equal(git(remoto, 'rev-parse', 'main'), la0);
  await classificar(a, false); assert.equal(await enviar(a), 'Enviei 1 commit.'); assert.equal(git(remoto, 'rev-parse', 'main'), git(a, 'rev-parse', 'HEAD'));
});
test('quem começou a trabalhar enquanto o GitHub respondia não tem os arquivos trocados', async () => {
  const { a, b } = dupla('no-meio'); commit(b, 'novo.txt', 'x'); await enviar(b); let perguntas = 0;
  assert.match(await puxar(a, { ocupado: () => { perguntas++; return existsSync(path.join(a, '.git/FETCH_HEAD')); } }), /outro terminal está trabalhando/); assert.equal(perguntas, 1); assert.ok(!existsSync(path.join(a, 'novo.txt')));
});
test('a memória gravada num computador é lida no outro, mesmo com o projeto em outra pasta', async () => {
  const { a, b } = dupla('jardim'), remoto = path.join(la, 'claude-memorias.git'); mkdirSync(remoto); git(remoto, 'init', '-q', '--bare');
  const pop = new Memorias(path.join(dir, 'm-pop')), zorin = new Memorias(path.join(dir, 'm-zorin')); assert.equal(await pop.de(a), null, 'desligada, o Claude segue como sempre'); assert.equal(await pop.sincronizar(), null);
  git(dir, 'clone', '-q', remoto, pop.pasta); por(pop.pasta, '.gitattributes', '*.md merge=union\n'); git(pop.pasta, 'add', '.gitattributes');
  const pa = await pop.de(a); assert.equal(path.basename(pa), 'jardim'); assert.equal(await chaveDaMemoria(b), 'jardim'); assert.equal(await chaveDaMemoria(os.homedir()), 'pasta-pessoal');
  por(pa, 'MEMORY.md', '- [Um](um.md)\n'); por(pa, 'um.md', 'jabuticaba'); assert.equal(await pop.sincronizar(), null);
  git(dir, 'clone', '-q', remoto, zorin.pasta); const pb = await zorin.de(b); assert.equal(readFileSync(path.join(pb, 'um.md'), 'utf8'), 'jabuticaba');
  // Os dois escrevem no índice sem se ver: ficam as duas linhas.
  por(pa, 'MEMORY.md', '- [Um](um.md)\n- [Pop](pop.md)\n'); por(pb, 'MEMORY.md', '- [Um](um.md)\n- [Zorin](zorin.md)\n'); assert.equal(await pop.sincronizar(), null); assert.equal(await zorin.sincronizar(), null); assert.equal(await pop.sincronizar(), null);
  for (const p of [pa, pb]) assert.deepEqual(readFileSync(path.join(p, 'MEMORY.md'), 'utf8').trim().split('\n').sort(), ['- [Pop](pop.md)', '- [Um](um.md)', '- [Zorin](zorin.md)']);
  rmSync(path.join(pa, 'um.md')); await pop.sincronizar(); await zorin.sincronizar(); assert.ok(!existsSync(path.join(pb, 'um.md')), 'apagar também atravessa');
  por(pa, 'painel.md', 'Senha do painel: `abacaxi42`'); assert.match(await pop.sincronizar(), /1 memória parece ter senha.*painel/); assert.equal(git(remoto, 'log', '--all', '--oneline', '--', 'jardim/painel.md'), '', 'nem no histórico');
});
test('nota retida por parecer senha não para a sincronia: junta a mudança do outro, e a senha fica só aqui', async () => {
  const { a, b } = dupla('retida'), remoto = path.join(la, 'retida-memorias.git'); mkdirSync(remoto); git(remoto, 'init', '-q', '--bare'); const pop = new Memorias(path.join(dir, 'r-pop')), zorin = new Memorias(path.join(dir, 'r-zorin'));
  git(dir, 'clone', '-q', remoto, pop.pasta); const pa = await pop.de(a); por(pa, 'painel.md', 'um\ndois\ntres\nquatro\ncinco\n'); por(pa, 'some.md', 'x\n'); assert.equal(await pop.sincronizar(), null); git(dir, 'clone', '-q', remoto, zorin.pasta); const pb = await zorin.de(b), ler = (p, f) => readFileSync(path.join(p, f), 'utf8');
  const SENHA = 'Senha do painel: `abacaxi42`\n'; por(pa, 'painel.md', SENHA + 'um\ndois\ntres\nquatro\ncinco\n'); por(pa, 'nova.md', SENHA); por(pa, 'some.md', 'x\n' + SENHA); por(pa, 'outra.md', 'de lá para cá\n');
  por(pb, 'painel.md', 'um\ndois\ntres\nquatro\nCINCO\n'); por(pb, 'nova.md', 'nova do zorin\n'); rmSync(path.join(pb, 'some.md')); assert.equal(await zorin.sincronizar(), null);
  for (let i = 0; i < 2; i++) assert.match(await pop.sincronizar(), /3 memórias parecem ter senha/);
  assert.equal(ler(pa, 'painel.md'), SENHA + 'um\ndois\ntres\nquatro\nCINCO\n', 'as duas mudanças'); assert.match(ler(pa, 'nova.md'), /abacaxi42[^]*nova do zorin|nova do zorin[^]*abacaxi42/); assert.match(ler(pa, 'some.md'), /abacaxi42/, 'apagada lá, a daqui fica');
  assert.equal(await zorin.sincronizar(), null); assert.equal(ler(pb, 'outra.md'), 'de lá para cá\n', 'o resto viajou'); assert.ok(!git(remoto, 'log', '-p', '--all').includes('abacaxi42'), 'nem no histórico'); assert.equal(pop.seguidas, 0);
  // Caiu no meio da troca: o texto dele está no cofre, e a volta seguinte o devolve.
  const inteira = ler(pa, 'painel.md'), chave = path.relative(pop.pasta, path.join(pa, 'painel.md')); git(pop.pasta, 'checkout', '-q', '--', chave); writeFileSync(path.join(pop.pasta, '.git/fay-presas.json'), JSON.stringify({ [chave]: { texto: inteira, base: ler(pa, 'painel.md') } }));
  await pop.sincronizar(); assert.equal(ler(pa, 'painel.md'), inteira); assert.ok(!existsSync(path.join(pop.pasta, '.git/fay-presas.json')));
  git(pop.pasta, 'remote', 'set-url', 'origin', path.join(la, 'nao-existe.git')); for (let i = 1; i <= 3; i++) { assert.match(await pop.sincronizar(), /não foram ao GitHub/); assert.equal(pop.seguidas, i); }
});
const parDeMemorias = (nome) => {
  const { a, b } = dupla(nome), remoto = path.join(la, nome + '-memorias.git'); mkdirSync(remoto); git(remoto, 'init', '-q', '--bare');
  git(dir, 'clone', '-q', remoto, a + '-semente'); commit(a + '-semente', 'MEMORY.md', '\n'); git(a + '-semente', 'push', '-qu', 'origin', 'main'); // história comum, como na vida real
  const [zorin, pop] = [a, b].map((x) => { const m = new Memorias(x + '-memorias'); execFileSync('git', ['clone', '-q', remoto, m.pasta], { stdio: 'ignore' }); return m; });
  return { zorin, pop, ler: (m, f) => readFileSync(path.join(m.pasta, f), 'utf8') };
};
test('nota apagada num computador e editada no outro: fica a editada nos dois, e a sincronia segue (vistoria de 25/12/2026, M6)', async () => {
  const { zorin, pop, ler } = parDeMemorias('apagada');
  por(zorin.pasta, 'p/ideia.md', 'um\n'); por(zorin.pasta, 'p/outra.md', 'um\n'); assert.equal(await zorin.sincronizar(), null); assert.equal(await pop.sincronizar(), null);
  // Dos dois jeitos: apagada lá e editada aqui, e o contrário.
  rmSync(path.join(zorin.pasta, 'p/ideia.md')); por(zorin.pasta, 'p/outra.md', 'um\ndois\n'); por(pop.pasta, 'p/ideia.md', 'um\nmais\n'); rmSync(path.join(pop.pasta, 'p/outra.md'));
  assert.equal(await zorin.sincronizar(), null); assert.equal(await pop.sincronizar(), null); assert.equal(await zorin.sincronizar(), null); assert.equal(pop.seguidas, 0);
  for (const m of [zorin, pop]) { assert.equal(ler(m, 'p/ideia.md'), 'um\nmais\n'); assert.equal(ler(m, 'p/outra.md'), 'um\ndois\n'); assert.equal(git(m.pasta, 'status', '--porcelain'), ''); }
  rmSync(path.join(zorin.pasta, 'p/ideia.md')); await zorin.sincronizar(); await pop.sincronizar(); assert.ok(!existsSync(path.join(pop.pasta, 'p/ideia.md')), 'apagada sem ninguém ter mexido continua saindo');
});
test('nota que o Git não sabe juntar fica nos dois lados, lado a lado, com senha ou sem (B5)', async () => {
  const { zorin, pop, ler } = parDeMemorias('nula');
  por(zorin.pasta, 'p/n.md', 'um\0\n'); por(zorin.pasta, 'p/s.md', 'um\0\n'); await zorin.sincronizar(); await pop.sincronizar();
  por(zorin.pasta, 'p/n.md', 'zorin\0\n'); por(zorin.pasta, 'p/s.md', 'zorin\0\n'); por(pop.pasta, 'p/n.md', 'pop\0\n'); por(pop.pasta, 'p/s.md', 'pop\0 a senha é "abacaxi42"\n');
  assert.equal(await zorin.sincronizar(), null);
  assert.match(await pop.sincronizar(), /ter senha escrita.*juntar n, s: ficaram as duas versões/); assert.doesNotMatch(await pop.sincronizar(), /duas versões/, 'diz uma vez'); assert.equal(pop.seguidas, 0);
  assert.equal(await zorin.sincronizar(), null);
  for (const m of [zorin, pop]) { assert.equal(ler(m, 'p/n.md'), 'zorin\0\n'); assert.equal(ler(m, 'p/n-outra-versao.md'), 'pop\0\n'); }
  assert.equal(ler(pop, 'p/s.md'), 'zorin\0\n'); assert.match(ler(pop, 'p/s-outra-versao.md'), /abacaxi42/, 'a daqui não se perde');
  assert.ok(!existsSync(path.join(zorin.pasta, 'p/s-outra-versao.md')), 'e a senha não viaja');
});
test('trava que a queda de luz deixou no Git sai depois de 10 min; a recente é de quem está trabalhando (B6)', async () => {
  const { zorin } = parDeMemorias('travada'); por(zorin.pasta, 'p/a.md', 'um\n'); await zorin.sincronizar();
  const travas = ['.git/index.lock', '.git/refs/heads/' + git(zorin.pasta, 'branch', '--show-current') + '.lock'].map((f) => path.join(zorin.pasta, f)), velha = new Date(Date.now() - 11 * 60e3);
  for (const f of travas) writeFileSync(f, ''); por(zorin.pasta, 'p/a.md', 'dois\n');
  assert.match(await zorin.sincronizar(), /não foram ao GitHub/); assert.ok(travas.every(existsSync));
  for (const f of travas) utimesSync(f, velha, velha); assert.equal(await zorin.sincronizar(), null); assert.ok(!travas.some(existsSync));
});
test('senha é barrada, e nome de campo não', () => {
  for (const s of ["const ACCESS_PW = 'abacaxis99!'", 'senha é "Jaca2026"', 'ghp_' + 'a1'.repeat(18), '-----BEGIN PRIVATE KEY-----', 'covilbot_' + 'a1'.repeat(12)]) assert.ok(temSegredo(s), s);
  for (const s of ['chave única: `abc1d2efg_3_hi4j5`', 'o token mora em `~/.config/x/token`', '[senha](senha-adm-pendente-de-troca.md)', 'commit 0123456789abcdef0123456789abcdef01234567']) assert.ok(!temSegredo(s), s);
});
test('a primeira ligação leva as memórias daqui, junta as repetidas e deixa a senha para trás', () => {
  const casa = path.join(dir, 'casa'), remoto = path.join(la, 'primeira.git'), claude = path.join(casa, '.claude'), fay = path.join(dir, 'fay-1'); mkdirSync(remoto); git(remoto, 'init', '-q', '--bare'); mkdirSync(fay); soMeu(fay);
  const atual = path.join(casa, 'Projetos/horta'); mkdirSync(atual, { recursive: true }); git(atual, 'init', '-q'); git(atual, 'remote', 'add', 'origin', 'https://github.com/ana/horta-nova.git');
  const pasta = (n, cwd, notas) => { por(claude, `projects/${n}/s.jsonl`, JSON.stringify({ cwd }) + '\n'); for (const [f, t] of Object.entries(notas)) por(claude, `projects/${n}/memory/${f}`, t); };
  pasta('-velha-horta', path.join(casa, 'antigo/horta'), { 'MEMORY.md': '- [A](a.md)\n', 'a.md': 'velha' }); execFileSync('touch', ['-d', '2020-01-01', path.join(claude, 'projects/-velha-horta/memory/a.md')]);
  pasta('-nova-horta', atual, { 'MEMORY.md': '- [B](b.md)\n', 'a.md': 'nova', 'b.md': 'b', 'c.md': "ACCESS_PW = 'abacaxis99!'" });
  const rodar = () => execFileSync('node', [fileURLToPath(new URL('../tools/memorias.mjs', import.meta.url)), 'ligar'], { encoding: 'utf8', env: { ...process.env, HOME: casa, CLAUDE_CONFIG_DIR: claude, FAY_DIR: fay, FAY_REMOTO_MEMORIAS: remoto } });
  assert.match(rodar(), /parece ter senha.*c\.md[\s\S]*em dia/); rodar();
  const v = (f) => git(remoto, 'show', 'main:' + f); assert.equal(v('horta-nova/a.md'), 'nova'); assert.deepEqual(v('horta-nova/MEMORY.md').split('\n').sort(), ['- [A](a.md)', '- [B](b.md)']);
  const tudo = git(remoto, 'ls-tree', '-r', '--name-only', 'main').split('\n'); assert.ok(!tudo.includes('horta-nova/c.md')); assert.equal(tudo.filter((f) => f.startsWith('antigas/')).length, 1); assert.equal(readFileSync(path.join(claude, 'projects/-velha-horta/memory/a.md'), 'utf8'), 'velha', 'a original fica');
});
