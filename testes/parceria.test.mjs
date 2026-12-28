// O que passa de um agente para o outro: o corte não pode transformar uma fala em ok escrito.
import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FALADO } from '../nucleo/marcas.mjs';
import { trecho } from '../nucleo/parceria.mjs';

test('fala longa é cortada e continua marcada como fala; a escrita segue sem marca', () => {
  const t = trecho([{ quem: 'dono', texto: 'pode apagar ' + 'a'.repeat(3000) + ' ' + FALADO }, { quem: 'agente', texto: 'certo' }, { quem: 'dono', texto: 'pode' }]).split('\n\n');
  assert.ok(t[0].includes('(cortado)') && t[0].endsWith(FALADO)); assert.equal(t[2], 'Dono: pode');
});
