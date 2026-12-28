import './casa.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Pensador } from '../nucleo/pensador.mjs';
import { aplicarLance, legais, posicaoInicial } from '../nucleo/hexdrez/hexdrez.ts';
const p = new Pensador(); after(() => p.parar());
const inicio = (estilo) => ({ tab: posicaoInicial(estilo), vez: 'osso', ep: [], roques: [], estilo });

/** A soma do que foi copiado, e o commit do Covil de onde veio: sem o Covil ao lado o teste era pulado, e a cópia podia mudar sozinha. */
const copia = JSON.parse(readFileSync(new URL('../nucleo/hexdrez/copia.json', import.meta.url), 'utf8')), somaDe = (x) => createHash('sha256').update(x).digest('hex');
test('as regras do Hexdrez são a cópia guardada, sem mexida daqui', () => {
  for (const [a, s] of Object.entries(copia.soma)) assert.equal(somaDe(readFileSync(new URL('../nucleo/hexdrez/' + a, import.meta.url))), s, `${a} mudou: a regra muda no Covil, copia para nucleo/hexdrez/ e refaz a soma em copia.json`);
});
test('devolve lance que vale, sem travar quem pediu', async () => {
  let voltas = 0; const relogio = setInterval(() => voltas++, 10); const pos = inicio('glinski');
  const [a, b] = await Promise.all([p.pensar(pos, {}, 300), p.pensar(inicio('quatro-maos'), {}, 300)]); clearInterval(relogio);
  assert.ok(legais(pos)[a.de].includes(a.para)); assert.ok(b.de); assert.ok(voltas > 20, 'o núcleo seguiu vivo: ' + voltas); assert.ok(aplicarLance(pos, a).pos);
});
test('posição estragada vira null, e a próxima ainda sai', async () => {
  assert.equal(await p.pensar(null, {}), null); assert.equal(await p.pensar({ tab: { zz: { t: 'x', l: 'y' } }, vez: 'nada' }, {}, 100), null);
  assert.ok((await p.pensar(inicio('mini'), {}, 100)).de);
});
test('parar no meio responde null em vez de deixar a mesa esperando', async () => { const r = p.pensar(inicio('glinski'), {}, 3000); setTimeout(() => p.parar(), 150); assert.equal(await r, null); });
