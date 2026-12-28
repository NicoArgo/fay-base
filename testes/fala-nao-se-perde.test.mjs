// O que ele falou ou escreveu não some nem vai ao lugar errado (vistoria de 24/12/2026, etapa 2). Só as peças puras.
import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PODE_SEGUIR, fecharFala, interpretar } from '../web/src/comando.ts';
import { criarGravador } from '../web/src/gravador.ts';
import { criarPrazo, soltar } from '../celular/src/entrega.ts';
import { recadoDaJanela, recadoDoCelular } from '../web/src/recado.ts';

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** A fila do aparelho, com o que o computador responde a cada recado. */
const cena = (recados, { abertos = ['a', 'b'], entregar = async () => {} } = {}) => {
  const s = { fila: recados.map(([t, texto]) => ({ t, texto })), foram: [], ligado: true };
  s.recusados = []; s.soltar = () => soltar({ chave: s, recusado: (f) => s.recusados.push(f.texto), fila: () => s.fila, tem: (f) => abertos.includes(f.t), ligado: () => s.ligado, tirar: (f) => { s.fila = s.fila.filter((x) => x !== f); }, entregar: async (f) => { await entregar(f, s); s.foram.push(f.texto); } });
  return s;
};
test('recado guardado só sai da fila depois de entregue, e o de terminal fechado fica', async () => {
  const s = cena([['a', '1'], ['fechado', '2'], ['b', '3']], { entregar: async (f, s) => { assert.ok(s.fila.includes(f), 'ainda guardado enquanto vai'); } });
  assert.deepEqual(await s.soltar(), { foram: 2, semTerminal: 1 }); assert.deepEqual(s.foram, ['1', '3']); assert.deepEqual(s.fila.map((f) => f.texto), ['2']);
});
test('falhou: fica no lugar, os outros terminais seguem, e a ordem dentro do mesmo terminal não se inverte', async () => {
  const s = cena([['a', '1'], ['a', '2'], ['b', '3']], { entregar: async (f) => { if (f.texto === '1') throw new Error('x'); } });
  await assert.rejects(s.soltar(), /x/); assert.deepEqual(s.foram, ['3']); assert.deepEqual(s.fila.map((f) => f.texto), ['1', '2']);
  const c = cena([['a', '1'], ['b', '2']], { entregar: async (_f, s) => { s.ligado = false; throw new Error('caiu'); } }); await assert.rejects(c.soltar(), /caiu/); assert.equal(c.fila.length, 2); assert.deepEqual(c.foram, []);
});
test('o computador que recusa não segura os de trás; o que não respondeu, sim', async () => {
  const s = cena([['a', 'grande demais'], ['a', '2']], { entregar: async (f) => { if (f.texto === 'grande demais') throw Object.assign(new Error('passa de 25 MB'), { recusou: true }); } });
  await s.soltar(); assert.deepEqual(s.recusados, ['grande demais']); assert.deepEqual(s.foram, ['2']); assert.deepEqual(s.fila.map((f) => f.texto), ['grande demais'], 'quem decide se sai é a tela, com o motivo');
});
test('duas religações seguidas não mandam o mesmo recado duas vezes', async () => {
  const s = cena([['a', '1'], ['b', '2']], { entregar: () => espera(20) }); await Promise.all([s.soltar(), s.soltar()]); assert.deepEqual(s.foram, ['1', '2']);
});
test('o prazo de desfazer só se cancela pelo desfazer; sair manda já, e o seguinte não apaga o anterior', async () => {
  const p = criarPrazo(), foi = [], por = (n, ms) => p.por(() => foi.push(n), ms);
  por('a', 20); await espera(40); assert.deepEqual(foi, ['a']); por('b', 20); assert.equal(p.desfazer(), true); await espera(40); assert.deepEqual(foi, ['a']); assert.equal(p.desfazer(), false);
  por('c', 5000); por('d', 5000); assert.deepEqual(foi, ['a', 'c']); assert.ok(p.pendente); p.ja(); p.ja(); assert.deepEqual(foi, ['a', 'c', 'd']); assert.ok(!p.pendente);
});

