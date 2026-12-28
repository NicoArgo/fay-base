// O modo Vozes por baixo da tela: a lista, a trava de crédito e o que nunca pode acontecer. ElevenLabs de mentira, neste computador.
import './casa.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { CHAVE_BOA, ligarEleven } from './eleven-falso.mjs';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-vozes-')), pasta = path.join(dir, 'jogo'), fay = path.join(dir, 'fay'); mkdirSync(pasta); mkdirSync(fay);
const onze = await ligarEleven(); after(() => { onze.fechar(); rmSync(dir, { recursive: true, force: true }); });
Object.assign(process.env, { FAY_DIR: fay, FAY_ELEVEN: onze.endereco });
const { Vozes, custa } = await import('../nucleo/vozes.mjs'), { endereco } = await import('../nucleo/eleven_api.mjs');
const avisos = [], LISTA = path.join(fay, 'vozes.json');
const ate = async (f, oque) => { for (let n = 0; n < 200; n++) { if (f()) return; await new Promise((ok) => setTimeout(ok, 20)); } throw new Error('não chegou: ' + oque); };
const quieto = () => new Promise((ok) => setTimeout(ok, 250));
/** Uma FAY limpa, com chave, voz escolhida e estas falas paradas. */
async function nova(...falas) {
  rmSync(LISTA, { force: true }); Object.assign(onze, { usado: 0, limite: 10000, extra: 0, semConta: false, falas: [], criou: [], guardou: [] });
  const v = new Vozes({ aviso: (...a) => avisos.push(a.join(' ')) }); await v.porChave(CHAVE_BOA); v.acrescentar({ pasta, personagem: 'Circe', lista: 'T', itens: falas.map((t) => ({ texto: t, origem: t })) });
  v.ajustar(v.personagens[0].id, { voz: { id: 'padrao0001', nome: 'Matilda' } }); return [v, ...v.itens];
}
const soma = (...l) => l.reduce((s, i) => s + custa(i.texto), 0), todas = (v, l) => v.gerar(l.map((i) => i.id), soma(...l)), parada = (v) => () => !v.itens.some((i) => i.estado === 'fila' || i.estado === 'gerando');

