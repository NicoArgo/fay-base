// O cartão que vai para o Covil: o que sai daqui, o que não sai, e o que o dono lê quando falha.
import './casa.mjs';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-covil-quadro-')); process.env.FAY_DIR = dir;
const { Covil } = await import('../nucleo/covil.mjs');
const { Quadro } = await import('../nucleo/quadro.mjs');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const pedidos = []; let falha = null, n = 0;
const servidor = http.createServer((q, r) => { const p = []; q.on('data', (b) => p.push(b)); q.on('end', () => {
  const corpo = Buffer.concat(p); pedidos.push({ rota: q.method + ' ' + q.url, corpo, cab: q.headers });
  const responder = (s, d) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(d)); };
  if (falha) return responder(...falha);
  if (q.url.endsWith('/imagem')) return responder(201, { anexo: { id: 'anexo-' + ++n } });
  responder(200, q.method === 'POST' ? { sala: 's', novo: true } : { ok: true });
}); });
await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
const c = new Covil({ arquivo: path.join(dir, 'covil.json'), conversas: { privada: { parar() {} }, sala: { parar() {} } }, endereco: 'http://127.0.0.1:' + servidor.address().port });
const q = new Quadro(() => {});
after(() => { c.desligar(); servidor.close(); servidor.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); });
const cartao = (mais = {}) => q.publicar({ tipo: 'imagem', titulo: 'Tela', nota: 'token=abcdef123456', bytes: PNG.toString('base64'), ...mais }, { terminal: null, conversa: 'conversa-privada', projeto: { nome: 'horta', cor: '#112233', pasta: '/home/alguem/horta' }, cwd: dir });

