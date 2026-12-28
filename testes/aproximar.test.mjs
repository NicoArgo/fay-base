// Aproximar os cartões do quadro: ninguém em cima de ninguém, o arranjo à mão fica, e um Desfazer traz tudo.
import './casa.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { aproximar } = await import('../nucleo/aproximar.mjs');
const { Quadro } = await import('../nucleo/quadro.mjs');
const c = (id, x, y, o = {}) => ({ id, x, y, w: 300, h: 200, criado: 0, ...o });
const por = (l, m) => l.map((a) => ({ ...a, ...m.get(a.id) }));
const semBater = (l) => { for (const a of l) for (const b of l) if (a !== b) assert.ok(!(a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y), `${a.id} em cima de ${b.id}`); };
const lado = (l) => Math.max(Math.max(...l.map((a) => a.x + a.w)) - Math.min(...l.map((a) => a.x)), Math.max(...l.map((a) => a.y + a.h)) - Math.min(...l.map((a) => a.y)));

test('juntos: a ilha maior não sai do lugar, o arranjo dela fica, e os distantes encostam', () => {
  const l = [c('a', 0, 0), c('b', 320, 0), c('nota', 40, 40, { w: 100, h: 80 }), c('longe', 9000, 100), c('acima', -200, -7000)], r = por(l, aproximar(l, 'juntos'));
  for (const i of [0, 1, 2]) assert.deepEqual([r[i].x, r[i].y], [l[i].x, l[i].y]);
  assert.ok(r[3].x > 320 && r[3].x <= 646, 'veio da direita: ' + r[3].x); assert.ok(r[4].y < 0 && r[4].y >= -226, 'veio de cima: ' + r[4].y); semBater([r[0], r[1], r[3], r[4]]);
  assert.equal(aproximar(r, 'juntos').size, 0, 'de novo não muda nada');
});
test('muitos espalhados ao acaso: nenhum se sobrepõe, em nenhum dos jeitos, e o segundo clique não mexe mais', () => {
  let s = 7; const n = (m) => (s = (s * 16807) % 2147483647) % m;
  const l = Array.from({ length: 120 }, (_, i) => c('c' + i, (i % 12) * 2500 + n(1500), Math.floor(i / 12) * 2500 + n(1500), { w: 200 + n(400), h: 110 + n(400), criado: i, projeto: i % 4 ? { pasta: '/p' + (i % 4) } : null }));
  for (const modo of ['juntos', 'projeto', 'data']) { const t = performance.now(), r = por(l, aproximar(l, modo)), ms = performance.now() - t; semBater(r); assert.ok(lado(r) < lado(l) / 3, modo + ' ' + lado(r)); assert.ok(ms < 500, modo + ' levou ' + ms); if (modo !== 'juntos') assert.deepEqual(por(r, aproximar(r, modo)), r); }
});
test('por data: os novos primeiro; quem está ligado ou preso vai junto', () => {
  const l = [c('velho', 0, 0, { criado: 1 }), c('novo', 5000, 0, { criado: 9 }), c('balao', 0, 6000, { criado: 2, preso: 'novo' }), c('meio', 900, 900, { criado: 5 })], r = Object.fromEntries(por(l, aproximar(l, 'data')).map((a) => [a.id, a]));
  semBater(Object.values(r)); assert.ok(r.novo.x < r.meio.x || r.novo.y < r.meio.y); assert.ok(r.meio.y < r.velho.y || r.meio.x < r.velho.x);
  assert.ok(Math.abs(r.balao.x - r.novo.x) <= 326 && Math.abs(r.balao.y - r.novo.y) <= 226, 'balão perto do dono');
});
test('por projeto: cada um no seu canto, e os sem projeto no fim', () => {
  const p = (n) => ({ projeto: { pasta: n } }), l = [c('s', 0, 0, { criado: 99 }), c('a1', 0, 900, p('a')), c('b1', 900, 0, p('b')), c('a2', 4000, 0, p('a')), c('b2', 0, 4000, { ...p('b'), criado: 5 })], r = por(l, aproximar(l, 'projeto'));
  const g = (n) => { const q = r.filter((a) => a.id[0] === n), x = Math.min(...q.map((a) => a.x)), y = Math.min(...q.map((a) => a.y)); return { id: n, x, y, w: Math.max(...q.map((a) => a.x + a.w)) - x, h: Math.max(...q.map((a) => a.y + a.h)) - y }; };
  semBater([g('a'), g('b'), g('s')]); assert.deepEqual([g('b').x, g('b').y], [0, 0]); assert.ok(g('s').y > g('a').y || g('s').x > g('a').x);
});
test('no quadro: não cai em cima de quem ficou de fora, leva o balão, ignora arquivado, e um passo desfaz tudo', () => {
  const q = new Quadro(() => {}); q.cartoes = [c('a', 0, 0), c('b', 3000, 0), c('bal', 3000, 220, { preso: 'b' }), c('parado', 330, 0), c('guardado', 0, 230, { arquivado: 1 })];
  const antes = JSON.stringify(q.cartoes); q.gesto(null, () => q.aproximar(['a', 'b'], 'data')); const [a, b, bal, parado, guardado] = q.cartoes;
  assert.equal(parado.x, 330); assert.deepEqual([guardado.x, guardado.y], [0, 230]); semBater([a, b, bal, parado]); assert.ok(b.x < 2000 && Math.abs(bal.y - b.y) === 220);
  q.desfazer(); assert.equal(JSON.stringify(q.cartoes), antes);
  assert.throws(() => q.aproximar(['a'], 'juntos'), /pelo menos dois/); assert.throws(() => q.aproximar(['a', 'b'], 'xis'), /desconhecido/);
});
