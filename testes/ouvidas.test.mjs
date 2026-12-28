import './casa.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const dir = process.env.FAY_DIR = mkdtempSync(path.join(os.tmpdir(), 'fay-ouvidas-'));
const { PASTA_OUVIDAS: p, guardarOuvida } = await import('../nucleo/ouvidas.mjs');
const { abrirFala, abrirOuvido, dizerLeve, dizerPropria } = await import('../nucleo/voz.mjs');
const som = path.join(dir, 'som-x.webm'); writeFileSync(som, 'som');
const sons = () => readdirSync(p).filter((n) => n.endsWith('.webm'));
test('só junta falas com a autorização no lugar, para nas 50, e só o dono lê', async () => {
  const r = { texto: 'bota a voz sete', certeza: 0.8 };
  assert.equal(guardarOuvida(som, r), false); mkdirSync(p); writeFileSync(path.join(p, 'juntando'), '');
  assert.equal(guardarOuvida(som, { texto: 'pode enviar' }), false, 'curta demais');
  for (let i = 0; i < 55; i++) { guardarOuvida(som, r); await new Promise((ok) => setTimeout(ok, 2)); }
  assert.equal(sons().length, 50); assert.ok(!readdirSync(p).includes('juntando')); assert.equal(statSync(path.join(p, sons()[0])).mode & 0o777, 0o600);
});
const par = (ligada, x = {}) => ({ ligada, ocupada: false, saiu: 0, instalada: true, pedidos: [], desligar() { this.saiu++; this.ligada = false; }, async pedir(op) { this.pedidos.push(op); return { forte: true }; }, ...x });
test('cabem os dois na placa: ninguém sai; não cabem: sai quem não é a vez', async () => {
  let voz = par(false), propria = par(true);
  await abrirOuvido({ voz, propria, livre: async () => 2300 }); assert.equal(propria.saiu, 0);
  await abrirOuvido({ voz, propria, livre: async () => 900 }); assert.equal(propria.saiu, 1);
  voz = par(true, { pedir: async () => ({ forte: false }) }); propria = par(true);
  await abrirOuvido({ voz, propria, livre: async () => 900 }); assert.equal(propria.saiu, 1, 'ouvia mal: a voz dela cede');
  voz = par(true); propria = par(false);
  assert.equal(await abrirFala({ voz, propria, livre: async () => 3000 }), true); assert.equal(voz.saiu, 0);
  assert.equal(await abrirFala({ voz, propria, livre: async () => 900 }), true); assert.equal(voz.saiu, 1);
  voz = par(true); assert.equal(await abrirFala({ voz, propria, seCouber: true, livre: async () => 900 }), false); assert.equal(voz.saiu, 0, 'só adiantando, ninguém sai');
  voz = par(true, { ocupada: true });
  assert.equal(await abrirFala({ voz, propria, livre: async () => 900 }), false); assert.equal(voz.saiu, 0);
});
test('faltou placa na hora da conta: o ouvido sai e a frase se refaz com a mesma voz', async () => {
  let n = 0; const voz = par(true), propria = par(true, { async pedir(_o, a) { if (!n++) throw new Error('CUDA out of memory'); writeFileSync(a.arquivo, 'som'); } });
  assert.equal(String(await dizerPropria({ propria, voz, texto: 'refaz', velocidade: 1, livre: async () => 0 })), 'som'); assert.equal(voz.saiu, 1);
  const parou = par(true, { pedir: async () => { throw new Error('A voz parou de repente.'); } }), v2 = par(true);
  assert.equal(await dizerPropria({ propria: parou, voz: v2, texto: 'cortada', velocidade: 1, livre: async () => 0 }), null); assert.equal(v2.saiu, 0, 'cortada por ele não derruba o ouvido');
});
test('voz leve: fala pelo serviço do ouvido; sem o modelo, ou se falhar, devolve null e a original assume', async () => {
  const arquivo = path.join(dir, 'leve.wav'), pedidos = [], voz = par(false, { async pedir(op, a) { pedidos.push([op, a.voz, a.texto]); writeFileSync(a.arquivo, 'som'); } });
  assert.equal(String(await dizerLeve({ voz, texto: 'São 2 testes.', velocidade: 1, arquivo, tem: () => true })), 'som'); assert.deepEqual(pedidos, [['dizer', 'fay_leve', 'São dois testes.']]); assert.ok(!readdirSync(dir).includes('leve.wav'), 'o som não fica');
  assert.equal(await dizerLeve({ voz, texto: 'x', velocidade: 1, arquivo, tem: () => false }), null);
  assert.equal(await dizerLeve({ voz: par(false, { pedir: async () => { throw new Error('sem piper'); } }), texto: 'x', velocidade: 1, arquivo, tem: () => true }), null);
});
