// O que o painel de gasto do quadro oferece para arquivar, e de quem é cada página viva.
import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cheio, daPaginaViva, pesados, resolvidos, velhos } from '../web/src/peso.ts';

const agora = 1e12, dia = 864e5, c = (id, x = {}) => ({ id, tipo: 'imagem', veredito: null, criado: agora, ...x });
test('resolvido tem veredito; parado é o que espera há mais de sete dias, e a nota do dono nunca entra', () => {
  const l = [c('a', { veredito: 'aprovado', criado: agora - 30 * dia }), c('b', { criado: agora - 8 * dia }), c('c', { criado: agora - 6 * dia }), c('n', { tipo: 'nota', criado: agora - 90 * dia })];
  assert.deepEqual(resolvidos(l).map((x) => x.id), ['a']); assert.deepEqual(velhos(l, agora).map((x) => x.id), ['b']); assert.deepEqual([cheio(60), cheio(61)], [false, true]);
});
test('os pesados vêm do maior ao menor, sem os que não ocupam nada; a página viva acha o cartão dela', () => {
  const l = [c('a'), c('b'), c('p1', { tipo: 'pagina', pagina: '/x.html' }), c('p2', { tipo: 'pagina', endereco: 'http://localhost:5173/loja' })];
  assert.deepEqual(pesados(l, { cartoes: { a: 5, b: 9 }, total: 14, outros: 0 }, 8).map((x) => x.id), ['b', 'a']);
  const v = (url) => daPaginaViva({ url, cpu: 1, mb: 1 }, l)?.id; assert.deepEqual([v('fay-pagina://p1/x.html?v=1'), v('http://localhost:5173/outra'), v('fay-pagina://sumiu/x.html')], ['p1', 'p2', undefined]);
});