test('sem chave, e desligada, diz o que fazer e não sai pedido', async () => {
  await assert.rejects(c.compartilhar(cartao(), []), /não tem conta no Covil/);
  c.dados.chave = 'covilbot_' + 'a'.repeat(43); await assert.rejects(c.compartilhar(cartao(), []), /desligada do Covil/); assert.equal(pedidos.length, 0); c.dados.ligado = true;
});
test('vão as imagens na ordem e só os campos do cartão: nem pasta, nem conversa, nem segredo', async () => {
  const k = cartao({ tipo: 'comparacao', bytes2: PNG.toString('base64') }), imagens = q.imagensDo(k); assert.equal(imagens.length, 2); assert.equal(imagens[0].tipo, 'image/png');
  assert.deepEqual(await c.compartilhar(k, imagens.map((i) => ({ ...i, largura: 900, altura: 600, mini: Buffer.from('mini') }))), { novo: true });
  assert.deepEqual(pedidos.map((p) => p.rota), ['POST /api/bot/quadro/imagem', 'PUT /api/bot/quadro/imagem/anexo-1/mini', 'POST /api/bot/quadro/imagem', 'PUT /api/bot/quadro/imagem/anexo-2/mini', 'POST /api/bot/quadro']);
  assert.ok(pedidos[0].corpo.equals(PNG)); assert.equal(pedidos[0].cab['x-largura'], '900'); assert.equal(pedidos[0].cab['content-type'], 'image/png');
  const foi = JSON.parse(pedidos.at(-1).corpo); assert.deepEqual(foi, { cartao: k.id, tipo: 'comparacao', titulo: 'Tela', nota: 'token=[segredo]', projeto: 'horta', cor: '#112233', versao: 1, anexos: ['anexo-1', 'anexo-2'] });
});
test('falha vira frase do dono, sem a chave nem o endereço', async () => {
  const k = cartao(), manda = () => c.compartilhar(k, q.imagensDo(k));
  falha = [401, { error: 'chave inválida' }]; await assert.rejects(manda(), /não aceitou a chave/); falha = [404, {}]; await assert.rejects(manda(), /ainda não tem o Quadro/);
  falha = [507, { error: 'o espaço de anexos do grupo está cheio' }]; await assert.rejects(manda(), /espaço de anexos do grupo está cheio/); falha = null;
  const fora = new Covil({ arquivo: path.join(dir, 'x.json'), conversas: {}, endereco: 'http://127.0.0.1:1' }); Object.assign(fora.dados, { chave: c.dados.chave, ligado: true });
  await assert.rejects(fora.compartilhar(k, q.imagensDo(k)), (e) => /tente de novo/.test(e.message) && !e.message.includes('covilbot_') && !e.message.includes('127.0.0.1'));
});
test('SVG é recusado com a saída, e imagem que não está aqui também', () => {
  const svg = path.join(dir, 'a.svg'); writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg"/>');
  assert.throws(() => q.imagensDo(cartao({ bytes: undefined, caminho: svg })), /não aceita SVG/); assert.throws(() => q.imagensDo({ arquivo: 'nada.png' }), /não está neste computador/);
});
test('a marca do Covil fica no cartão, não vai para a cópia e não entra no Desfazer', () => {
  const k = cartao(); q.noCovil(k.id, k.versao); assert.equal(q.achar(k.id).covil, 1); assert.equal(q.ultimo, null);
  const [copia] = q.colar({ ids: [k.id] }); assert.equal(copia.covil, undefined); q.noCovil(k.id, null); assert.ok(!('covil' in q.achar(k.id)));
});
test('a tirada que funcionou espera, e só sai quando a janela manda: sem marca de voz nem segredo; a que não colou e a íntima nem esperam', async () => {
  const { atender } = await import('../nucleo/mcp.mjs'); c.dados.ligado = true; falha = null; pedidos.length = 0;
  const guardar = async (a) => (await atender({ id: 1, method: 'tools/call', params: { name: 'guardar_momento', arguments: { palavras: 'boa', ...a } } }, { soBusca: true, perola: (t) => c.guardarPerola(t) })).result.content[0].text;
  assert.equal(await guardar({ tirada: 'Ei. [pausa] token=abcdef123456 em /home/alguem/x e tal.', reacao: 'funcionou' }), 'Guardado. Siga, sem anunciar.');
  await guardar({ tirada: 'Fraca.', reacao: 'não colou' }); await guardar({ tirada: 'Do cliente.', reacao: 'funcionou', so_aqui: true });
  assert.deepEqual(c.perolas.map((p) => p.texto), ['Ei. token=[segredo] em ~/x e tal.']); assert.equal(pedidos.length, 0, 'nada sai sozinho do núcleo');
  const { id } = c.perolas[0], de = new Covil({ arquivo: path.join(dir, 'covil.json'), conversas: {}, endereco: 'http://127.0.0.1:1' }); assert.equal(de.dados.perolas[0].id, id, 'sobrevive a reiniciar');
  assert.deepEqual(await Promise.all([c.mandarPerola(id), c.mandarPerola(id)]), [true, false], 'dois pedidos, uma pérola');
  assert.deepEqual(pedidos.map((p) => [p.rota, JSON.parse(p.corpo)]), [['POST /api/bot/perola', { texto: 'Ei. token=[segredo] em ~/x e tal.' }]]);
});
test('Desfazer segura a pérola; a que falha volta até a terceira vez; e há teto por dia', async () => {
  pedidos.length = 0; const p = c.guardarPerola('Segura.'); c.segurarPerola(p.id); assert.equal(await c.mandarPerola(p.id), false); assert.equal(pedidos.length, 0);
  falha = [409, { error: 'a sala foi fechada' }]; const q2 = c.guardarPerola('Teimosa.');
  await assert.rejects(c.mandarPerola(q2.id), /a sala foi fechada.*aparece de novo/); await assert.rejects(c.mandarPerola(q2.id)); await assert.rejects(c.mandarPerola(q2.id), /desisti/); assert.equal(c.perolas.length, 0); falha = null;
  for (let i = c.dados.foram; i < 10; i++) c.guardarPerola('Tirada ' + i); assert.throws(() => c.guardarPerola('A mais.'), /teto é de 10/);
  c.dados.dia = '2020-01-01'; for (const x of [...c.perolas]) c.segurarPerola(x.id); assert.ok(c.guardarPerola('Outro dia.'));
  assert.equal(c.ajustar({ espera: 500 }).espera, 60);
});
test('o cabeçalho com o nome vai tapado, e uma imagem que não se entende não sai', async () => {
  c.dados.ligado = true; pedidos.length = 0; const k = cartao({ titulo: 'senha=abcdef123456 em /home/alguem/x' }); await c.compartilhar(k, q.imagensDo(k));
  assert.equal(decodeURIComponent(pedidos[0].cab['x-nome']), 'senha=[segredo] em ~/x'); pedidos.length = 0;
  await assert.rejects(c.compartilhar(k, [{ bytes: Buffer.from('ffd8ffe1ffff', 'hex'), tipo: 'image/jpeg' }]), /dados escondidos/); assert.equal(pedidos.length, 0);
});
test('tirado do Covil depois de sair do quadro, o Desfazer não o traz marcado', () => {
  const k = cartao(); q.noCovil(k.id, 1); q.gesto(null, () => q.tirar(k.id)); q.noCovil(k.id, null); q.desfazer(); assert.ok(!('covil' in q.achar(k.id)));
});
