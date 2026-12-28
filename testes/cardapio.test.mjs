// O cardápio visual: ficha completa, demonstração presa à vitrine, e recusado fora do que se oferece.
import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emGrupos, escolher, fonteDe, NOMES, pedidoDe, RECURSOS } from '../web/src/cardapio/indice.ts';
import { interpretar } from '../web/src/comando.ts';

test('toda ficha está completa, e a demonstração não traz programa, endereço, emoji nem canto redondo fora da forma', () => {
  assert.equal(new Set(RECURSOS.map((r) => r.id)).size, RECURSOS.length); assert.ok(RECURSOS.length > 100, String(RECURSOS.length));
  for (const r of RECURSOS) {
    for (const k of ['nome', 'resumo', 'serve', 'evite', 'cena', 'css', 'fundo']) assert.ok(r[k].trim(), `${r.id} sem ${k}`);
    assert.doesNotMatch(r.cena, /<script|\son\w+=|https?:|javascript:|undefined|\bNaN\b/, r.id); assert.doesNotMatch(r.css, /@import|https?:|animation-play-state|undefined|NaN/, r.id);
    assert.doesNotMatch(r.nome + r.resumo + r.serve + r.evite + r.cena, /[\u2013\u2014]|\p{Extended_Pictographic}/u, r.id + ' tem travessão ou emoji');
    // A forma reta da tela só alcança o que passa pelas variáveis. Bolinha é 50%.
    for (const [, v] of r.css.matchAll(/border-radius:([^;}]+)/g)) assert.ok(/var\(--(r|forma)|^0$/.test(v) || /^50%/.test(v) || v === 'inherit', `${r.id}: border-radius ${v}`);
    const feitas = new Set([...r.css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1])), usadas = [...r.css.matchAll(/animation:([a-z]\w*)/g)].map((m) => m[1]);
    assert.ok(usadas.length, r.id + ' não se mexe'); assert.deepEqual(usadas.filter((n) => !feitas.has(n)), [], r.id);
    for (const [, d] of r.css.matchAll(/animation:\w+ ([\d.]+)s/g)) { const vezes = r.volta / d; assert.ok(Math.abs(vezes - Math.round(vezes)) < 0.001 && vezes >= 1, `${r.id}: laço de ${d} não cabe em ${r.volta}`); }
    assert.ok(r.quadro >= 0 && r.quadro < r.volta && r.volta >= 2.5 && r.volta <= 8, `${r.id}: ${r.quadro} de ${r.volta}`);
    if (r.situacao === 'em uso') assert.ok(r.onde.length, r.id + ' em uso, mas onde?');
  }
});
test('toda prateleira tem o que mostrar, e os grupos não perdem ninguém', () => {
  for (const p of Object.keys(NOMES)) assert.ok(escolher(RECURSOS, p).length >= 4, p);
  assert.equal(emGrupos(RECURSOS).flatMap((g) => g.d).length, RECURSOS.length); assert.match(fonteDe(RECURSOS.find((r) => r.fonte)).endereco, /^https:\/\/www\.instagram\.com\/p\/\w+/);
});
test('recusado só na prateleira dele, e a busca acha sem acento e pelo projeto', () => {
  const ids = (...a) => escolher(RECURSOS, ...a).map((r) => r.id), fora = ids('recusados');
  assert.ok(fora.length > 3); assert.ok(!ids('todos').some((i) => fora.includes(i))); assert.ok(ids('todos', 'tecnica').includes('tecnica')); assert.ok(ids('espera', 'fay').length); assert.deepEqual(ids('todos', 'zzz'), []);
});
test('o pedido vai numa linha, com o recado do dono, e pede o lugar antes de mudar', () => {
  const t = pedidoDe(RECURSOS[0], ' na loja\n só '); assert.doesNotMatch(t, /\n/); assert.match(t, /Meu recado: na loja só Antes de mudar/); assert.match(t, /web\/src\/cardapio\/botoes\.ts/); assert.doesNotMatch(pedidoDe(RECURSOS[0]), /Meu recado/);
});
test('por voz, "abre o cardápio" abre', () => { for (const f of ['Abre o cardápio.', 'mostra o cardápio visual']) assert.equal(interpretar(f, { terminais: [], projetos: [], atual: null })?.acao, 'cardapio'); });
