// O caminho inteiro, com tudo de verdade menos o Claude: ponto de encontro (wrangler local), núcleo, processo do celular e a
// ligação que o aplicativo usa.
import './casa.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const aqui = (p) => fileURLToPath(new URL(p, import.meta.url)), dir = mkdtempSync(path.join(os.tmpdir(), 'fay-ponto-')), pasta = path.join(dir, 'raiz', 'jardim');
mkdirSync(pasta, { recursive: true }); mkdirSync(aqui('../celular/dist'), { recursive: true });
const livre = () => new Promise((ok) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const porta = await livre(), url = `http://127.0.0.1:${porta}`, espere = async (f, oque, vezes = 200) => { for (let i = 0; i < vezes; i++) { const r = await f(); if (r) return r; await new Promise((ok) => setTimeout(ok, 50)); } assert.fail('não chegou: ' + oque); };
Object.assign(process.env, { FAY_DIR: dir, FAY_RAIZES: path.join(dir, 'raiz'), CLAUDE_CONFIG_DIR: path.join(dir, 'claude'), FAY_CLAUDE: aqui('./claude-falso.sh'), FAY_OPENCODE: aqui('./opencode-falso.sh'), FAY_AGY: aqui('./agy-falso.sh'), FAY_PONTO: url, FAY_COMPUTADOR: 'Zorin' });
const w = spawn(aqui('../ponto/node_modules/.bin/wrangler'), ['dev', '--port', String(porta), '--ip', '127.0.0.1', '--inspector-port', String(await livre()), '--persist-to', path.join(dir, 'ponto'), '--var', 'MATRICULA:segredo-de-teste'], { cwd: aqui('../ponto'), stdio: 'ignore', detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' } });
const { conectar } = await import('../nucleo/cliente.mjs'), { SOQUETE_CELULAR } = await import('../nucleo/caminhos.mjs'), { acaso, novaChave, resumo } = await import('../nucleo/fio.mjs'), { Ligacao } = await import('../celular/src/ligacao.mjs');
const nucleo = await conectar(), computador = await conectar({ soquete: SOQUETE_CELULAR, programa: './celular.mjs' }), ligacoes = [];
after(async () => { for (const l of ligacoes) l.fechar(); for (const c of [computador, nucleo]) await c.pedir('encerrar').catch(() => {}); try { process.kill(-w.pid); } catch { /* já saiu */ } await new Promise((ok) => setTimeout(ok, 600)); rmSync(dir, { recursive: true, force: true }); });
await espere(() => fetch(url + '/api/vapid').then(() => true, () => false), 'o ponto no ar', 600);

const lerQr = (e) => { const [publica, codigo, segredo, res] = e.split('#parear=')[1].split('.'); return { publica, codigo, segredo, res }; };
function celular(fixa, computador) { const c = { eventos: [], estados: [], guardado: null }; c.l = new Ligacao({ endereco: url, fixa, computador, aparelho: 'Celular de teste', aoEvento: (m) => c.eventos.push(m), aoEstado: (e) => c.estados.push(e), aoParear: (x) => { c.guardado = x; } }); ligacoes.push(c.l); c.l.ligar(); return c; }
const fixa = await novaChave(); let cel, id;

test('sem matrícula o computador não entra; o segredo do ponto o libera e some do disco', async () => {
  const qr = lerQr((await computador.pedir('parear')).endereco);
  await espere(async () => (await computador.pedir('situacao')).situacao === 'sem-rede', 'a recusa');
  const r = await fetch(url + '/api/matricular', { method: 'POST', headers: { authorization: 'Bearer errado' }, body: JSON.stringify({ computador: 'a'.repeat(22), resumo: await resumo('x') }) }); assert.equal(r.status, 403);
  writeFileSync(path.join(dir, 'celular-matricula'), 'segredo-de-teste');
  await espere(async () => (await computador.pedir('situacao')).situacao === 'conectado', 'a entrada');
  assert.throws(() => readFileSync(path.join(dir, 'celular-matricula'))); assert.equal(qr.res, await resumo(JSON.parse(readFileSync(path.join(dir, 'celular.json'))).codigo));
});
test('pareia pelo QR, uma vez só; QR usado, segredo errado e celular estranho não entram', async () => {
  const ruim = lerQr((await computador.pedir('parear')).endereco), falso = celular(await novaChave(), { ...ruim, segredo: acaso(16) });
  await new Promise((ok) => setTimeout(ok, 1500)); assert.equal(falso.guardado, null); falso.l.fechar();
  const qr = lerQr((await computador.pedir('parear')).endereco); cel = celular(fixa, qr);
  await espere(() => cel.l.estado === 'ligado', 'o celular ligado'); assert.equal(cel.l.nome, 'Zorin'); assert.ok(cel.guardado.codigo !== qr.codigo && !cel.guardado.segredo);
  assert.deepEqual((await computador.pedir('situacao')).aparelhos.map((a) => [a.nome, a.ligado]), [['Celular de teste', true]]);
  await new Promise((ok) => setTimeout(ok, 4300)); // o código do QR morre depois de ele religar
  const denovo = celular(await novaChave(), qr), roubado = celular(await novaChave(), cel.guardado); // o segundo tem o código e não tem a chave
  await espere(() => roubado.l.estado === 'desligado', 'a recusa da chave'); await new Promise((ok) => setTimeout(ok, 500)); assert.equal(denovo.guardado, null); await espere(() => denovo.l.estado === 'recusado', 'o QR usado dito como recusa, e não como falta de rede'); denovo.l.fechar(); assert.equal(cel.l.estado, 'ligado');
});
test('abre terminal, manda recado, lê a conversa e recebe o fim', async () => {
  const t = await cel.l.pedir('abrir', { pasta }); id = t.id; const ver = async () => (await cel.l.pedir('estado')).terminais.find((x) => x.id === id);
  await espere(async () => (await ver()).estado === 'pronto', 'pronto');
  await cel.l.pedir('recado', { t: id, texto: 'pinte a borda' }); await espere(() => cel.eventos.some((e) => e.ev === 'terminal' && e.t.id === id && e.t.estado === 'terminou'), 'o fim');
  // Sem resposta o aplicativo manda de novo, com o mesmo número: entra uma vez só. E ele só insiste com quem diz que o conhece.
  assert.equal((await cel.l.pedir('estado')).numera, true); const n = 'numero-do-celular'; await cel.l.pedir('recado', { t: id, texto: 'só uma', n }); assert.equal((await cel.l.pedir('recado', { t: id, texto: 'só uma', n })).como, 'repetido');
  await espere(async () => (await nucleo.pedir('ligar', { t: id })).foto.includes('ação: só uma'), 'o numerado'); assert.equal((await nucleo.pedir('ligar', { t: id })).foto.split('ação: só uma').length, 2);
  await cel.l.pedir('recado', { t: id, texto: 'pode pintar', falado: true }); await espere(async () => (await nucleo.pedir('ligar', { t: id })).foto.replace(/[\r\n]/g, '').includes('ação: pode pintar [Falado: vale'), 'a marca de falado, vinda do celular');
  const f = await cel.l.pedir('falas', { t: id }); assert.ok(Array.isArray(f)); assert.equal((await ver()).cwd, undefined);
  await cel.l.pedir('visto', { t: id });
});
test('responde permissão e pergunta de longe; o computador respondendo primeiro também vale', async () => {
  const tela = async () => (await nucleo.pedir('ligar', { t: id })).foto, aberta = () => espere(async () => (await cel.l.pedir('estado')).terminais.find((x) => x.id === id).permissoes?.[0], 'o pedido');
  await nucleo.pedir('escrever', { t: id, d: 'celular "tool_name":"Bash","tool_input":{"command":"npm run deploy"}\r' });
  const p = await aberta(); assert.equal(p.texto, 'npm run deploy'); await cel.l.pedir('permissao', { t: id, id: p.id, permitir: true });
  await espere(async () => /decidiu: \[.*"behavior":"allow"/s.test(await tela()), 'o sim'); await assert.rejects(cel.l.pedir('permissao', { t: id, id: p.id, permitir: true }), /já foi respondido/);
  await nucleo.pedir('escrever', { t: id, d: 'celular "tool_name":"AskUserQuestion","tool_input":{"questions":[{"question":"Azul?","header":"Cor","options":[{"label":"Azul"},{"label":"Verde"}]}]}\r' });
  const q = await aberta(); assert.deepEqual(q.perguntas[0].opcoes.map((o) => o.nome), ['Azul', 'Verde']); await assert.rejects(cel.l.pedir('permissao', { t: id, id: q.id, permitir: true }), /Falta responder/);
  await cel.l.pedir('permissao', { t: id, id: q.id, permitir: true, respostas: { 'Azul?': 'Verde' } }); await espere(async () => /"answers":\{"Azul\?":"Verde"\}/.test((await tela()).replace(/[\r\n]/g, '')), 'a resposta');
});
test('o que não está na lista é recusado', async () => {
  for (const op of ['escrever', 'discoApagar', 'discoEsvaziar', 'encerrarPrograma', 'encerrar', 'terminal', 'guardarMidia', 'publicarCartao', 'ajustarCovil', 'constructor', '__proto__']) await assert.rejects(cel.l.pedir(op, { t: id, d: 'x' }), /não se faz pelo celular/, op);
  await assert.rejects(cel.l.pedir('abrir', { pasta, tipo: 'shell' }), /não abre pelo celular/); await assert.rejects(cel.l.pedir('abrir', { pasta: '/etc' }), /projeto da lista/);
});
test('do celular não se aponta arquivo do computador, nem se retoma conversa que não existe', async () => {
  for (const anexo of ['../celular.json', '/etc/passwd', '2026-12-22-00000000-x/../../y', { a: 1 }, null]) await assert.rejects(cel.l.pedir('recado', { t: id, texto: 'x', anexos: [anexo] }), /Arquivo desconhecido/, String(anexo));
  await assert.rejects(cel.l.pedir('porNoQuadro', { anexo: '../celular.json', titulo: 'x' }), /Arquivo desconhecido/); await assert.rejects(cel.l.pedir('porNoQuadro', { endereco: 'file:///etc/passwd', titulo: 'x' }), /http/);
  await assert.rejects(cel.l.pedir('retomar', { id: '../../x' }), /Não achei essa conversa/); await assert.rejects(cel.l.pedir('anexar', { nome: 'x', dados: '' }), /vazio/);
});
test('imagem grande atravessa em pedaços, e a resposta ao cartão volta', async () => {
  const png = path.join(dir, 'g.png'); await new Promise((ok) => spawn('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'nullsrc=s=1500x1500,geq=random(1)*255:128:128', '-frames:v', '1', png]).on('close', ok));
  await nucleo.pedir('escrever', { t: id, d: `cartao {"titulo":"Alça","tipo":"imagem","caminho":"${png}"}\r` });
  const c = await espere(() => cel.eventos.find((e) => e.ev === 'cartao')?.c, 'o cartão'); const m = await cel.l.pedir('midia', { id: c.id }); assert.match(m.tipo, /^image\//); assert.ok(m.dados.length > 700000, 'passou de um pedaço: ' + m.dados.length);
  await cel.l.pedir('responderCartao', { id: c.id, veredito: 'aprovado', comentario: 'boa' }); await espere(() => cel.eventos.some((e) => e.ev === 'cartao' && e.c.veredito === 'aprovado'), 'o veredito');
});
test('a demonstração responde sem ferramenta e sem os projetos', async () => { await cel.l.pedir('demonstrar', { texto: 'Quem é você?', n: 7 }); assert.ok(cel.eventos.some((e) => e.ev === 'conversa' && e.n === 7)); });
test('o convidado não ocupa o lugar do dono: três ligações por código, e a mais nova vale; e o código dele não apresenta computador', async () => {
  const id2 = new URL(url.replace('http', 'ws')), pc = JSON.parse(readFileSync(path.join(dir, 'celular.json'))), { idDe, publicaDe, abrirChave } = await import('../nucleo/fio.mjs'), meu = await idDe(await publicaDe(await abrirChave(pc.chave)));
  const qr = lerQr((await computador.pedir('convidar', { convidado: { id: 'ana-jogo', nome: 'Ana', projeto: 'jardim' } })).endereco), dele = celular(await novaChave(), qr); await espere(() => dele.guardado, 'o convidado pareado');
  const { codigo } = dele.guardado, abertas = []; dele.l.fechar();
  for (let i = 0; i < 9; i++) { const w = new WebSocket(`${id2.origin}/ws/cel/${meu}`, ['fay', 't.' + codigo]); await new Promise((ok) => { w.onopen = w.onerror = ok; }); abertas.push(w); }
  await espere(() => abertas.filter((w) => w.readyState === 1).length <= 3, 'só as três mais novas'); assert.equal(abertas.at(-1).readyState, 1);
  cel.l.fechar(); cel.l.ligar(); await espere(() => cel.l.estado === 'ligado', 'o dono entra mesmo assim');
  const apresenta = (c) => fetch(url + '/api/matricular', { method: 'POST', body: JSON.stringify({ computador: 'b'.repeat(22), resumo: 'c'.repeat(43), por: { computador: meu, codigo: c } }) }).then((r) => r.status);
  assert.equal(await apresenta(codigo), 403); assert.equal(await apresenta(cel.guardado.codigo), 200);
  for (const w of abertas) w.close(); await computador.pedir('esquecer', { id: (await computador.pedir('situacao')).aparelhos.find((a) => a.convidado).id });
});
test('o computador some e volta, e o celular acompanha', async () => {
  await computador.pedir('encerrar'); await espere(() => cel.l.estado === 'longe', 'longe'); assert.ok(cel.l.desde > 0);
  await new Promise((ok) => setTimeout(ok, 400)); const outro = await conectar({ soquete: SOQUETE_CELULAR, programa: './celular.mjs' }); await espere(() => cel.l.estado === 'ligado', 'de volta');
  Object.assign(computador, outro); assert.equal((await cel.l.pedir('avisos')).avisar, 'longe');
});
test('desligar o celular no computador vale na hora', async () => {
  await computador.pedir('esquecer', { id: (await computador.pedir('situacao')).aparelhos[0].id });
  await espere(() => cel.l.estado === 'desligado', 'o corte'); await assert.rejects(cel.l.pedir('estado'));
  const volta = celular(fixa, cel.guardado); await new Promise((ok) => setTimeout(ok, 700)); assert.notEqual(volta.l.estado, 'ligado');
});
// Fica por último: gasta o minuto deste endereço.
test('pedido demais do mesmo endereço é recusado antes de acordar o ponto, e uma rota não gasta a da outra', async () => {
  const bate = () => new Promise((ok, nao) => { const r = http.request(`${url}/ws/cel/${'z'.repeat(22)}`, { headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', 'sec-websocket-protocol': 'fay, t.' + 'k'.repeat(43) } }, (x) => { x.resume(); ok(x.statusCode); }); r.on('error', nao); r.end(); });
  const s = []; for (let i = 0; i < 200; i++) s.push(await bate());
  assert.ok(s.includes(403), 'o ponto respondeu às primeiras'); assert.equal(s.at(-1), 429); assert.ok(s.filter((x) => x === 403).length <= 180, 'passaram: ' + s.filter((x) => x === 403).length);
  const r = await fetch(url + '/api/matricular', { method: 'POST', body: '{}' }); assert.equal(r.status, 400); assert.notEqual((await fetch(url + '/api/vapid')).status, 429);
});
