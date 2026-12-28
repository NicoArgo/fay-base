import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
const g = {}; globalThis.localStorage = { getItem: (k) => g[k] ?? null, setItem: (k, v) => { g[k] = String(v); }, removeItem: (k) => { delete g[k]; } };
const { esquecerFechados, lembrarFechados, ultimoFechado } = await import('../web/src/fechados.ts');
const t = (conversa, mais = {}) => ({ conversa, pedido: 'oi', tipo: 'claude', titulo: '', cwd: '/p', projeto: { pasta: '/p', nome: 'covil', cor: '#fff' }, ...mais });

test('reabre o último fechado, só depois de ele encerrar, e nunca um que já voltou', () => {
  lembrarFechados([t('a')], (x) => x.titulo, 6000, 1000); lembrarFechados([t('b')], (x) => x.titulo, 6000, 2000);
  assert.equal(ultimoFechado([], 5000), null, 'ainda encerrando: duas cópias da mesma conversa');
  assert.equal(ultimoFechado([], 60000).conversa, 'b'); assert.equal(ultimoFechado(['b'], 60000).conversa, 'a');
  esquecerFechados(['b', 'a']); assert.equal(ultimoFechado([], 60000), null);
});
test('sem conversa, sem pedido ou de convidado não entra; e a lista não cresce sem fim', () => {
  assert.deepEqual(lembrarFechados([t(null), t('x', { pedido: '' }), t('y', { convidado: 'z' })], (x) => x.titulo, 0, 0), []);
  assert.deepEqual(lembrarFechados([t('r', { pedido: '', titulo: 'Vela' }), t('s', { pedido: '', titulo: 'Vela', nomeado: true })], (x) => x.titulo, 0, 0), ['r'], 'o reaberto e fechado sem pedido novo ainda volta; o vazio que só ganhou nome, não');
  assert.deepEqual(lembrarFechados([t('g', { tipo: 'agy', pedido: '' })], (x) => x.titulo, 0, 0), ['g'], 'os outros agentes não contam o pedido');
  for (let i = 0; i < 30; i++) lembrarFechados([t('n' + i)], (x) => x.titulo, 0, 0);
  assert.equal(JSON.parse(g['fay.fechados']).length, 10);
});