test('o fecho da fala decide igual no computador e no celular', () => {
  const f = (...t) => fecharFala(t), r = (...t) => fecharFala(t, true);
  assert.deepEqual(f('Arruma o botão da lateral.', 'Joga no quadro.'), { q: 'quadro', texto: 'Arruma o botão da lateral.' });
  assert.deepEqual(f('Anota no quadro: comprar cabo.'), { q: 'quadro', texto: 'Comprar cabo.' }); assert.deepEqual(f('Anota no quadro.'), { q: 'ditar' });
  assert.deepEqual(f('Segue o baile.'), { q: 'texto', texto: PODE_SEGUIR }); assert.deepEqual(f('Muda a cor.', 'É isso.'), { q: 'texto', texto: 'Muda a cor.' });
  assert.deepEqual(f('Muda a cor.', 'Cancela.'), { q: 'cancela', texto: 'Muda a cor.' }); assert.deepEqual(f('Anota no quadro: x.', 'Cancela.').q, 'cancela'); assert.deepEqual(f('Cancela.'), { q: 'nada', disse: true });
  assert.deepEqual(f(''), { q: 'nada', disse: false }); assert.deepEqual(f('É isso.'), { q: 'nada', disse: true }); assert.deepEqual(r('É isso.'), { q: 'texto', texto: 'É isso.' }); assert.deepEqual(r('Pode enviar.'), { q: 'texto', texto: 'Pode enviar.' }); assert.deepEqual(r('Cancela.'), { q: 'nada', disse: true });
});
test('título de terminal só desvia o pedido escrito igual ou com pausa; nome de projeto segue tolerante', () => {
  const t = (id, projeto, titulo) => ({ id, projeto, titulo, pasta: '/' + projeto, dormindo: false, desde: 1 }), c = { terminais: [t('1', 'Fay', 'Testes'), t('2', 'Covil', 'Tela'), t('3', 'Jardim', '')], projetos: [], atual: '2' };
  assert.deepEqual(interpretar('Teste de novo o botão.', c), { acao: 'escrever', t: '2', texto: 'Teste de novo o botão.' });
  assert.deepEqual(interpretar('Teste, roda de novo.', c), { acao: 'escrever', t: '1', texto: 'Roda de novo.' }); assert.equal(interpretar('Testes roda de novo.', c).t, '1'); assert.equal(interpretar('Jardin roda os testes.', c).t, '3');
});
test('microfone que cai no meio: o que já se gravou sai, e pedir o som não espera para sempre', async () => {
  // O gravador do navegador para sozinho quando a trilha acaba, e um segundo stop() dá erro.
  globalThis.MediaRecorder = class { state = 'inactive'; start() { this.state = 'recording'; } stop() { if (this.state === 'inactive') throw new Error('InvalidStateError'); this.state = 'inactive'; queueMicrotask(() => { this.ondataavailable({ data: new Blob(['oi']) }); this.onstop?.(); }); } };
  const g = criarGravador({}, {}); g.g.stop(); await espera(5); const som = await Promise.race([g.som(), espera(200)]); assert.equal(await som?.text(), 'oi'); g.parar(); assert.equal(await (await g.som()).text(), 'oi');
  const n = criarGravador({}, {}); assert.equal(await (await n.som()).text(), 'oi');
});
test('o que veio da voz vai dito como falado, e o que ele leu e clicou, não: sem isto o "sim" ouvido valeria para apagar e gastar', () => {
  assert.deepEqual(recadoDaJanela('a', 'sim', false), { t: 'a', texto: 'sim', forcar: false, falado: true }); assert.equal(recadoDaJanela('a', 'sim', true).falado, false);
  assert.equal(recadoDoCelular('a', 'sim', { anexos: [], n: '1', falado: true }).falado, true); assert.ok(!('falado' in recadoDoCelular('a', 'sim', { anexos: [], falado: false })));
});
