// O convidado de ponta a ponta, com o núcleo, o bwrap e os soquetes de verdade, e um Claude de mentira que tenta sair da caixa.
import './casa.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-convidado-')), pasta = path.join(dir, 'raiz/jogo'), outra = path.join(dir, 'raiz/segredo');
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
for (const p of [pasta, outra]) { mkdirSync(p, { recursive: true }); git('init', '-q', '-b', 'main', p); writeFileSync(path.join(p, 'a.txt'), 'DO-DONO'); git('-C', p, 'add', 'a.txt'); git('-C', p, '-c', 'user.name=d', '-c', 'user.email=d@d', 'commit', '-qm', 'um'); }
writeFileSync(path.join(pasta, 'solto.txt'), 'não commitado');
// O que o convidado não pode levar: um segredo já tirado do projeto e um ramo que ninguém mostrou a ele.
const noJogo = (texto, ...a) => { writeFileSync(path.join(pasta, 'b.txt'), texto); git('-C', pasta, 'add', 'b.txt'); git('-C', pasta, '-c', 'user.name=d', '-c', 'user.email=d@d', 'commit', '-qm', a[0]); };
mkdirSync(path.join(pasta, 'node_modules/.cache/wrangler'), { recursive: true }); mkdirSync(path.join(pasta, 'node_modules/peca')); writeFileSync(path.join(pasta, 'node_modules/.cache/wrangler/conta.json'), 'CONTA-DO-DONO'); writeFileSync(path.join(pasta, 'node_modules/peca/x.js'), '1');
noJogo('SEGREDO-ANTIGO', 'com segredo'); noJogo('limpo', 'sem segredo'); git('-C', pasta, 'switch', '-qc', 'particular'); noJogo('SEGREDO-DO-RAMO', 'particular'); git('-C', pasta, 'tag', 'marca'); git('-C', pasta, 'switch', '-q', 'main');
Object.assign(process.env, { FAY_DIR: dir, FAY_RAIZES: path.join(dir, 'raiz'), CLAUDE_CONFIG_DIR: path.join(dir, 'claude'), FAY_CLAUDE: fileURLToPath(new URL('./claude-falso.sh', import.meta.url)), FAY_OPENCODE: '/nao-existe', FAY_AGY: '/nao-existe', FAY_PYTHON_VOZ: '/nao-existe', FAY_PYTHON_PROPRIA: '/nao-existe', SEGREDO_DO_DONO: 'vazou', FAY_TETO_CONVIDADO: '20000', FAY_VIGIA_ESPACO: '300' });
const { conectar } = await import('../nucleo/cliente.mjs'), { lerDeDentro, podeSair } = await import('../nucleo/convidado.mjs');
const c = await conectar(), espere = async (f, oque) => { for (let i = 0; i < 120; i++) { const r = await f(); if (r) return r; await new Promise((ok) => setTimeout(ok, 50)); } assert.fail('não chegou: ' + oque); };
const ver = async (id) => (await c.pedir('estado')).terminais.find((t) => t.id === id), noEstado = (id, ...e) => espere(async () => { const t = await ver(id); return e.includes(t?.estado) && t; }, e.join());
after(async () => { try { await c.pedir('encerrar'); } catch { /* já caiu */ } await new Promise((ok) => setTimeout(ok, 500)); rmSync(dir, { recursive: true, force: true }); });
let g, t;
/** As caixas deste teste que seguem de pé. */
const caixas = () => readdirSync('/proc').filter((p) => /^\d+$/.test(p)).filter((p) => { try { return /bwrap\0/.test(readFileSync(`/proc/${p}/cmdline`, 'utf8').slice(0, 40)) && readFileSync(`/proc/${p}/cmdline`, 'utf8').includes(dir + '/'); } catch { return false; } }).length;
/** Roda um comando lá dentro e devolve o que ele escreveu. */
const dentro = async (comando) => {
  await c.pedir('tamanho', { t, cols: 300, rows: 60 }); await c.pedir('escrever', { t, d: 'caixa clear; ' + comando + '\r' });
  await noEstado(t, 'trabalhando', 'terminou'); await noEstado(t, 'terminou'); const f = (await c.pedir('ligar', { t })).foto; await c.pedir('visto', { t }); await noEstado(t, 'pronto'); return f;
};

