// A imagem paga: o que custa, o teto e, mais que tudo, o que nunca pode gastar. Google e Antigravity de mentira, neste computador.
import './casa.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CHAVE_BOA, ligarGoogle } from './google-falso.mjs';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-pagas-')), pasta = path.join(dir, 'jogo'), fay = path.join(dir, 'fay'); mkdirSync(pasta); mkdirSync(fay);
const google = await ligarGoogle(); after(() => google.fechar());
Object.assign(process.env, { FAY_DIR: fay, FAY_PASTA_AGY: path.join(dir, 'agy'), FAY_AGY: fileURLToPath(new URL('./agy-falso.sh', import.meta.url)), FAY_BANANA: google.endereco });
const { Imagens } = await import('../nucleo/imagens.mjs'), { Gasto, PRECO, custoReal, estimar, mesDe } = await import('../nucleo/gasto.mjs'), { endereco, pedirImagem } = await import('../nucleo/banana_api.mjs');
const avisos = [], GASTO = path.join(fay, 'gasto.json');
const nova = () => new Imagens({ projetos: () => [], aviso: (...a) => avisos.push(a.join(' ')) });
const ate = async (f, oque) => { for (let n = 0; n < 200; n++) { if (f()) return; await new Promise((ok) => setTimeout(ok, 30)); } throw new Error('não chegou: ' + oque); };
const quieto = () => new Promise((ok) => setTimeout(ok, 300));
/** Uma FAY limpa, com a cota já acabada e estes prompts esperando na fila. */
async function semCota(...prompts) {
  const im = nova(); for (const i of [...im.itens]) { if (i.estado !== 'parado') im.cancelar(i.id); im.tirar(i.id); }
  im.gasto.lancamentos = []; im.ajustarPaga({ chave: CHAVE_BOA, teto: 5 });
  const l = im.acrescentar({ pasta, lista: 'T', itens: ['SEMCOTA', ...prompts].map((prompt) => ({ titulo: prompt, prompt })) }).map((id) => im.achar(id));
  im.gerar(l.map((i) => i.id)); await ate(() => im.semCota, 'pausa'); return [im, ...l.slice(1)];
}
const preco = (...l) => l.reduce((s, i) => s + estimar({ ...i, tamanho: i.tamanho ?? '1K' }), 0);

