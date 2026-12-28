import './casa.mjs';
import assert from 'node:assert/strict';
import { juntarFoto } from '../web/src/carga.ts';
import { test } from 'node:test';
import { escolher, parado, pedeSegurar, sobra } from '../web/src/selecao.ts';

const l = ['a', 'b', 'c', 'd', 'e'], ctrl = { ctrl: true, shift: false }, shift = { ctrl: false, shift: true };
test('Ctrl soma e tira; Shift pega o intervalo, nos dois sentidos', () => {
  assert.deepEqual(escolher(['a'], l, 'c', 'a', ctrl), ['a', 'c']); assert.deepEqual(escolher(['a', 'c'], l, 'a', 'c', ctrl), ['c']);
  assert.deepEqual(escolher(['a'], l, 'd', 'b', shift), ['b', 'c', 'd'], 'Shift troca a escolha'); assert.deepEqual(escolher([], l, 'a', 'c', shift), ['a', 'b', 'c']);
  assert.deepEqual(escolher(['a'], l, 'd', 'c', { ctrl: true, shift: true }), ['a', 'c', 'd'], 'os dois juntos somam');
  assert.deepEqual(escolher(['a'], l, 'd', 'sumiu', shift), ['d'], 'âncora que fechou');
});
test('parado não corta trabalho, e terminal comum não conta', () => {
  for (const estado of ['pronto', 'terminou', 'dormindo']) assert.equal(parado({ estado, avisa: true }), true, estado);
  for (const estado of ['trabalhando', 'espera', 'iniciando', 'erro']) assert.equal(parado({ estado, avisa: true }), false, estado);
  assert.equal(parado({ estado: 'pronto', avisa: false }), false, 'pode haver um servidor rodando nele');
});
test('segurar é para vários, ou para quem está no meio de uma resposta', () => {
  const um = (estado) => ({ estado });
  assert.equal(pedeSegurar([um('pronto')]), false); assert.equal(pedeSegurar([um('trabalhando')]), true); assert.equal(pedeSegurar([um('dormindo'), um('dormindo')]), true); assert.equal(pedeSegurar([]), false);
});
test('fechado o atual, a tela vai ao vizinho que ficou', () => {
  assert.equal(sobra(l, 'c', new Set(['c', 'd'])), 'e'); assert.equal(sobra(l, 'e', new Set(['d', 'e'])), 'c');
  assert.equal(sobra(l, 'a', new Set(['b'])), 'a', 'o atual ficou'); assert.equal(sobra(l, 'a', new Set(l)), null);
});

test('a foto inicial e os avisos que chegam junto dela: ninguém some, e vale o mais novo', () => {
  const t = (id, estado) => ({ id, estado }), j = (foto, v) => juntarFoto(foto, new Map(v)).map((x) => x.id + ':' + x.estado).join(' ');
  assert.equal(j([t('a', 'iniciando'), t('b', 'pronto')], []), 'a:iniciando b:pronto'); assert.equal(j([t('a', 'iniciando'), t('b', 'pronto')], [['a', t('a', 'pronto')]]), 'a:pronto b:pronto', 'a foto atrasada não volta o estado');
  assert.equal(j([t('a', 'pronto')], [['c', t('c', 'iniciando')]]), 'a:pronto c:iniciando', 'aberto depois da foto'); assert.equal(j([t('a', 'pronto'), t('b', 'pronto')], [['a', null]]), 'b:pronto', 'fechado depois da foto');
});
