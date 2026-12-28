// O meio do núcleo: o dono fala, o terminal certo recebe. A decisão (destino.ts) sozinha, e depois o caminho inteiro, com o núcleo de
// verdade, um transcritor de mentira e um Claude de mentira (vistoria de 24/12/2026: a operação `ouvir` não tinha teste nenhum).
import './casa.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { aQuemResponde, alvoDe, calarSo, decidirFala, vaiJa } from '../web/src/destino.ts';

const T = (id, projeto, x = {}) => ({ id, projeto, titulo: '', pasta: '/' + projeto, dormindo: false, desde: 0, ...x });
const c = { atual: 'o', destino: null, projetos: [{ pasta: '/g/covil', nome: 'Covil' }], terminais: [T('c', 'Covil'), T('s', 'Jardim'), T('o', 'Órbita')] };
const d = (textos, x = {}) => decidirFala({ textos: [textos].flat(), certeza: 0.9, modo: { m: 'livre' }, c, conferir: false, ...x });
const p = { texto: 'Roda os testes.', t: 'o', por: 'duvida', vezes: 0 };
const confirma = (texto, q = p, x = {}) => d(texto, { modo: { m: 'confirma', p: q }, ...x });

test('falou, enviou: nome dito, "aqui", quem falou por último e o da tela, nessa ordem', () => {
  const vai = (texto, x) => { const r = d(texto, { c: { ...c, ...x } }); return [r.q, r.p?.t, r.p?.texto, !!r.p?.fica]; };
  assert.deepEqual(vai('Jardim, deixa o pincel macio.'), ['mandar', 's', 'Deixa o pincel macio.', false]);
  assert.deepEqual(vai('Deixa mais claro.'), ['mandar', 'o', 'Deixa mais claro.', false]);
  assert.deepEqual(vai('Deixa mais claro.', { destino: 'c' }), ['mandar', 'c', 'Deixa mais claro.', true], 'responde a quem falou, sem trocar a tela');
  assert.deepEqual(vai('Aqui, deixa mais claro.', { destino: 'c' }), ['mandar', 'o', 'Deixa mais claro.', false]);
  assert.deepEqual(vai('Jardim, deixa mais claro.', { destino: 'c' }).slice(0, 2), ['mandar', 's']);
  assert.deepEqual(vai('Deixa mais claro.', { destino: 'fechado' }).slice(0, 2), ['mandar', 'o'], 'quem falou já fechou');
});
test('comando, quadro, ditado, cancelar e silêncio não viram recado', () => {
  assert.deepEqual(d('Mostra o quadro.'), { q: 'comando', comando: { acao: 'quadro' } }); assert.deepEqual(d(['Comprar cabo.', 'Joga no quadro.']), { q: 'quadro', texto: 'Comprar cabo.' });
  assert.equal(d('Anota no quadro.').q, 'ditar'); assert.equal(d('Cancela.').q, 'parar'); assert.equal(d('').q, 'erro'); assert.equal(d('', { falhou: 'caiu' }).texto, 'caiu');
  const r = d(['Muda a cor.', 'Cancela.']); assert.equal(r.q, 'descartar'); assert.equal(r.p.texto, 'Muda a cor.', 'o Desfazer devolve o que ele disse');
});
test('sem para onde ir, com pedaço perdido ou com "sempre conferir", pergunta em vez de mandar', () => {
  const s = { ...c, atual: null }; assert.equal(d('Roda os testes.', { c: s }).p.por, 'destino'); assert.equal(d('Roda os testes.', { c: { ...s, terminais: [] } }).p.por, 'manual');
  assert.equal(d('Roda os testes.', { falhou: 'x' }).q, 'perguntar'); assert.equal(d('Roda os testes.', { conferir: true }).p.por, 'sempre');
});
test('microfone que abriu sozinho: barulho lido como "Pode enviar" não responde por ele', () => {
  const m = { m: 'resposta', t: 'o' };
  assert.equal(d('Pode enviar.', { modo: m, certeza: 0.35 }).q, 'conferir'); assert.equal(d('Sim.', { modo: m }).q, 'mandar'); assert.equal(d('', { modo: m }).q, 'parar', 'não reclama do microfone');
  assert.equal(d('Roda os testes.', { certeza: 0.35 }).q, 'mandar', 'quando ele chama, vai direto');
});
test('a confirmação: sim, não, correção, cancelar e a escolha do terminal', () => {
  assert.deepEqual(confirma('Sim.'), { q: 'mandar', p }); assert.notEqual(confirma('Sim.', p, { certeza: 0.3 }).q, 'mandar'); assert.deepEqual(confirma('Não.'), { q: 'perguntar', p, repita: true });
  assert.equal(confirma('Roda só o do som.').p.texto, 'Roda só o do som.'); assert.equal(confirma('Roda só o do som.', p, { conferir: true }).q, 'perguntar'); assert.equal(confirma('Cancela.').q, 'descartar');
  const sem = { ...p, t: '', por: 'destino' }; assert.deepEqual(confirma('Para o Jardim.', sem), { q: 'mandar', p: { ...sem, t: 's' } }); assert.equal(confirma('Netuno.', sem, { c: { ...c, destino: 'c' } }).q, 'conferir', 'nome que não existe não cai em ninguém');
  assert.equal(confirma('Sim.', sem).q, 'conferir', 'sim sem terminal não vai a lugar nenhum');
  const campo = { ...p, por: 'campo' }; assert.equal(confirma('Sim.', campo).q, 'mandar'); for (const x of ['Não.', 'Cancela.', '']) assert.equal(confirma(x, campo).q, 'parar', x); assert.equal(confirma('Outra coisa.', { ...p, por: 'pedido' }).q, 'conferir');
});
test('correção que termina em ordem: a ordem vale e não entra no texto', () => {
  const vai = (...t) => confirma(t);
  let r = vai('Arruma o menu de cima.', 'Cancela.'); assert.equal(r.q, 'descartar'); assert.equal(r.p.texto, 'Arruma o menu de cima.', 'o Desfazer devolve a correção');
  assert.deepEqual([vai('Roda só o do som. Pode enviar.').p.texto, vai('Roda só o do som.', 'É isso.').p.texto], ['Roda só o do som.', 'Roda só o do som.']);
  assert.deepEqual(vai('Arruma o menu.', 'Joga no quadro.'), { q: 'quadro', texto: 'Arruma o menu.' }); assert.deepEqual(vai('Joga no quadro.'), { q: 'quadro', texto: p.texto }, 'guarda o que estava no cartão');
  assert.equal(vai('Não. Pode enviar.').q, 'perguntar', 'contraditório não envia');
  const sem = { ...p, t: '', por: 'destino' }; r = confirma(['Jardim.', 'Pode enviar.'], sem); assert.deepEqual([r.q, r.p.t], ['mandar', 's']); r = confirma(['Jardim.', 'Cancela.'], sem); assert.deepEqual([r.q, r.p.texto], ['descartar', p.texto]);
});
test('"mando junto?": outra coisa que ele diga vira fala comum, e não some', () => {
  const campo = { ...p, t: 's', por: 'campo' }, r = confirma('Muda a cor do botão.', campo); assert.deepEqual([r.q, r.p.t, r.p.texto, r.p.por], ['mandar', 's', 'Muda a cor do botão.', 'manual'], 'ao mesmo terminal');
  assert.equal(confirma('Covil, muda a cor.', campo).p.t, 'c'); assert.equal(confirma('Mostra o quadro.', campo).q, 'comando'); assert.equal(confirma(['Muda a cor.', 'Cancela.'], campo).q, 'parar');
  assert.equal(confirma('Muda a cor do botão.', campo, { certeza: 0.3 }).q, 'conferir', 'o microfone abriu sozinho: pode ser barulho');
});
test('conversa recebe o texto e a certeza; cancelar a esvazia', () => { const m = { modo: { m: 'conversa' } }; assert.deepEqual(d('Cadê o pincel?', m), { q: 'conversa', texto: 'Cadê o pincel?' }); assert.equal(d(['Cadê.', 'Cancela.'], m).texto, ''); });
test('fala já superada por outra: o pedido claro vai na hora, e o que precisa de pergunta espera', () => {
  const f = (texto, x = {}) => vaiJa({ textos: [texto], certeza: 0.9, modo: { m: 'livre' }, c, conferir: false, ...x });
  assert.deepEqual([f('Jardim, roda.').t, f('Jardim, roda.').fica], ['s', true]);
  for (const r of [f('Mostra o quadro.'), f('Roda.', { conferir: true }), f('Roda.', { falhou: 'x' }), f('Sim.', { modo: { m: 'confirma', p } }), f('Roda.', { c: { ...c, atual: null } }), f('Pode enviar.', { modo: { m: 'resposta', t: 'o' }, certeza: 0.3 })]) assert.equal(r, null);
});
test('a quem ele responde: por cima da fala, no prazo depois dela, e nunca a uma permissão', () => {
  const q = (modo, x) => aQuemResponde(modo, { volta: 8, falando: null, convite: null, agora: 100, ...x });
  assert.equal(q('livre', { falando: { t: 'c' }, convite: { t: 's', ate: 200 } }), 'c'); assert.equal(q('livre', { convite: { t: 's', ate: 200 } }), 's'); assert.equal(q('livre', { convite: { t: 's', ate: 100 } }), null);
  assert.equal(q('livre', { falando: { t: 'c', semVolta: true } }), null); assert.equal(q('livre', { falando: { t: 'c' }, volta: 0 }), null); assert.equal(q('resposta', { t: 'o', falando: { t: 'c' } }), 'o'); assert.equal(q('nota', { falando: { t: 'c' } }), null);
  assert.equal(alvoDe('Jardim, muda', c).id, 's'); assert.equal(alvoDe('', { ...c, destino: 'c' }).id, 'c'); assert.equal(alvoDe('Mostra o quadro', c), undefined);
});

