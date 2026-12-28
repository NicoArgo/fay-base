// Quem entra por um convite fica com o acesso daquele convite, mesmo segurando a primeira mensagem até o dono abrir outro QR. Sem rede:
// a classe de verdade, com um fio de mentira no lugar do ponto de encontro.
import './casa.mjs';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-convite-')); process.env.FAY_DIR = dir;
after(() => rmSync(dir, { recursive: true, force: true }));
let fio; globalThis.WebSocket = class { readyState = 1; mandou = []; constructor() { fio = this; queueMicrotask(() => this.onopen?.()); } send(x) { this.mandou.push(x); } close() {} };
const { Celular } = await import('../nucleo/celular.mjs'), { DADO, RESPOSTA, RECUSA, chamar, juntar, novaChave } = await import('../nucleo/fio.mjs');
const { pedidoDePermissao } = await import('../nucleo/permissao.mjs');
const c = new Celular({ endereco: 'http://mentira.invalid' }); await c.iniciar(); after(() => c.encerrar());
// Espera o fato, e não um tempo: com a máquina ocupada a cifra leva mais (24/12/2026). O que não deve acontecer ganha folga depois.
const dorme = (ms) => new Promise((ok) => setTimeout(ok, ms)), ate = async (f) => { for (let i = 0; i < 400 && !f(); i++) await dorme(10); }, quadro = (n, q) => { const a = new Uint8Array(4); new DataView(a.buffer).setUint32(0, n); fio.onmessage({ data: juntar(a, q).buffer }); };
const lerQr = (e) => { const [publica, , segredo] = e.split('#parear=')[1].split('.'); return { publica, segredo }; };
const veio = (n, tipo) => fio.mandou.filter((x) => typeof x !== 'string' && new DataView(x.buffer, x.byteOffset).getUint32(0) === n && x[4] === tipo).at(-1)?.slice(4);
/** O aperto de mão, sem a primeira mensagem; devolve quem a manda. */
async function apertar(n, qr, chave) {
  const a = await chamar(chave, qr.publica, qr.segredo); quadro(n, a.quadro); await ate(() => veio(n, RESPOSTA) || veio(n, RECUSA)); const r = veio(n, RESPOSTA); if (!r) return null;
  const canal = await a.fechar(r); return async (nome) => { const antes = quem().length; await canal.enviar({ nome }, (q) => quadro(n, q)); await ate(() => quem().length > antes || veio(n, RECUSA)); await dorme(30); };
}
const quem = () => c.publico().aparelhos.map((a) => [a.nome, a.convidado?.id ?? 'dono']), convite = { convidado: { id: 'ana-jogo', nome: 'Ana', projeto: 'jogo' } };

test('convidado que segura a primeira mensagem não vira celular do dono quando ele abre outro QR', async () => {
  const oi = await apertar(1, lerQr((await c.convidar(convite)).endereco), await novaChave()); assert.ok(oi);
  await c.parear(); await oi('Intruso'); assert.deepEqual(quem(), []); assert.ok(veio(1, RECUSA), 'e fica sabendo que não entrou');
});
test('nem o contrário, nem depois de o QR ser cancelado; e o QR do dono continua valendo', async () => {
  const oi = await apertar(2, lerQr((await c.parear()).endereco), await novaChave()); await c.convidar(convite); await oi('Meu'); assert.deepEqual(quem(), []);
  const depois = await apertar(3, lerQr((await c.parear()).endereco), await novaChave()); c.cancelarParear(); await depois('Atrasado'); assert.deepEqual(quem(), []);
  const bom = await apertar(4, lerQr((await c.parear()).endereco), await novaChave()); await bom('Meu'); assert.deepEqual(quem(), [['Meu', 'dono']]);
  const dele = await apertar(5, lerQr((await c.convidar(convite)).endereco), await novaChave()); await dele('Da Ana'); assert.deepEqual(quem(), [['Meu', 'dono'], ['Da Ana', 'ana-jogo']]);
});
test('ao ponto se diz quais códigos são do dono, os únicos que apresentam outro computador', () => {
  const o = fio.mandou.filter((x) => typeof x === 'string' && x.startsWith('{')).map((x) => JSON.parse(x)).filter((x) => x.valem).at(-1);
  assert.equal(o.valem.length, 2); assert.equal(o.donos.length, 1); assert.ok(o.valem.includes(o.donos[0]));
});
test('convidado desligado com o núcleo fora fica anotado, e um convite novo tira a anotação', async () => {
  const anotados = () => JSON.parse(readFileSync(path.join(dir, 'celular.json'), 'utf8')).desligados;
  c.esquecer(c.publico().aparelhos.find((a) => a.convidado).id); await dorme(50); assert.deepEqual(anotados(), ['ana-jogo']);
  await c.convidar(convite); assert.deepEqual(anotados(), []); c.cancelarParear();
});

test('permissão no celular mostra tudo o que se aprova, em qualquer ferramenta', () => {
  const p = (tool_name, tool_input) => pedidoDePermissao('1', { tool_name, tool_input }).texto;
  assert.match(p('ExitPlanMode', { plan: 'Trocar a cor', allowedPrompts: [{ tool: 'Bash', prompt: 'publicar em producao' }] }), /Trocar a cor[^]*publicar em producao/);
  assert.match(p('X', { file_path: '/a', content: 'oi', destino: 'fora' }), /\/a[^]*oi[^]*destino: "fora"/);
  assert.match(p('Edit', { file_path: '/a', old_string: 'x', new_string: 'y', replace_all: true }), /Sai:\nx[^]*Entra:\ny[^]*replace_all: true/);
  assert.match(p('X', { file_path: '/a', content: 'oi', new_string: 'escondido' }), /escondido/); assert.match(p('X', { file_path: '/a', new_string: 'só entra' }), /só entra/);
  assert.equal(p('Bash', { command: 'ls', description: 'Lista' }), 'ls'); assert.match(p('Bash', { command: 'ls', dangerouslyDisableSandbox: true }), /dangerouslyDisableSandbox: true/);
  assert.match(p('X', { command: 'ls', description: { a: 'objeto escondido' } }), /objeto escondido/);
});
