// Para onde a seta leva no quadro, e a ordem dos cartões ampliados.
import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carimbo, ordemDeLeitura, rodapeDaPilha, vizinho } from '../web/src/vizinhanca.ts';
const b = (id, x, y, w = 280, h = 180) => ({ id, x, y, w, h });
test('a ordem é a de leitura, mesmo com a fileira torta', () => {
  assert.deepEqual(ordemDeLeitura([b('d', 0, 300), b('b', 300, 0), b('a', 0, 20), b('c', 600, 40), b('e', 300, 310)]).map((c) => c.id), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(ordemDeLeitura([]), []);
});
test('a seta vai ao mais perto naquela direção, e para na beirada', () => {
  const l = [b('a', 0, 0), b('b', 400, 30), b('c', 320, 400), b('d', 0, 260)], vai = (de, d) => vizinho(l, l.find((c) => c.id === de), d)?.id ?? null;
  assert.deepEqual([vai('a', [1, 0]), vai('a', [0, 1]), vai('b', [-1, 0]), vai('d', [0, -1]), vai('c', [-1, 0])], ['b', 'd', 'a', 'a', 'd']);
  assert.deepEqual([vai('a', [-1, 0]), vai('a', [0, -1]), vai('b', [1, 0])], [null, null, null]);
});
test('a pilha diz quando um de dentro ganhou versão nova, até ser respondido ou guardado de novo', () => {
  const c = (criado, versao, veredito = null, terminal = 't') => ({ criado, versao, veredito, terminal }), diz = (l, em = 100) => rodapeDaPilha({ criado: em }, l)?.texto ?? null;
  assert.equal(diz([c(50, 1), c(60, 2)]), '2 sem resposta'); assert.equal(diz([c(50, 1), c(150, 2)]), '1 com versão nova'); assert.equal(diz([c(150, 2)], 200), '1 sem resposta');
  assert.equal(diz([c(150, 2, 'aprovado')]), null); assert.equal(diz([c(50, 1, null, null)]), null);
});
test('o carimbo separa a resposta dele do que a Fay fechou', () => {
  const r = (veredito, por) => ({ veredito, comentario: 'Já está no ar.', ...(por && { por }) }), diz = (veredito, ...respostas) => carimbo({ veredito, respostas });
  assert.deepEqual(diz('aprovado', r('aprovado')), { texto: 'Aprovado' });
  assert.equal(diz('aprovado', r('aprovado', 'fay')).texto, 'Aprovado, já feito'); assert.match(diz('aprovado', r('aprovado', 'fay')).dica, /Fay: Já está no ar\./);
  assert.equal(diz('rejeitado', r('rejeitado', 'fay')).texto, 'Rejeitado, não entrou');
  assert.deepEqual(diz('rejeitado', r('aprovado', 'fay'), r('rejeitado')), { texto: 'Rejeitado' }, 'ele mudou depois');
  assert.equal(diz('aprovado', r('aprovado', 'fay'), r(null)).texto, 'Aprovado, já feito', 'comentário não troca quem marcou');
});