test('a conta: estima para cima, acerta pelo que o Google diz, e o mês vira', () => {
  assert.ok(estimar({ prompt: 'x'.repeat(2000), tamanho: '1K' }) > PRECO.imagem['1K']); assert.ok(estimar({ tamanho: '2K' }) > estimar({ tamanho: '1K' })); assert.ok(estimar({ tamanho: '1K', refs: ['a', 'b', 'c'] }) > estimar({ tamanho: '1K' }));
  assert.equal(custoReal(null, '1K'), null); assert.equal(custoReal({ total_output_tokens: 0 }, '1K'), null);
  assert.ok(Math.abs(custoReal({ total_output_tokens: 1120, output_tokens_by_modality: [{ modality: 'image', tokens: 1120 }] }, '1K') - 0.0336) < 1e-9);
  assert.ok(custoReal({ total_output_tokens: 10 }, '1K') >= 0.0336, 'imagem que saiu nunca conta menos que o preço dela');
  const g = new Gasto(path.join(dir, 'g1.json')), jan = new Date(2027, 0, 31, 23, 59).getTime(), fev = new Date(2027, 1, 1, 0, 1).getTime(); g.porTeto(0.1);
  g.reservar(0.06, jan); assert.throws(() => g.reservar(0.05, jan), /teto/); g.reservar(0.04, jan); assert.throws(() => g.reservar(0.01, jan), /teto/, 'cheio até a borda');
  assert.equal(mesDe(fev), '2027-02'); g.reservar(0.06, fev); assert.ok(Math.abs(g.doMes(fev) - 0.06) < 1e-9);
  assert.ok(Math.abs(new Gasto(path.join(dir, 'g1.json')).doMes(jan) - 0.1) < 1e-9, 'sobrevive a reiniciar'); for (const v of [-1, 101, NaN, 'x']) assert.throws(() => g.porTeto(v));
});
test('registro ilegível trava o gasto, em vez de virar zero', () => {
  const a = path.join(dir, 'g2.json'); writeFileSync(a, '{"teto": 5, "lanc'); const g = new Gasto(a); assert.equal(g.ilegivel, true); assert.throws(() => g.reservar(0.01), /ilegível/); g.porTeto(3); g.reservar(0.01);
});
test('nada paga sozinho: nem a pausa, nem gerar, nem continuar, nem reiniciar', async () => {
  const [im, a] = await semCota('um'), n = google.pedidos.length; await quieto(); assert.equal(google.pedidos.length, n);
  assert.throws(() => im.pagar([a.id]), /valor/, 'sem o valor visto, não paga'); assert.throws(() => im.pagar([a.id], 0.01), /mudou/);
  const [im2, d] = await semCota('DEMORA'); im2.pagar([d.id], preco(d)); await ate(() => google.pedidos.length === n + 1, 'saiu'); const outra = nova();
  await quieto(); assert.equal(google.pedidos.length, n + 1, 'reiniciar pagou de novo'); assert.equal(outra.achar(d.id).pagar, undefined); assert.ok(outra.gasto.doMes() > 0, 'a que estava no meio conta');
  im2.desligar(); await ate(() => im2.gerando === null, 'fim'); outra.desligar(); assert.equal(d.estado, 'fila');
});
test('com cota do plano não se paga; sem chave também não', async () => {
  const im = nova(); for (const i of [...im.itens]) if (i.estado === 'fila') im.cancelar(i.id); im.continuar(); const [id] = im.acrescentar({ pasta, itens: [{ titulo: 'x', prompt: 'y' }] }); assert.throws(() => im.pagar([id], 9), /Ainda há cota/);
  const [im2, a] = await semCota('um'); im2.ajustarPaga({ chave: '' }); assert.equal(existsSync(path.join(fay, 'banana-chave.json')), false); assert.equal(im2.publico().paga.pode, false); assert.throws(() => im2.pagar([a.id], 9), /chave/); assert.throws(() => im2.ajustarPaga({ chave: 'com espaço no meio' }));
});
test('paga só a escolhida, com o pedido certo; a outra segue esperando a cota', async () => {
  const [im, a, b] = await semCota('um porquinho', 'outra'), n = google.pedidos.length; im.editar(a.id, { formato: '3:2', tamanho: '2K' });
  im.pagar([a.id], preco(a)); assert.throws(() => im.pagar([a.id], 9), /Nenhuma/, 'clique dobrado'); await ate(() => a.versoes.length === 1, 'imagem'); await quieto();
  assert.equal(google.pedidos.length, n + 1); assert.equal(b.estado, 'fila'); assert.ok(im.semCota); const p = google.pedidos.at(-1);
  assert.deepEqual(p.response_format, { type: 'image', mime_type: 'image/png', image_size: '2K', aspect_ratio: '3:2' }); assert.equal(p.store, false); assert.equal(p.model, 'gemini-nano-banana-3'); assert.equal(p.input[0].text, 'um porquinho');
  assert.equal(a.versoes[0].certo, true); assert.ok(Math.abs(im.gasto.doMes() - a.versoes[0].custo) < 1e-9); assert.equal(im.publico().cota.usadas, 0, 'paga não entra na cota do plano');
  im.referencia(b.id, { arquivo: a.versoes[0].arquivo }); im.pagar([b.id], preco(b)); await ate(() => b.versoes.length === 1, 'com referência'); assert.equal(google.pedidos.at(-1).input[1].mime_type, 'image/png');
});
test('o teto vale para o lote inteiro e para dois cliques seguidos', async () => {
  const [im, a, b] = await semCota('DEMORA', 'dois'), n = google.pedidos.length; im.ajustarPaga({ teto: preco(a) + 0.01 });
  assert.throws(() => im.pagar([a.id, b.id], 9), /teto/); assert.equal(google.pedidos.length, n); im.pagar([a.id], 9); assert.throws(() => im.pagar([b.id], 9), /teto/);
  await ate(() => google.pedidos.length === n + 1, 'saiu'); im.cancelar(a.id); await ate(() => a.estado === 'parado', 'cancelou'); assert.match(a.erro, /conta como gasta/); assert.ok(im.gasto.doMes() > 0);
});
for (const [prompt, diz, conta] of [['SALDO', /saldo/, false], ['ESPERE', /esperar/, false], ['RUIM', /400/, false], ['CAIU', /caiu/, true], ['CORTADA', /Não veio/, true], ['FILTRO', /safety/, true], ['SEMUSO', null, true]])
  test(`${prompt}: ${conta ? 'conta como gasta' : 'não conta'}, um pedido só, e nada tenta de novo`, async () => {
    const [im, a, b] = await semCota(prompt, 'seguinte'), n = google.pedidos.length; im.pagar([a.id, b.id], preco(a, b)); await ate(() => a.estado !== 'fila' && a.estado !== 'gerando', 'fim'); await quieto(); await ate(() => im.gerando === null, 'parou');
    assert.equal(google.pedidos.filter((p) => p.input[0].text === prompt).length >= 1, true); const so = google.pedidos.slice(n).filter((p) => p.input[0].text === prompt).length; assert.equal(so, 1);
    if (diz) { assert.equal(a.estado, 'falha'); assert.match(a.erro, diz); } else assert.equal(a.versoes[0].certo, false);
    const pagouB = b.versoes.length ? b.versoes[0].custo : 0; assert.equal(im.gasto.doMes() - pagouB > 1e-6, conta); if (['SALDO', 'ESPERE', 'CAIU'].includes(prompt)) { assert.equal(b.versoes.length, 0, 'a seguinte não devia sair'); assert.equal(b.estado, 'fila'); }
  });
