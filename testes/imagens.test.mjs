// O modo Imagens por baixo da tela: a lista, a fila, a cota e o que nunca pode acontecer. Antigravity de mentira.
import './casa.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-imagens-')), pasta = path.join(dir, 'jogo'); mkdirSync(pasta);
process.env.FAY_DIR = path.join(dir, 'fay'); process.env.FAY_PASTA_AGY = path.join(dir, 'agy'); process.env.FAY_AGY = fileURLToPath(new URL('./agy-falso.sh', import.meta.url));
mkdirSync(process.env.FAY_DIR);
const { Imagens, PASTA_IMAGENS, nomeDeArquivo, voltaDaCota, contaDaCota, JANELA, LIMITE_VISTO } = await import('../nucleo/imagens.mjs');
const nova = () => new Imagens({ projetos: () => [{ pasta, nome: 'Jogo', cor: '#ff7800' }] });
const ate = async (f, oque) => { for (let n = 0; n < 200; n++) { if (f()) return; await new Promise((ok) => setTimeout(ok, 50)); } throw new Error('não chegou: ' + oque); };
const pedidos = () => { try { return readFileSync(path.join(dir, 'agy/pedidos.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; } };
const por = (im, prompt, mais = {}) => im.achar(im.acrescentar({ pasta, lista: 'Teste', itens: [{ titulo: 'Pedra rúnica', prompt, ...mais }] })[0]);

test('gera com o prompt exato, o formato e crédito pago desligado; aprovar leva ao projeto sem passar por cima', async () => {
  const im = nova(), i = por(im, 'a stone\n"device"', { formato: '3:2' });
  assert.equal(pedidos().length, 0, 'pôr na lista não gera');
  im.gerar([i.id]); await ate(() => i.versoes.length === 1, 'imagem');
  const [p] = pedidos(); assert.equal(p.ajustes.useG1Credits, false); assert.match(p.pedido, /AspectRatio: 3:2/); assert.ok(p.pedido.includes('-----PROMPT-----\na stone\n"device"\n-----PROMPT-----'));
  assert.equal(i.versoes[0].mudou, false); assert.equal(i.estado, 'parado');
  mkdirSync(path.join(pasta, 'arte-gerada')); writeFileSync(path.join(pasta, 'arte-gerada/pedra-runica.png'), 'do dono');
  const { salvo } = im.aprovar(i.id, i.versoes[0].arquivo); assert.equal(path.basename(salvo), 'pedra-runica-2.png'); assert.equal(readFileSync(path.join(pasta, 'arte-gerada/pedra-runica.png'), 'utf8'), 'do dono');
  assert.equal(im.aprovar(i.id, i.versoes[0].arquivo).salvo, salvo, 'aprovar de novo não repete o arquivo');
  const r = por(im, 'variation'); im.referencia(r.id, { arquivo: i.versoes[0].arquivo }); im.gerar([r.id]); await ate(() => r.versoes.length === 1, 'com referência'); assert.ok(pedidos().at(-1).pedido.includes(path.join(PASTA_IMAGENS, i.versoes[0].arquivo)));
});
test('sem cota a fila para, ninguém se perde, e diz quando volta só se souber', async () => {
  const im = nova(), n = pedidos().length, a = por(im, 'SEMCOTA'), b = por(im, 'depois');
  im.gerar([a.id, b.id]); await ate(() => im.pausa, 'pausa');
  assert.deepEqual([a.estado, b.estado], ['fila', 'fila']); assert.equal(pedidos().length, n + 1, 'insistiu'); assert.ok(Math.abs(im.pausa.ate - Date.now() - 192 * 60e3) < 9000);
  im.editar(a.id, { prompt: 'agora vai' }); im.continuar(); await ate(() => a.versoes.length && b.versoes.length, 'as duas'); assert.equal(im.pausa, null);
  const c = por(im, 'SEMCOTA2'); im.gerar([c.id]); await ate(() => im.pausa, 'pausa'); assert.equal(im.pausa.ate, null); im.cancelar(c.id); assert.equal(im.pausa, null);
});
test('recusa vira falha com o motivo, e a fila segue; prompt mexido é dito', async () => {
  const im = nova(), a = por(im, 'RECUSA'), b = por(im, 'REESCREVE');
  im.gerar([a.id, b.id]); await ate(() => b.versoes.length, 'a segunda'); assert.equal(a.estado, 'falha'); assert.match(a.erro, /safety policy/); assert.equal(b.versoes[0].mudou, true);
});
test('cancelar para na hora; reiniciar no meio não gasta cota sozinho', async () => {
  const im = nova(), a = por(im, 'DEMORA'); im.gerar([a.id]); await ate(() => a.estado === 'gerando' && pedidos().at(-1).pedido.includes('DEMORA'), 'começou');
  const t = Date.now(); im.cancelar(a.id); await ate(() => a.estado === 'parado', 'parou'); assert.ok(Date.now() - t < 2000); assert.equal(a.versoes.length, 0);
  im.gerar([a.id]); await ate(() => a.estado === 'gerando', 'de novo'); const n = pedidos().length, outra = nova();
  assert.equal(outra.achar(a.id).estado, 'fila'); assert.match(outra.pausa.motivo, /reiniciou/); await new Promise((ok) => setTimeout(ok, 700)); assert.ok(pedidos().length <= n + 1);
  outra.cancelar(a.id); im.cancelar(a.id); await ate(() => a.estado === 'parado', 'fim');
});
test('encerrar no meio não abre outra nem marca falha: tudo volta à fila', async () => {
  const im = nova(), a = por(im, 'DEMORA fim'), b = por(im, 'seguinte'); im.gerar([a.id, b.id]); await ate(() => a.estado === 'gerando' && pedidos().at(-1).pedido.includes('DEMORA fim'), 'começou');
  assert.equal(im.gerando, 'Pedra rúnica'); const n = pedidos().length; im.desligar(); await ate(() => im.gerando === null, 'morreu'); await new Promise((ok) => setTimeout(ok, 500));
  assert.deepEqual([a.estado, a.erro, b.estado], ['fila', null, 'fila']); assert.equal(pedidos().length, n, 'gastou cota encerrando');
  const outra = nova(); assert.match(outra.pausa.motivo, /reiniciou/); outra.cancelar(a.id); outra.cancelar(b.id);
});
test('segurada, a de agora termina e a próxima espera; solta, a fila anda', async () => {
  let presa = false; const im = new Imagens({ projetos: () => [], segurada: () => presa }), a = por(im, 'primeira'), b = por(im, 'segunda');
  im.gerar([a.id, b.id]); presa = true; await ate(() => a.versoes.length === 1, 'a de agora sai'); await new Promise((ok) => setTimeout(ok, 400)); assert.equal(b.estado, 'fila'); assert.equal(im.gerando, null);
  presa = false; im.andar(); await ate(() => b.versoes.length === 1, 'a segunda');
});
test('a mesma origem atualiza e guarda o que saiu; lista errada não entra pela metade; tirar tem volta', () => {
  const im = nova(), a = por(im, 'um', { origem: 'd.md#1' }); a.versoes.push({ arquivo: 'x.png' });
  assert.equal(por(im, 'dois', { origem: 'd.md#1' }).id, a.id); assert.equal(a.prompt, 'dois'); assert.equal(a.versoes.length, 1);
  const n = im.itens.length; assert.throws(() => im.acrescentar({ pasta, lista: 'x', itens: [{ titulo: 'a', prompt: 'b' }, { titulo: '', prompt: 'c' }] })); assert.throws(() => por(im, 'z', { referencias: ['/etc/hostname'] })); assert.equal(im.itens.length, n);
  const lugar = im.itens.indexOf(a); im.tirar(a.id); assert.equal(im.itens.length, n - 1); im.devolver(a.id); assert.equal(im.itens.indexOf(a), lugar);
});
test('o terminal não passa por cima do que o dono mudou nem do que está na fila: o texto novo espera, e dá para voltar atrás', async () => {
  const im = nova(), manda = (prompt, mais) => por(im, prompt, { origem: 'd.md#sug', ...mais }), a = manda('do terminal');
  assert.equal(manda('do terminal, melhor').prompt, 'do terminal, melhor', 'ninguém mexeu: atualiza'); assert.equal(a.sugestao, undefined);
  im.editar(a.id, { prompt: 'do dono' }); manda('do terminal, melhor'); assert.equal(a.prompt, 'do dono'); assert.equal(a.sugestao, undefined, 'o mesmo de antes não é novidade');
  manda('terceiro', { formato: '3:2' }); assert.equal(a.prompt, 'do dono'); assert.equal(a.sugestao.prompt, 'terceiro'); assert.equal(im.publico().itens.find((i) => i.id === a.id).veio, undefined);
  im.sugestao(a.id, { usar: true }); assert.deepEqual([a.prompt, a.formato, a.sugestao], ['terceiro', '3:2', undefined]); im.sugestao(a.id, { desfazer: true }); assert.deepEqual([a.prompt, a.formato, a.sugestao.prompt], ['do dono', null, 'terceiro']);
  im.sugestao(a.id); assert.equal(a.prompt, 'do dono'); manda('terceiro', { formato: '3:2' }); assert.equal(a.sugestao, undefined, 'recusado, não pergunta de novo'); manda('quarto'); assert.equal(a.sugestao.prompt, 'quarto');
  assert.equal(nova().achar(a.id).sugestao.prompt, 'quarto', 'sobrevive a reiniciar'); im.sugestao(a.id, { usar: true });
  const lento = por(im, 'DEMORA s'); im.gerar([lento.id, a.id]); manda('quinto'); assert.equal(a.prompt, 'quarto', 'na fila, fica o que ele mandou gerar'); assert.equal(a.sugestao.prompt, 'quinto'); im.cancelar(a.id); im.cancelar(lento.id); await ate(() => im.gerando === null, 'parou');
  const velho = por(im, 'de antes', { origem: 'd.md#velho' }); delete velho.veio; por(im, 'novo', { origem: 'd.md#velho' }); assert.equal(velho.prompt, 'de antes', 'sem saber se ele mexeu, pergunta');
  im.sugestao(velho.id, { usar: true }); im.sugestao(velho.id, { desfazer: true }); assert.ok(!('veio' in velho)); assert.throws(() => im.sugestao(por(im, 'solto').id), /Não há texto novo/);
});
test('duas falhas seguidas param a fila; ao continuar, mais uma já para', async () => {
  const im = nova(), l = ['RECUSA 1', 'RECUSA 2', 'RECUSA 3', 'boa'].map((p) => por(im, p)), n = pedidos().length;
  im.gerar(l.map((i) => i.id)); await ate(() => im.pausa, 'pausa'); assert.match(im.pausa.motivo, /Duas imagens seguidas/); assert.equal(im.semCota, false, 'não é falta de cota: não oferece pagar'); await new Promise((ok) => setTimeout(ok, 400)); assert.equal(pedidos().length, n + 2);
  im.continuar(); await ate(() => l[2].estado === 'falha' && im.pausa, 'parou de novo'); assert.equal(pedidos().length, n + 3); assert.equal(l[3].estado, 'fila');
  im.continuar(); await ate(() => l[3].versoes.length, 'a boa'); assert.equal(im.pausa, null);
  const [x, ok, y, z] = ['RECUSA 4', 'no meio', 'RECUSA 5', 'fim'].map((p) => por(im, p)); im.gerar([x, ok, y, z].map((i) => i.id)); await ate(() => z.versoes.length, 'alternadas não param');
});
test('"tente em 2 s" não vira laço: espera um minuto, e dobra a cada recusa seguida', async () => {
  const im = nova(), a = por(im, 'SEMCOTA3'), falta = () => Math.round((im.pausa.ate - Date.now()) / 60e3);
  im.gerar([a.id]); await ate(() => im.pausa, 'pausa'); assert.equal(falta(), 1); im.continuar(); await ate(() => im.pausa, 'de novo'); assert.equal(falta(), 2); im.continuar(); await ate(() => im.pausa, 'e de novo'); assert.equal(falta(), 4);
  im.editar(a.id, { prompt: 'saiu' }); im.continuar(); await ate(() => a.versoes.length, 'saiu'); const b = por(im, 'SEMCOTA3'); im.gerar([b.id]); await ate(() => im.pausa, 'outra vez'); assert.equal(falta(), 1, 'saiu imagem: volta ao começo'); im.cancelar(b.id);
});
test('a mesma referência mandada de novo não ocupa outro arquivo', () => {
  const im = nova(), png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]), ref = path.join(dir, 'ref.png'), quantos = () => readdirSync(PASTA_IMAGENS).length; writeFileSync(ref, png);
  const a = por(im, 'com ref', { origem: 'd.md#ref', referencias: [ref] }), n = quantos(); por(im, 'com ref, melhor', { origem: 'd.md#ref', referencias: [ref] }); assert.equal(quantos(), n); assert.equal(a.prompt, 'com ref, melhor');
  im.referencia(a.id, { tirar: a.refs[0] }); por(im, 'com ref, outra', { origem: 'd.md#ref', referencias: [ref] }); assert.deepEqual(a.refs, [], 'ele tirou a referência: também é mexer'); assert.equal(a.sugestao.refs.length, 1);
});
test('contas soltas', () => {
  assert.equal(nomeDeArquivo('Pedra rúnica: acesa!'), 'pedra-runica-acesa'); assert.equal(voltaDaCota('quota exceeded', 0), null); assert.equal(voltaDaCota('Please retry in 45m', 0), 45 * 60e3); assert.equal(voltaDaCota('reset after 2h5m10s', 0), 7510e3);
  assert.ok(!existsSync(path.join(process.env.FAY_DIR, 'imagens.json.tmp')));
});
test('o medidor: conta por janela de 5 h, e a recusa do Google acerta a hora e o limite', async () => {
  const H = 3600e3, T = 1e12, c = (feitas, agora, mais) => contaDaCota({ feitas, ...mais }, T + agora);
  assert.deepEqual(c([], 0), { usadas: 0, limite: LIMITE_VISTO, volta: null, acabou: false });
  assert.deepEqual(c([T, T + H, T + 4 * H], 4.5 * H), { usadas: 3, limite: LIMITE_VISTO, volta: T + JANELA, acabou: false });
  assert.equal(c([T, T + H], 6 * H).usadas, 0, 'renovou'); assert.deepEqual(c([T, T + H, T + 6 * H], 7 * H), { usadas: 1, limite: LIMITE_VISTO, volta: T + 11 * H, acabou: false });
  assert.deepEqual(c([T, T + H], 2 * H, { volta: T + 5 * H, limites: [9, 2] }), { usadas: 2, limite: 9, volta: T + 5 * H, acabou: true });
  assert.deepEqual(c([T, T + H, T + 6 * H, T + 7 * H], 8 * H, { volta: T + 5 * H }), { usadas: 2, limite: LIMITE_VISTO, volta: T + 11 * H, acabou: false });
  const im = nova(); im.cota = { feitas: [], volta: null, limites: [] }; const a = por(im, 'uma'), b = por(im, 'SEMCOTA');
  im.gerar([a.id]); await ate(() => a.versoes.length, 'uma'); assert.equal(im.publico().cota.usadas, 1);
  im.gerar([b.id]); await ate(() => im.pausa, 'recusa'); assert.deepEqual(im.cota.limites, [1]); assert.equal(im.publico().cota.acabou, true);
  im.continuar(); await ate(() => b.estado === 'gerando', 'de novo'); await ate(() => im.pausa, 'recusa de novo'); assert.deepEqual(im.cota.limites, [1], 'a mesma janela não conta duas vezes');
  assert.equal(nova().publico().cota.acabou, true, 'sobrevive a reiniciar');
  im.editar(b.id, { prompt: 'vai' }); im.continuar(); await ate(() => b.versoes.length, 'saiu'); assert.equal(im.publico().cota.acabou, false); assert.equal(im.publico().cota.usadas, 2);
  const velha = { ...JSON.parse(readFileSync(path.join(process.env.FAY_DIR, 'imagens.json'), 'utf8')) }; delete velha.cota; writeFileSync(path.join(process.env.FAY_DIR, 'imagens.json'), JSON.stringify(velha)); assert.ok(nova().publico().cota.usadas >= 2, 'lista de antes do medidor');
});
test('a ordem da fila é a que ele pôs, também entre pedidas juntas; estranho e repetido não atrapalham, e vale depois de reiniciar', async () => {
  let presa = true; const im = new Imagens({ projetos: () => [], segurada: () => presa }), [a, b, c, d] = ['ordem a', 'ordem b', 'ordem c', 'ordem d'].map((p) => por(im, p));
  im.gerar([a.id, b.id, c.id, d.id]); im.ordenar([c.id, 'nao-existe', a.id, c.id, b.id]);
  const fila = (x) => x.itens.filter((i) => i.estado === 'fila').sort((x1, x2) => x1.pediu - x2.pediu).map((i) => i.prompt); assert.deepEqual(fila(im), ['ordem c', 'ordem a', 'ordem b', 'ordem d']);
  assert.deepEqual(fila(new Imagens({ projetos: () => [], segurada: () => true })), fila(im), 'reiniciada');
  const n = pedidos().length; presa = false; im.andar(); await ate(() => [a, b, c, d].every((i) => i.versoes.length), 'as quatro');
  assert.deepEqual(pedidos().slice(n).map((p) => /ordem \w/.exec(p.pedido)[0]), ['ordem c', 'ordem a', 'ordem b', 'ordem d']);
});
