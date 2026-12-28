import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Conversa, frasesProntas, lerPedido } from '../nucleo/conversa.mjs';
import { comandoDaConversa, pareceEco } from '../web/src/comando.ts';

const programa = fileURLToPath(new URL('./claude-falso.sh', import.meta.url));
const nova = () => new Conversa(() => ({ programa, env: process.env, cwd: '/', mcp: {}, contexto: { terminais: [], projetos: ['covil'] } }));

test('a frase sai assim que fica pronta, e nada se perde', async () => {
  assert.deepEqual(frasesProntas('Boa ideia. O furo é outro: vers'), { frases: ['Boa ideia.'], resto: 'O furo é outro: vers' });
  assert.deepEqual(frasesProntas('Custa 2.50 por'), { frases: [], resto: 'Custa 2.50 por' });
  const c = nova(), ditas = [], quando = []; const t = Date.now();
  await c.falar('ver ideias soltas', (f) => { ditas.push(f); quando.push(Date.now() - t); });
  assert.equal(ditas.length, 3); assert.match(ditas[0], /Entendi a ideia 1/); assert.ok(quando[0] < quando[2], 'a primeira não esperou a última');
  await c.falar('no quadro', (f) => ditas.push(f)); assert.match(ditas[3], /ideia 2/, 'a mesma conversa continua');
  const p = await c.virarPedido(); assert.equal(p.projeto, 'covil'); assert.match(p.pedido, /ver ideias soltas no quadro.*Pronto quando/); c.esquecer();
});
test('caiu no meio: diz, e a fala seguinte religa', async () => {
  const c = nova(); await assert.rejects(c.falar('cai', () => {}), /caiu/); const d = []; await c.falar('de novo', (f) => d.push(f)); assert.equal(d.length, 3); c.esquecer();
  await assert.rejects(nova().virarPedido(), /não conversamos/);
});
test('pedido com texto em volta, ou sem JSON', () => {
  assert.deepEqual(lerPedido('Aqui: {"projeto":"covil","pedido":"Faz X"} pronto'), { projeto: 'covil', pedido: 'Faz X' });
  assert.deepEqual(lerPedido('Faz X'), { projeto: '', pedido: 'Faz X' }); assert.throws(() => lerPedido(' '));
});
test('comandos da conversa são a frase inteira', () => {
  for (const f of ['Vira pedido.', 'Fay, transforma em pedido', 'Pode virar pedido.', 'Monta o pedido.']) assert.equal(comandoDaConversa(f), 'pedido', f);
  for (const f of ['Encerra a conversa.', 'Tchau, Fay.', 'Chega de conversa']) assert.equal(comandoDaConversa(f), 'encerrar', f);
  for (const f of ['O pedido do cliente chegou.', 'Quando vira pedido ele some?', 'Dei tchau para o projeto.']) assert.equal(comandoDaConversa(f), null, f);
});
test('o som dela voltando pelo microfone não conta como fala dele', () => {
  const dela = 'Quadro é bom: você bate o olho e vê tudo de uma vez.';
  assert.equal(pareceEco('Você bate o olho e vê tudo.', dela), true); assert.equal(pareceEco('Mas eu quero ver no celular.', dela), false); assert.equal(pareceEco('Não.', dela), false);
});
test('mudar para a Dora no meio: a resposta em curso termina, e a seguinte já é dela, na mesma conversa', async () => {
  const { jeito } = await import('../nucleo/conversa.mjs'); let dora = false; const vistos = [];
  const c = new Conversa(() => { vistos.push(dora); return { programa, env: process.env, cwd: '/', mcp: {}, contexto: { terminais: [], projetos: [], dora } }; });
  const d = [], indo = c.falar('uma ideia', (f) => d.push(f)); dora = true; c.trocarJeito(); await indo; assert.equal(d.length, 3, 'não cortou');
  await c.falar('outra', () => {}); await c.falar('mais uma', () => {}); assert.deepEqual(vistos, [false, true]); assert.equal(c.ids.size, 1); c.esquecer();
  const x = { terminais: [], projetos: [] }; assert.match(jeito({ ...x, dora: true }), /curta e grossa/); assert.doesNotMatch(jeito({ ...x, dora: true }), /Sarcástica|chamado de Ana|guardar_momento/); assert.match(jeito(x), /Sarcástica/); assert.doesNotMatch(jeito(x), /Dora/);
});