test('falar por cima dela cala quem falava e as perguntas dela; o aviso de outro terminal espera a vez', () => {
  const f = (n, fala, t) => ({ n, fala, ...(t && { de: { t } }) }), r = calarSo([f('resto do c', 1, 'c'), f('pergunta dela', 2), f('aviso do s', 3, 's')], 1);
  assert.deepEqual([r.ficam.map((x) => x.n), r.saem.map((x) => x.n)], [['aviso do s'], ['resto do c', 'pergunta dela']]);
  // O microfone abriu com o som ainda sendo feito: ninguém ouviu, então o aviso volta ao começo da fila. O que era dela mesma, não.
  assert.deepEqual(calarSo([f('do c', 1, 'c'), f('do s', 2, 's')], 1, false).ficam.map((x) => x.n), ['do c', 'do s']); assert.deepEqual(calarSo([f('dela', 1)], 1, false).ficam, []);
});

// ---------- o caminho inteiro ----------
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-')), aqui = (n) => fileURLToPath(new URL('./' + n, import.meta.url));
for (const n of ['jardim', 'orbita']) mkdirSync(path.join(dir, 'raiz', n), { recursive: true });
Object.assign(process.env, { FAY_DIR: dir, FAY_RAIZES: path.join(dir, 'raiz'), CLAUDE_CONFIG_DIR: path.join(dir, 'claude'), FAY_CLAUDE: aqui('claude-falso.sh'), FAY_OPENCODE: '/nao-existe', FAY_AGY: '/nao-existe', FAY_PYTHON_PROPRIA: '/nao-existe', FAY_PYTHON_VOZ: process.execPath, FAY_SERVICO_VOZ: aqui('transcritor-falso.mjs'), CLAUDECODE: '1' });
let n; after(async () => { try { await n?.pedir('encerrar'); } catch { /* já caiu */ } await new Promise((ok) => setTimeout(ok, 500)); rmSync(dir, { recursive: true, force: true }); });
test('do som ao terminal: transcreve, escolhe o Jardim com a Órbita na tela, entrega só nele e apaga o som', async () => {
  const { conectar } = await import('../nucleo/cliente.mjs'), { PASTA_VIVA } = await import('../nucleo/caminhos.mjs');
  n = await conectar({ aoEvento: () => {} });
  const abrir = (x) => n.pedir('abrir', { pasta: path.join(dir, 'raiz', x) }), tela = async (t) => (await n.pedir('ligar', { t })).foto;
  const espere = async (f, oque) => { for (let i = 0; i < 200; i++) { if (await f()) return; await new Promise((ok) => setTimeout(ok, 50)); } assert.fail('não chegou: ' + oque); };
  const [s, o] = [await abrir('jardim'), await abrir('orbita')]; await espere(async () => (await n.pedir('estado')).terminais.every((t) => t.estado === 'pronto'), 'prontos');
  const som = path.join(PASTA_VIVA, 'som-teste.webm'); writeFileSync(som, JSON.stringify({ texto: 'Jardim, deixa o pincel macio.', certeza: 0.88 }));
  const r = await n.pedir('ouvir', { arquivo: som, nomes: ['Jardim', 'Órbita'] });
  assert.equal(r.nomes, 'Jardim, Órbita', 'os nomes dos projetos ajudam o reconhecedor'); assert.ok(!existsSync(som), 'o som não fica para trás');
  const ts = (await n.pedir('estado')).terminais.map((t) => T(t.id, t.projeto.nome)), x = decidirFala({ textos: [r.texto], certeza: r.certeza, modo: { m: 'livre' }, conferir: false, c: { terminais: ts, projetos: [], atual: o.id, destino: null } });
  assert.deepEqual([x.q, x.p.t], ['mandar', s.id]); await n.pedir('recado', { t: x.p.t, texto: x.p.texto, falado: true });
  await espere(async () => /Deixa o pincel macio/.test(await tela(s.id)), 'o recado no Jardim'); assert.doesNotMatch(await tela(o.id), /pincel/);
  await assert.rejects(n.pedir('ouvir', { arquivo: '/etc/passwd' }), /desconhecido/);
  writeFileSync(som, 'estragado'); await assert.rejects(n.pedir('ouvir', { arquivo: som })); assert.ok(!existsSync(som));
});