test('pôr falas não gasta nada; gerar usa a voz do personagem e guarda quanto custou', async () => {
  const [v, a] = await nova('[whispers] Bebam.', 'SEMCONTA Sentem.'), b = v.itens[1]; await quieto(); assert.equal(onze.falas.length, 0); assert.equal(a.titulo, 'Bebam.', 'o título é a fala sem as marcas');
  assert.equal(await todas(v, [a, b]), 2); await ate(parada(v), 'as duas'); assert.deepEqual(onze.falas.map((f) => [f.voz, f.model_id, f.language_code, f.voice_settings.stability]), [['padrao0001', 'eleven_v4', 'pt', 0], ['padrao0001', 'eleven_v4', 'pt', 0]]);
  assert.equal(a.versoes[0].creditos, a.texto.length); assert.equal(b.versoes[0].creditos, null, 'sem o ElevenLabs dizer, não se inventa'); await ate(() => v.conta?.usado === onze.usado, 'a conta relida');
});
test('a trava: não cabe, cobrança por uso, conta ilegível, sem voz e valor que mudou não geram nada', async () => {
  const [v, a, b] = await nova('x'.repeat(60), 'y'.repeat(60)); onze.limite = 100; await assert.rejects(todas(v, [a, b]), /restam 100/);
  onze.limite = 10000; onze.extra = 5000; await assert.rejects(todas(v, [a]), /cobrança por uso/); onze.extra = 'unlimited'; await assert.rejects(todas(v, [a]), /cobrança por uso/); onze.extra = 0;
  onze.semConta = true; await assert.rejects(todas(v, [a]), /permissão/); assert.equal(v.conta, null, 'número velho não fica à vista'); onze.semConta = false;
  onze.limite = null; await assert.rejects(todas(v, [a]), /Não sei quantos/); onze.limite = 10000;
  await assert.rejects(v.gerar([a.id], 59), /texto mudou/); await assert.rejects(v.gerar([a.id]), /texto mudou/); v.ajustar(v.personagens[0].id, { voz: null }); await assert.rejects(todas(v, [a]), /voz de Circe/); await quieto(); assert.equal(onze.falas.length, 0);
});
test('gastaram por fora no meio da fila: a seguinte não sai, e a fila para', async () => {
  const [v, a, b, c] = await nova('a'.repeat(50), 'b'.repeat(50), 'c'.repeat(50)); onze.limite = 150; onze.aoFalar = () => { onze.usado = 120; }; await todas(v, [a, b, c]); await ate(parada(v), 'parou'); onze.aoFalar = null;
  assert.equal(onze.falas.length, 1); assert.equal(a.versoes.length, 1); assert.equal(b.estado, 'falha'); assert.equal(c.estado, 'parado'); assert.match(v.parou, /Parei a fila/); assert.equal(c.versoes.length, 0);
});
test('clique duplo gera uma vez só, e nenhum erro se tenta de novo', async () => {
  const [v, a, ruim, caiu, depois] = await nova('Boa noite.', 'RUIM', 'CAIU', 'Depois'); await Promise.all([todas(v, [a]), todas(v, [a])]); await ate(parada(v), 'uma'); assert.equal(onze.falas.length, 1); assert.equal(a.versoes.length, 1);
  await todas(v, [ruim, caiu, depois]); await ate(parada(v), 'parou'); await quieto(); assert.equal(ruim.estado, 'falha', 'texto ruim é só dele, e a fila segue'); assert.equal(caiu.estado, 'falha'); assert.equal(depois.estado, 'parado', 'sem rede, a próxima daria no mesmo'); assert.equal(onze.falas.length, 3);
  const [w, s, d] = await nova('SEMCREDITO', 'outra'); await todas(w, [s, d]); await ate(parada(w), 'sem crédito'); assert.match(s.erro, /créditos/); assert.equal(onze.falas.length, 1); assert.equal(d.estado, 'parado');
  const [x, t] = await nova('TEXTO no lugar do som'); await todas(x, [t]); await ate(parada(x), 'não é som'); assert.equal(t.versoes.length, 0); assert.match(t.erro, /não é som/);
});
test('cancelar solta a fala; reiniciar no meio não recomeça sozinho', async () => {
  const [v, a, b] = await nova('DEMORA', 'depois'); await todas(v, [a, b]); await ate(() => onze.falas.length, 'saiu'); v.cancelar(b.id); v.cancelar(a.id); await ate(parada(v), 'cancelou'); assert.equal(a.estado, 'parado'); assert.equal(a.erro, null);
  await todas(v, [a, b]); await ate(() => onze.falas.length === 2, 'de novo'); const w = new Vozes(); v.desligar(); assert.ok(w.itens.every((i) => i.estado === 'parado')); assert.match(w.parou, /reiniciou/); await quieto(); assert.equal(onze.falas.length, 2);
});
test('a chave: só entra a que funciona, mora num arquivo só, e não sai em tela, registro nem erro', async () => {
  const [v, a] = await nova('oi'); assert.ok(!JSON.stringify(v.publico()).includes(CHAVE_BOA)); await assert.rejects(v.porChave('curta'), /não parece/); const ma = 'chave-errada-de-teste-000000'; await assert.rejects(v.porChave(ma), (e) => /não aceitou/.test(e.message) && !e.message.includes(ma));
  assert.equal(v.chave, CHAVE_BOA, 'a boa continua'); await todas(v, [a]); await ate(parada(v), 'gerou'); assert.ok(!avisos.join().includes(CHAVE_BOA));
  const com = readdirSync(fay).filter((n) => statSync(path.join(fay, n)).isFile() && readFileSync(path.join(fay, n), 'utf8').includes(CHAVE_BOA)); assert.deepEqual(com, ['eleven-chave.json']); assert.equal(statSync(path.join(fay, 'eleven-chave.json')).mode & 0o77, 0);
  await v.porChave(''); assert.ok(!existsSync(path.join(fay, 'eleven-chave.json'))); await assert.rejects(todas(v, [a]), /Cole primeiro/);
});
test('fora de teste a chave só vai ao ElevenLabs, e em teste nunca vai a ele', () => {
  const era = { ...process.env }; try { delete process.env.FAY_ELEVEN; assert.equal(endereco(), null); process.env.FAY_ELEVEN = 'https://api.elevenlabs.io'; assert.equal(endereco(), null); process.env.FAY_ELEVEN = onze.endereco; delete process.env.FAY_DIR; assert.equal(endereco(), 'https://api.elevenlabs.io'); } finally { Object.assign(process.env, era); }
});
test('aprovar leva ao projeto com o nome pedido, sem passar por cima; tirar tem volta', async () => {
  const [v, a, b] = await nova('Um', 'Dois'); v.acrescentar({ pasta, personagem: 'circe', lista: 'T', itens: [{ texto: 'Um', origem: 'Um', arquivo: 'circe-abre-1' }] }); assert.equal(v.personagens.length, 1); assert.equal(v.itens.length, 2);
  mkdirSync(path.join(pasta, 'vozes-geradas')); writeFileSync(path.join(pasta, 'vozes-geradas/circe-abre-1.mp3'), 'do dono'); await todas(v, [a, b]); await ate(parada(v), 'as duas');
  assert.equal(path.basename(v.aprovar(a.id, a.versoes[0].arquivo).salvo), 'circe-abre-1-2.mp3'); assert.equal(readFileSync(path.join(pasta, 'vozes-geradas/circe-abre-1.mp3'), 'utf8'), 'do dono'); assert.equal(path.basename(v.aprovar(b.id, b.versoes[0].arquivo).salvo), 'circe-dois.mp3');
  v.tirar(a.id); assert.equal(v.itens.length, 1); v.devolver(a.id); assert.equal(v.itens[0], a);
});
test('texto que o dono mudou não se perde quando o projeto manda de novo', async () => {
  const [v, a, b] = await nova('Um', 'Dois'); v.editar(a.id, { texto: 'O meu' }); const r = v.acrescentar({ pasta, personagem: 'Circe', lista: 'T', itens: [{ texto: 'Um novo', origem: 'Um' }, { texto: 'Dois novo', origem: 'Dois' }] });
  assert.equal(r.ficaram, 1); assert.equal(a.texto, 'O meu'); assert.equal(b.texto, 'Dois novo'); assert.throws(() => v.editar(a.id, { texto: 'x'.repeat(1501) }), /1\.500/); assert.throws(() => v.editar(a.id, { texto: ' ' }), /vazia/);
});
test('criar voz: três provas, a escolhida vira a do personagem; amostra pronta vai sem a chave', async () => {
  const [v] = await nova('Um'), p = v.personagens[0], amostra = 'a'.repeat(120), descricao = 'Native Brazilian Portuguese, warm mezzo.'; await assert.rejects(v.criar(p.id, { descricao, amostra: 'curta' }), /100/);
  onze.limite = 300; await assert.rejects(v.criar(p.id, { descricao, amostra }), /360/); assert.equal(onze.criou.length, 0); onze.limite = 10000;
  assert.deepEqual(await v.criar(p.id, { descricao, amostra }), { creditos: 120 }); assert.equal(p.provas.length, 3); assert.equal(onze.criou[0].model_id, 'eleven_ttv_v4'); await v.guardar(p.id, { arquivo: p.provas[1].arquivo }); assert.equal(onze.guardou[0].generated_voice_id, 'gerada2'); assert.deepEqual(p.voz, { id: 'minha0000', nome: 'Circe' });
  const l = await v.vozes(); assert.deepEqual(l.map((x) => [x.nome, x.minha, x.temAmostra]), [['Matilda', false, true], ['Circe', true, false]]); assert.equal(l[0].diz, 'feminina, meia-idade'); assert.ok(!JSON.stringify(l).includes('http')); assert.ok(existsSync(path.join(fay, 'vozes', await v.amostra('padrao0001'))));
});
