import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abrirChave, acaso, atenderChamada, b64, chamar, cifrarAviso, de64, guardarChave, idDe, lerSaudacao, novaChave, publicaDe } from '../nucleo/fio.mjs';

async function ligados({ segredoCel = null, segredoPc = null, pcFalso = false, celFalso = false } = {}) {
  const pc = await novaChave(true), cel = await novaChave(), outro = await novaChave();
  const c = await chamar(celFalso ? outro : cel, await publicaDe(pc), segredoCel), oi = lerSaudacao(c.quadro);
  if (celFalso) oi.est = await publicaDe(cel); // diz ser o celular pareado sem ter a chave dele
  const a = await atenderChamada(pcFalso ? outro : pc, oi, segredoPc);
  return { doCel: await c.fechar(a.quadro), doPc: a.canal };
}
const passar = async (de, para, m) => { const q = []; await de.enviar(m, (x) => q.push(x)); let r; for (const x of q) r = await para.receber(x); return { r, q }; };

test('os dois lados se entendem, inclusive em mensagem grande e nas duas direções ao mesmo tempo', async () => {
  const { doCel, doPc } = await ligados(), grande = 'ção'.repeat(700000);
  assert.deepEqual((await passar(doCel, doPc, { op: 'olá' })).r, { op: 'olá' });
  const g = await passar(doPc, doCel, { grande }); assert.equal(g.r.grande, grande); assert.ok(g.q.length > 3);
  const q = []; await Promise.all([1, 2, 3, 4].map((n) => doPc.enviar({ n }, (x) => q.push(x)))); const v = []; for (const x of q) v.push((await doCel.receber(x)).n); assert.deepEqual(v, [1, 2, 3, 4]);
});
test('não abre: computador falso, celular falso, segredo do QR errado, repetida e adulterada', async () => {
  const s = acaso(16);
  for (const caso of [{ pcFalso: true }, { celFalso: true }, { segredoCel: s, segredoPc: acaso(16) }, { segredoCel: s }]) { const { doCel, doPc } = await ligados(caso); await assert.rejects(passar(doCel, doPc, 1)); }
  assert.equal((await passar(...Object.values(await ligados({ segredoCel: s, segredoPc: s })), 1)).r, 1);
  const { doCel, doPc } = await ligados(), { q } = await passar(doCel, doPc, 'paga'); await assert.rejects(doPc.receber(q[0]), 'repetida');
  const b = await ligados(), l = []; await b.doCel.enviar('x', (x) => l.push(x)); l[0][5] ^= 1; await assert.rejects(b.doPc.receber(l[0]));
});
test('o que passa pelo ponto de encontro não mostra o texto', async () => {
  const { doCel, doPc } = await ligados(), { q } = await passar(doCel, doPc, { texto: 'segredo do Jardim' });
  assert.ok(!Buffer.from(q[0]).toString('latin1').includes('Jardim'));
});
test('a chave do computador vai e volta do arquivo; a do celular não sai do navegador', async () => {
  const pc = await novaChave(true), volta = await abrirChave(JSON.parse(JSON.stringify(await guardarChave(pc))));
  assert.equal(await publicaDe(volta), await publicaDe(pc)); assert.match(await idDe(await publicaDe(pc)), /^[\w-]{22}$/);
  await assert.rejects(guardarChave(await novaChave()));
  assert.deepEqual([...de64(b64(new Uint8Array([0, 250, 255])))], [0, 250, 255]);
});
test('o aviso cifrado abre com a chave do aparelho', async () => {
  const ap = await novaChave(true), pub = await publicaDe(ap), auth = acaso(16), c = await cifrarAviso({ p256dh: pub, auth }, { titulo: 'Oi' });
  const sal = c.slice(0, 16), deles = c.slice(21, 86), resto = c.slice(86), e = new TextEncoder();
  const hk = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  const s = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', deles, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, ap.privateKey, 256));
  const ikm = await hk(de64(auth), s, Buffer.concat([e.encode('WebPush: info\0'), de64(pub), deles]), 32);
  const k = await crypto.subtle.importKey('raw', await hk(sal, ikm, e.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
  const claro = Buffer.from(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hk(sal, ikm, e.encode('Content-Encoding: nonce\0'), 12) }, k, resto));
  assert.equal(claro.at(-1), 2); assert.deepEqual(JSON.parse(claro.subarray(0, -1)), { titulo: 'Oi' });
});
