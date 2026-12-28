// Arrastar para mudar a ordem: a conta, sem a tela.
import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abrirEspaco, mover } from '../web/src/ordem.ts';

const F = [0, 1, 2, 3].map((n) => ({ topo: n * 34, altura: 34 }));
test('parada, ninguém se mexe; a vizinha cede quando a borda passa do meio dela', () => {
  for (let n = 0; n < 4; n++) assert.deepEqual(abrirEspaco(F, n, n * 34), { para: n, desloca: [0, 0, 0, 0] });
  assert.equal(abrirEspaco(F, 0, 16).para, 0); assert.deepEqual(abrirEspaco(F, 0, 18), { para: 1, desloca: [0, -34, 0, 0] });
  assert.deepEqual(abrirEspaco(F, 3, 40), { para: 1, desloca: [0, 34, 34, 0] });
  // Perto das pontas já vale: não precisa encostar.
  assert.equal(abrirEspaco(F, 2, 12).para, 0); assert.equal(abrirEspaco(F, 1, 92).para, 3);
});
test('mover leva só a escolhida, e não muda a lista de quem chamou', () => {
  const l = ['a', 'b', 'c']; assert.deepEqual(mover(l, 0, 2), ['b', 'c', 'a']); assert.deepEqual(mover(l, 2, 0), ['c', 'a', 'b']); assert.deepEqual(mover(l, 1, 9), ['a', 'c', 'b']); assert.deepEqual(l, ['a', 'b', 'c']);
});
