// Três toques na tecla da FAY entram no modo treino; um e dois seguem abrindo e fechando o microfone.
import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contarToques } from '../web/src/toques.ts';

const ler = (...h) => { const c = contarToques(); return h.map((x) => c(100000 + x)); };
test('três seguidos entram; devagar, são só liga e desliga', () => {
  assert.deepEqual(ler(0, 300, 600), ['primeiro', 'mais', 'tres']);
  assert.deepEqual(ler(0, 900, 1800, 2700), ['primeiro', 'mais', 'mais', 'mais']);
  assert.deepEqual(ler(0, 5000), ['primeiro', 'primeiro']);
});
test('fora de ordem conta igual; o quarto sobra; segurar a tecla não é toque; e recomeça depois', () => {
  assert.deepEqual(ler(300, 0, 600), ['primeiro', 'mais', 'tres']);
  assert.deepEqual(ler(0, 300, 600, 900, 3000), ['primeiro', 'mais', 'tres', 'sobra', 'primeiro']);
  assert.deepEqual(ler(0, 35, 70, 105).filter((q) => q === 'tres'), []);
});
