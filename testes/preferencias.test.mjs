// As Preferências da janela: campo estranho não leva os outros, e o que se perde volta da cópia.
import './casa.mjs';
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
const g = {}; globalThis.localStorage = { getItem: (k) => g[k] ?? null, setItem: (k, v) => { g[k] = String(v); }, removeItem: (k) => { delete g[k]; } };
const { PADRAO, falta, ler, lidas, procurado, recuperar } = await import('../web/src/preferencias.ts');
const guardar = (o) => { g['fay.preferencias'] = typeof o === 'string' ? o : JSON.stringify(o); }, poderes = { minha: { id: 'minha', jeito: 'troca', texto: 'x', frases: ['do meu jeito'] } };
beforeEach(() => { for (const k of Object.keys(g)) delete g[k]; });

test('campo inválido volta sozinho ao de fábrica, e os outros ficam', () => {
  guardar({ ...PADRAO, tema: 'nao-existe', letra: 99, destaque: 'azul', volta: 12, poderes }); const p = ler();
  assert.deepEqual([p.tema, p.letra, p.destaque], [PADRAO.tema, PADRAO.letra, PADRAO.destaque]); assert.equal(p.volta, 12); assert.deepEqual(p.poderes, poderes); assert.deepEqual(falta().sort(), ['destaque', 'letra', 'tema']);
});
test('todo valor de fábrica serve, e campo que falta não conta como estragado', () => {
  assert.deepEqual(lidas(PADRAO), { p: PADRAO, ruins: [] }); assert.deepEqual(lidas({ v: 9, letra: 16 }), { p: { ...PADRAO, letra: 16 }, ruins: [] });
  for (const x of [null, 'x', 3, []]) assert.deepEqual(lidas(x).p, PADRAO); assert.deepEqual(lidas({ v: 9, poderes: [], monitores: [1], somem: null, avisos: 'sim' }).ruins.sort(), ['avisos', 'monitores', 'poderes', 'somem']);
});
test('perdidas inteiras voltam da cópia, menos o que ele já escolheu depois', () => {
  for (const s of [null, '{quebrado']) { delete g['fay.preferencias.falta']; if (s) guardar(s); assert.deepEqual(ler(), PADRAO); assert.deepEqual(falta(), ['*']); }
  const r = recuperar({ ...PADRAO, letra: 12 }, { ...PADRAO, letra: 18, volta: 9, poderes, tema: 'rosa' }, ['*']);
  assert.deepEqual([r.p.letra, r.p.volta, r.p.tema, r.p.poderes], [12, 9, 'rosa', poderes]); assert.deepEqual(r.voltaram.sort(), ['poderes', 'tema', 'volta']);
  assert.deepEqual(recuperar(PADRAO, { ...PADRAO, tema: 'rosa', volta: 9 }, ['tema']).voltaram, ['tema']); assert.deepEqual(recuperar(PADRAO, { ...PADRAO, tema: 'nao-existe' }, ['*']).voltaram, [], 'cópia estragada não entra');
});
test('o que falta procurar sobrevive a fechar antes de o núcleo responder', () => {
  guardar({ ...PADRAO, tema: 'x' }); ler(); guardar(PADRAO); ler(); assert.deepEqual(falta(), ['tema']); procurado(); assert.deepEqual(falta(), []); ler(); assert.deepEqual(falta(), []);
});

test('o destaque passa de 3 no tema Claro, muda o mínimo, e nos outros fica como ele escolheu', async () => {
  const { contraste, destaqueEm } = await import('../web/src/contraste.ts');
  for (const cor of ['#ff4fb8', '#ffff00', '#00cfb5', '#ffffff']) for (const fundo of ['#dcdfe4', '#e6e8ec', '#f4f5f7']) assert.ok(contraste(destaqueEm('cinza-claro', cor), fundo) >= 3, cor + ' em ' + fundo);
  assert.equal(destaqueEm('taverna', '#ff4fb8'), '#ff4fb8'); assert.equal(destaqueEm('cinza-claro', '#105a95'), '#105a95');
});
