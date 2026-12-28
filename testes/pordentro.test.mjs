import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Passos } from '../nucleo/pordentro.mjs';

test('o passo acende enquanto roda, e guarda o tempo e o modelo no fim', async () => {
  let hora = 1000; const visto = [], p = new Passos((d) => visto.push(d.ouvir.agora), () => hora);
  const r = await p.medir('ouvir', async () => { hora += 800; return { forte: true }; }, (x) => (x.forte ? 'bom' : 'leve'));
  assert.deepEqual(r, { forte: true }); assert.deepEqual(visto, [1, 0]);
  assert.deepEqual(p.dados.ouvir, { agora: 0, ms: 800, quando: 1800, como: 'bom' }); assert.equal(p.dados.falar.ms, null, 'sem medida não é zero');
});
test('o que falhou apaga a luz, não vira medida, e o erro segue para quem pediu', async () => {
  const p = new Passos();
  await assert.rejects(p.medir('falar', async () => { throw new Error('sem placa'); }), /sem placa/);
  assert.deepEqual(p.dados.falar, { agora: 0, ms: null, quando: null, como: null });
});
test('duas ao mesmo tempo: só apaga quando a última acaba', async () => {
  const p = new Passos(); let a, b;
  const x = p.medir('falar', () => new Promise((ok) => { a = ok; })), y = p.medir('falar', () => new Promise((ok) => { b = ok; }));
  a(); await x; assert.equal(p.dados.falar.agora, 1); b(); await y; assert.equal(p.dados.falar.agora, 0);
});