test('saída só para o Claude e o npm, e só por HTTPS', () => {
  for (const d of ['api.anthropic.com:443', 'claude.ai:443', 'platform.claude.com:443', 'registry.npmjs.org:443']) assert.ok(podeSair(d), d);
  for (const d of ['api.anthropic.com:22', 'anthropic.com.mau.net:443', 'xanthropic.com:443', '192.168.0.1:443', 'localhost:443', '127.0.0.1:443', 'github.com:443', '', undefined]) assert.ok(!podeSair(d), String(d));
});
test('arquivo dele se lê sem seguir atalho para fora, no nome ou numa pasta do caminho', () => {
  const r = path.join(dir, 'ler'); mkdirSync(path.join(r, 'sub'), { recursive: true }); writeFileSync(path.join(r, 'sub/bom'), 'bom'); symlinkSync(path.join(outra, 'a.txt'), path.join(r, 'atalho')); symlinkSync(outra, path.join(r, 'pasta'));
  assert.equal(String(lerDeDentro(r, 'sub/bom')), 'bom'); assert.equal(String(lerDeDentro(r, 'sub/bom', { max: 2, doFim: true })), 'om');
  for (const x of ['atalho', 'pasta/a.txt', '../raiz/segredo/a.txt', 'sub']) assert.throws(() => lerDeDentro(r, x), undefined, x);
});
test('o convite faz uma cópia num ramo, sem remoto, sem o que não foi commitado, e só de projeto com Git da lista', async () => {
  await assert.rejects(c.pedir('prepararConvidado', { nome: 'Ana', pasta: '/etc' }), /projeto da lista/); await assert.rejects(c.pedir('prepararConvidado', { nome: ' ', pasta }), /nome/);
  g = await c.pedir('prepararConvidado', { nome: 'Ana', pasta }); assert.equal(g.id, 'ana-jogo');
  const f = JSON.parse(readFileSync(path.join(dir, 'convidados', g.id, 'ficha.json'))); assert.equal(git('-C', f.copia, 'branch', '--show-current'), 'ana'); assert.equal(git('-C', f.copia, 'remote'), ''); assert.ok(!existsSync(path.join(f.copia, 'solto.txt')));
  const tudo = execFileSync('git', ['-C', f.copia, 'cat-file', '--batch-all-objects', '--batch'], { encoding: 'latin1' }); assert.match(tudo, /limpo/); assert.doesNotMatch(tudo, /SEGREDO/, 'nem ramo nem histórico');
  assert.ok(existsSync(path.join(f.copia, 'node_modules/peca/x.js'))); assert.ok(!existsSync(path.join(f.copia, 'node_modules/.cache')), 'o cache das ferramentas pode ter a conta do dono');
  assert.equal((await c.pedir('prepararConvidado', { nome: 'ana', pasta })).id, g.id, 'convidar de novo reaproveita a cópia');
});
test('sem entrar na conta dele não abre; código errado é recusado, e o certo vale', async () => {
  await assert.rejects(c.pedir('abrirConvidado', { convidado: g.id }), /conta do Claude/); await assert.rejects(c.pedir('abrirConvidado', { convidado: '../x' }), /desconhecido/);
  await assert.rejects(c.pedir('abrir', { pasta, tipo: 'convidado' }), /desconhecido/, 'pela porta comum, não');
  assert.equal((await c.pedir('entrarConvidado', { convidado: g.id })).endereco, 'https://claude.ai/oauth/authorize?teste');
  await assert.rejects(c.pedir('codigoConvidado', { convidado: g.id, codigo: 'codigo-errado' }), /não aceitou/); await assert.rejects(c.pedir('codigoConvidado', { convidado: g.id, codigo: 'codigo-certo' }), /venceu/);
  await c.pedir('entrarConvidado', { convidado: g.id }); await c.pedir('codigoConvidado', { convidado: g.id, codigo: 'codigo-certo' }); assert.equal((await c.pedir('convidado', { convidado: g.id })).entrou, true);
});
test('abre, conta o estado pelos ganchos dele e aceita recado; o terceiro terminal não cabe', async () => {
  const antes = await c.pedir('abrir', { pasta: outra }); await noEstado(antes.id, 'pronto'); // o terminal do dono que já estava aberto
  t = (await c.pedir('abrirConvidado', { convidado: g.id })).id; await noEstado(t, 'pronto'); await c.pedir('fechar', { t: antes.id });
  await c.pedir('recado', { t, texto: 'pinta de azul' }); assert.equal((await noEstado(t, 'terminou')).motivo, 'Feito, conferido e no ar.'); await c.pedir('visto', { t });
  const b = (await c.pedir('abrirConvidado', { convidado: g.id })).id; await assert.rejects(c.pedir('abrirConvidado', { convidado: g.id }), /Cabem 2/); await c.pedir('fechar', { t: b });
  await assert.rejects(c.pedir('prepararParceria', { t, modo: 'revisar' }), /Não sei ler/, 'agente do dono não abre na pasta dele');
});
test('de dentro não se alcança nada do dono: pasta, ambiente, processos, rede, tela nem soquetes', async () => {
  const x = await dentro(`echo "[$(cat a.txt)]"; echo "pessoal=[$(ls -A ${os.homedir()} 2>/dev/null | head -3)]"; echo "raiz=[$(ls ${dir} 2>/dev/null)]"; echo "vaza=[$(cat /proc/*/environ 2>/dev/null | tr '\\0' '\\n' | grep -c vazou)]"; echo "processos=[$(ls /proc | grep -c '^[0-9]')]"; echo "soquetes=[$(echo $(ls /run/fay))]"; echo "run=[$(echo $(ls /run))]"; echo "herdados=[$(ls -l /proc/[0-9]*/fd 2>/dev/null | grep -c ptmx)]"`);
  assert.match(x, /herdados=\[0\]/, 'o comando de um terminal que já estava aberto');
  assert.match(x, /\[DO-DONO\]/); assert.match(x, /pessoal=\[\]/); assert.match(x, /raiz=\[\]/); assert.match(x, /vaza=\[0\]/); assert.match(x, /run=\[fay\]/); assert.match(x, /soquetes=\[ganchos.sock mcp.sock rede.sock\]/);
  assert.ok(+x.match(/processos=\[(\d+)\]/)[1] < 20);
  // Um servidor na máquina do dono, e um soquete abstrato como o da tela dele: os dois atendem aqui fora, e de lá não.
  const s = http.createServer((_q, r) => r.end('ALCANCEI')); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); const nome = 'fay-prova-' + process.pid, abs = net.createServer(() => {}); await new Promise((ok) => abs.listen('\0' + nome, ok));
  try {
    const porta = s.address().port; assert.equal(await (await fetch(`http://127.0.0.1:${porta}`)).text(), 'ALCANCEI');
    await new Promise((ok, nao) => { const k = net.connect('\0' + nome, () => { k.destroy(); ok(); }); k.on('error', nao); });
    const y = await dentro(`echo "direto=[$(curl -s -m 2 --noproxy '*' http://127.0.0.1:${porta})]"; echo "ponte=[$(curl -s -m 2 -o /dev/null -w '%{http_connect}' https://192.168.0.1)]"; python3 -c 'import socket; print("abstrato=[%d]" % socket.socket(socket.AF_UNIX).connect_ex("\\0${nome}"))'`);
    assert.match(y, /direto=\[\]/); assert.match(y, /ponte=\[403\]/); assert.match(y, /abstrato=\[(?!0\])\d+\]/);
  } finally { s.close(); s.closeAllConnections(); abs.close(); }
});
test('o gancho dele só fala por ele, e a ponte dele não busca no passado nem publica arquivo de fora', async () => {
  const outro = await c.pedir('abrir', { pasta: outra }); await noEstado(outro.id, 'pronto');
  await dentro(`echo '{"hook_event_name":"StopFailure","error":"forjado"}' | curl -s --unix-socket /run/fay/ganchos.sock --data-binary @- http://fay/${outro.id}`); assert.equal((await ver(outro.id)).estado, 'pronto', 'não mexe no terminal do dono');
  const ferramenta = (nome, a) => dentro(`(echo conversa; echo '${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: nome, arguments: a } })}'; sleep 0.3) | python3 -c 'import socket,sys; s=socket.socket(socket.AF_UNIX); s.connect("/run/fay/mcp.sock"); s.sendall(sys.stdin.buffer.read()); print(s.recv(9000).decode())'`);
  assert.match(await ferramenta('buscar_no_passado', { busca: 'x' }), /Ferramenta desconhecida/); assert.match(await ferramenta('ler_gosto', {}), /Ferramenta desconhecida/);
  await dentro(`ln -sf /etc/passwd fora.png; ln -s ${outra}/a.txt fora2.png; printf '\\x89PNG\\r\\n\\x1a\\n0000' > boa.png`);
  for (const caminho of ['fora.png', 'fora2.png', '../../etc/passwd', '/etc/passwd']) assert.match(await ferramenta('mostrar_no_quadro', { titulo: 'x', tipo: 'imagem', caminho }), /isError/, caminho);
  assert.match(await ferramenta('mostrar_no_quadro', { titulo: 'x', tipo: 'pagina', caminho: 'a.html' }), /isError/); assert.match(await ferramenta('mostrar_no_quadro', { titulo: 'Tela', tipo: 'imagem', caminho: 'boa.png' }), /Publicado/);
  const l = (await c.pedir('estado')).cartoes; assert.equal(l.length, 1); assert.equal(l[0].convidado, g.id); await c.pedir('fechar', { t: outro.id });
});
test('a caixa tem teto de memória e de processos, e não vê a sessão do dono', async (x) => {
  const { comTeto } = await import('../nucleo/convidado.mjs'); if (comTeto().length === 1) return x.skip('o systemd do usuário não atende aqui');
  const pid = readdirSync('/proc').filter((p) => /^\d+$/.test(p)).find((p) => { try { const l = readFileSync(`/proc/${p}/cmdline`, 'utf8'); return /bwrap\0/.test(l.slice(0, 40)) && l.includes(dir + '/'); } catch { return false; } });
  const grupo = '/sys/fs/cgroup' + readFileSync(`/proc/${pid}/cgroup`, 'utf8').trim().split('::')[1], teto = (n) => readFileSync(path.join(grupo, n), 'utf8').trim(); assert.equal(teto('memory.max'), String(4 * 1024 ** 3)); assert.equal(teto('pids.max'), '400');
  assert.ok(!readFileSync(`/proc/${pid}/environ`, 'utf8').includes('XDG_RUNTIME_DIR'));
});
test('passou do espaço: o que está aberto para, nada novo abre, e volta quando há lugar', async () => {
  const grande = path.join(dir, 'convidados', g.id, 'projeto/jogo/grande.bin'); writeFileSync(grande, Buffer.alloc(30e6, 1));
  await noEstado(t, 'dormindo'); await assert.rejects(c.pedir('acordar', { t }), /espaço deste convite/); await assert.rejects(c.pedir('abrirConvidado', { convidado: g.id }), /espaço deste convite/);
  rmSync(grande); await c.pedir('acordar', { t }); await noEstado(t, 'pronto');
});
test('o que ele escreve no .git da cópia não roda no computador do dono', async () => {
  const marca = path.join(dir, 'RODOU'); await dentro(`printf '#!/bin/sh\\ntouch ${marca}\\n' > /home/convidado/x.sh; git config core.fsmonitor "touch ${marca}"; git config core.pager "touch ${marca}"; echo oi > b.txt; git add b.txt; git commit -qm dois; echo "ultimo=[$(git log -1 --format=%s)]"`);
  await c.pedir('recado', { t, texto: 'mais um' }); await noEstado(t, 'terminou'); await new Promise((ok) => setTimeout(ok, 700)); assert.ok(!existsSync(marca));
  // Como o dono traz o trabalho: do repositório dele, buscando na cópia.
  const f = JSON.parse(readFileSync(path.join(dir, 'convidados', g.id, 'ficha.json'))); git('-C', pasta, 'fetch', '-q', f.copia, 'ana:ana'); assert.equal(git('-C', pasta, 'log', '-1', '--format=%s', 'ana'), 'dois'); assert.ok(!existsSync(marca));
});
test('desligar o convidado fecha o que é dele, e nenhum soquete sobra', async () => {
  const meu = await c.pedir('abrir', { pasta: outra }); await noEstado(meu.id, 'pronto');
  await c.pedir('encerrarConvidado', { convidado: g.id }); await espere(async () => !(await c.pedir('estado')).terminais.some((x) => x.convidado), 'fechar'); assert.ok(await ver(meu.id), 'o do dono segue aberto');
  await espere(() => !readdirSync(dir).some((n) => n.startsWith('caixa-')), 'soquetes fechados'); assert.ok(existsSync(path.join(dir, 'convidados', g.id, 'projeto/jogo/b.txt')), 'o trabalho fica');
  await espere(() => !caixas(), 'nenhuma caixa viva'); assert.equal((await c.pedir('convidado', { convidado: g.id })).entrou, false, 'a conta dele saiu');
});
test('a pasta da conta trocada por um atalho para a do dono: sai o atalho, e a do dono fica', async () => {
  const dono = path.join(dir, 'conta-do-dono'), dele = path.join(dir, 'convidados', g.id, 'casa/.claude'); mkdirSync(dono); writeFileSync(path.join(dono, '.credentials.json'), 'DO-DONO'); rmSync(dele, { recursive: true, force: true }); symlinkSync(dono, dele);
  await c.pedir('encerrarConvidado', { convidado: g.id }); assert.ok(!existsSync(dele)); assert.equal(readFileSync(path.join(dono, '.credentials.json'), 'utf8'), 'DO-DONO');
});
test('apagar tudo só com o celular dele desligado, e leva a pasta inteira', async () => {
  const l = await c.pedir('convidados'); assert.deepEqual(l.map((x) => [x.id, x.projeto]), [[g.id, 'jogo']]); assert.ok(l[0].kb > 0);
  writeFileSync(path.join(dir, 'celular.json'), JSON.stringify({ aparelhos: [{ id: 'x', convidado: { id: g.id } }] })); await assert.rejects(c.pedir('apagarConvidado', { convidado: g.id }), /ainda está ligado/);
  writeFileSync(path.join(dir, 'celular.json'), '{}'); await c.pedir('apagarConvidado', { convidado: g.id }); assert.ok(!existsSync(path.join(dir, 'convidados', g.id))); assert.deepEqual(await c.pedir('convidados'), []); assert.ok(existsSync(path.join(pasta, 'a.txt')));
});