test('sem rede não conta, e o prazo conta', async () => {
  const p = { chave: CHAVE_BOA, prompt: 'DEMORA', tamanho: '1K' }; await assert.rejects(pedirImagem({ ...p, prazo: 200 }), (e) => e.cobrado === true);
  const morto = await ligarGoogle(); morto.fechar(); process.env.FAY_BANANA = morto.endereco; await assert.rejects(pedirImagem(p), (e) => e.cobrado === false); process.env.FAY_BANANA = google.endereco;
});
test('a chave só vai ao Google: a variável de teste não vale fora do teste, nem para outro computador', () => {
  process.env.FAY_BANANA = 'http://exemplo.com/'; assert.equal(endereco(), null); process.env.FAY_BANANA = google.endereco;
  delete process.env.FAY_DIR; assert.match(endereco(), /^https:\/\/generativelanguage\.googleapis\.com\//); process.env.FAY_DIR = fay;
});
test('a chave não aparece em tela, registro, lista nem gasto, e mora num arquivo só do dono', async () => {
  const [im, a] = await semCota('RUIM'); im.pagar([a.id], preco(a)); await ate(() => a.estado === 'falha', 'falhou');
  assert.ok(!JSON.stringify(im.publico()).includes(CHAVE_BOA)); assert.ok(avisos.length && !avisos.join().includes(CHAVE_BOA));
  const com = readdirSync(fay).filter((n) => statSync(path.join(fay, n)).isFile() && readFileSync(path.join(fay, n), 'utf8').includes(CHAVE_BOA)); assert.deepEqual(com, ['banana-chave.json']); assert.equal(statSync(path.join(fay, 'banana-chave.json')).mode & 0o777, 0o600);
  assert.ok(existsSync(GASTO)); const { copiar, PASTA_COPIAS } = await import('../nucleo/copia.mjs'); const dia = copiar(); assert.ok(!readdirSync(path.join(PASTA_COPIAS, dia)).some((n) => /banana|gasto/.test(n)), 'entrou na cópia');
});
