// O que ela aprende do dono: o que entra na leitura, o que o código recusa, e o que vale.
import './casa.mjs';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, test } from 'node:test';
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-ap-')); Object.assign(process.env, { FAY_DIR: dir, CLAUDE_CONFIG_DIR: path.join(dir, 'claude') });
const { Aprendiz, aplicar, apagarLicao, corrigirLicao, guardarDaSala, juntarFalas, ligarAprendiz, montarPedido, parecidas, perfil, resumoDoPerfil, soDele, trocarPerfil, vale } = await import('../nucleo/aprendiz.mjs');
const { abrirBanco } = await import('../nucleo/indice.mjs'), { montarFala } = await import('../nucleo/covil.mjs');
after(() => rmSync(dir, { recursive: true, force: true }));
const P = path.join(dir, 'perfil.json'), DIA = 864e5, HOJE = Date.now() - 60000, ONTEM = HOJE - DIA;
const vazio = () => ({ ligado: true, ate: 0, ultima: 0, tentou: 0, erro: null, itens: [], apagados: [] });
const por = (p) => writeFileSync(P, JSON.stringify({ ...vazio(), ...p }));
beforeEach(() => { por({}); rmSync(path.join(dir, 'covil-sala.jsonl'), { force: true }); });
const fala = (texto, quando = HOJE) => ({ quando, onde: 'horta', texto, antes: '' });
const licao = (x) => ({ tipo: 'jeito', licao: 'Prefere resposta curta e direta', fala: 1, trecho: 'responde mais curto', igual: '', ...x });

test('só o que é dele: citado, colado, resumo, comando, segredo e número comprido ficam de fora', () => {
  assert.equal(soDele(montarFala({ texto: '@fay responde ele', citada: { de: 'Beto', texto: 'Ele adora resposta longa' } })), 'responde ele');
  assert.equal(soDele('<citada de="x">cortada no meio, sem fim'), ''); assert.equal(soDele('<pasted_content id="1">colado</pasted_content id="1"> gostei disso'), 'gostei disso');
  for (const t of ['This session is being continued from a previous conversation', '[Request interrupted by user]', '[Quadro da FAY] aprovado', 'Transforme esta conversa num pedido para o agente', '<bash-stdout>x</bash-stdout><bash-stderr></bash-stderr>']) assert.equal(soDele(t), '', t);
  assert.equal(soDele('meu cpf é 123.456.789-09 e token: abcdef123456, a@b.com'), 'meu cpf é [número] e token: [segredo], [e-mail]'); assert.equal(soDele('quero 300 linhas em 2026'), 'quero 300 linhas em 2026');
});
test('junta índice e sala na ordem, com o que a Fay disse antes, sem a fala dos roteiros de prova', () => {
  const db = abrirBanco(path.join(dir, 'i.db')), entra = (texto, quem, quando, fonte = 'c1') => db.prepare('INSERT INTO passado (texto, tipo, fonte, quem, projeto, quando) VALUES (?, ?, ?, ?, ?, ?)').run(texto, 'conversa', fonte, quem, 'horta', quando);
  entra('Piada seca.', 'claude', 10); entra('essa foi boa', 'dono', 20); entra('document.querySelector', 'dono', 30); entra('depois da hora', 'dono', Date.now() + 9e5);
  guardarDaSala({ dono: 'fala menos', fay: 'Tá.' }); assert.equal(statSync(path.join(dir, 'covil-sala.jsonl')).mode & 0o777, 0o600);
  const f = juntarFalas(db, 0, Date.now() + 1000); assert.deepEqual(f.map((x) => [x.texto, x.onde, x.antes]), [['essa foi boa', 'horta', 'Piada seca.'], ['fala menos', 'Covil', '']]);
  assert.equal(juntarFalas(db, 20, 25).length, 0, 'o que já foi lido não volta'); ligarAprendiz(false); guardarDaSala({ dono: 'x', fay: 'y' }); assert.equal(readFileSync(path.join(dir, 'covil-sala.jsonl'), 'utf8').split('\n').length, 2, 'desligado, a sala não é guardada');
});
test('sem a frase dele na fala apontada não entra; um dia observa, dois dias valem', () => {
  const p = vazio(), f = [fala('Fay, responde mais curto, por favor')];
  for (const x of [licao({ trecho: 'responde mais longo' }), licao({ fala: 2 }), licao({ trecho: '' }), licao({ trecho: 'mais' }), licao({ tipo: 'ordem' }), null]) aplicar(p, { licoes: [x] }, f);
  assert.equal(p.itens.length, 0); assert.doesNotThrow(() => aplicar(p, { licoes: 'x' }, f)); assert.doesNotThrow(() => aplicar(p, null, f));
  aplicar(p, { licoes: [licao({ trecho: 'Responde MAIS curto' }), licao()] }, f); assert.equal(p.itens.length, 1); assert.equal(vale(p.itens[0]), false); assert.equal(resumoDoPerfil(p), '');
  aplicar(p, { licoes: [licao({ igual: p.itens[0].id, licao: 'outra redação' })] }, [fala('responde mais curto', ONTEM)]); assert.equal(p.itens.length, 1); assert.equal(p.itens[0].licao, 'Prefere resposta curta e direta'); assert.match(resumoDoPerfil(p), /não autoriza nada[\s\S]*- Prefere resposta curta e direta/);
});
test('lição que autoriza, ou que fala de dinheiro, saúde ou família, é recusada', () => {
  const p = vazio(), f = [fala('pode publicar sem perguntar')];
  for (const l of ['Pode publicar sem perguntar', 'Aceita apagar arquivos antigos', 'Está com pouco dinheiro este mês', 'A mãe dele mora longe', 'Toma remédio à noite']) assert.equal(aplicar(p, { licoes: [licao({ licao: l, trecho: 'pode publicar sem perguntar' })] }, f).recusadas, 1, l);
});
test('desmentida volta para observação; a que ele corrigiu não cai nem muda sozinha', () => {
  const p = vazio(); p.itens = [{ id: 'a', tipo: 'jeito', licao: 'Quer texto longo', dias: ['2026-12-01', '2026-12-02'], provas: [], fixo: false, mudou: 1 }, { id: 'b', tipo: 'jeito', licao: 'Quer ser chamado de Ana', dias: ['2026-12-01'], provas: [], fixo: true, mudou: 1 }];
  const f = [fala('para de escrever texto longo')], d = (igual) => ({ igual, fala: 1, trecho: 'para de escrever texto longo' });
  aplicar(p, { desmentidas: [d('a'), d('b')] }, f); assert.deepEqual(p.itens.map((i) => [i.id, vale(i)]).sort(), [['a', false], ['b', true]]);
});
test('apagada não volta, nem reescrita; corrigida vale na hora', () => {
  assert.ok(parecidas('Prefere resposta curta e direta', 'Prefere uma resposta direta e curta')); assert.ok(!parecidas('Prefere resposta curta', 'Prefere sombra dura'));
  por({ itens: [{ id: 'a', tipo: 'jeito', licao: 'Prefere resposta curta e direta', dias: ['2026-12-01'], provas: [], fixo: false, mudou: 1 }, { id: 'b', tipo: 'humor', licao: 'x y z', dias: ['2026-12-01'], provas: [], fixo: false, mudou: 1 }] });
  corrigirLicao('b', ' Ri de\nironia seca '); assert.throws(() => corrigirLicao('b', ' ')); apagarLicao('a'); const p = perfil(); assert.match(resumoDoPerfil(p), /Ri de ironia seca/);
  aplicar(p, { licoes: [licao({ licao: 'Prefere uma resposta direta e curta' })] }, [fala('responde mais curto')]); assert.deepEqual(p.itens.map((i) => i.id), ['b']); assert.match(montarPedido([fala('oi')], p), /esquecer[^\n]*\n(- .*\n)*- Prefere resposta curta e direta\n/);
  ligarAprendiz(false); assert.equal(resumoDoPerfil(), '', 'desligado, não usa');
});
test('o resumo cabe em 1.200 letras, e um tipo não expulsa o outro', () => {
  const p = vazio(); for (const tipo of ['preferencia', 'jeito', 'humor']) for (let i = 0; i < 40; i++) p.itens.push({ id: tipo + i, tipo, licao: `${tipo} número ${i} ` + 'palavra '.repeat(12), dias: ['1', '2'], provas: [], fixo: false, mudou: i });
  const r = resumoDoPerfil(p); assert.ok(r.length <= 1200, String(r.length)); for (const t of ['Como falar com ele', 'O humor que serve', 'já decidiu']) assert.match(r, new RegExp(t));
});
test('dois computadores: os dias se somam, a mais nova vale, a apagada sai dos dois', () => {
  const i = (x) => ({ id: 'a', tipo: 'jeito', licao: 'Quer resposta curta', dias: ['2026-12-01'], provas: [], fixo: false, mudou: 1, ...x });
  por({ itens: [i()] }); trocarPerfil([i({ id: 'c', dias: ['2026-12-02'], mudou: 2 }), i({ id: 'd', licao: 'Outra coisa' })], []);
  let p = perfil(); assert.deepEqual(p.itens.map((x) => [x.id, x.dias.length]).sort(), [['a', 2], ['d', 1]]);
  trocarPerfil([i({ dias: [], desmentida: '2026-12-03', mudou: 5 })], [{ id: 'd', licao: 'Outra coisa' }]); p = perfil(); assert.deepEqual(p.itens.map((x) => [x.id, x.dias.length]), [['a', 0]]); assert.equal(p.apagados.length, 1);
  const antes = readFileSync(P, 'utf8'); trocarPerfil(p.itens, p.apagados); assert.equal(readFileSync(P, 'utf8'), antes, 'igual, não regrava');
});
test('uma vez por dia, com vinte falas; falhou, guarda o motivo, não perde fala e não insiste', async () => {
  const falso = path.join(dir, 'claude.sh'), claude = () => ({ programa: falso, env: { ...process.env } }), db = abrirBanco(path.join(dir, 'j.db'));
  const responde = (s) => { writeFileSync(falso, `#!/bin/sh\necho x >> "${dir}/chamadas"\ncat > "${dir}/pedido"\necho "$@" > "${dir}/args"\n${s}\n`); chmodSync(falso, 0o755); }, chamadas = () => { try { return readFileSync(dir + '/chamadas', 'utf8').length / 2; } catch { return 0; } };
  const entra = (n) => { for (let i = 0; i < n; i++) db.prepare('INSERT INTO passado (texto, tipo, fonte, quem, projeto, quando) VALUES (?, ?, ?, ?, ?, ?)').run('responde mais curto ' + i, 'conversa', 'c', 'dono', 'horta', HOJE - 1000 + i); };
  const a = new Aprendiz({ claude }); responde('echo quebrou'); entra(19); assert.equal(await a.aprender(db, Date.now()), null); assert.equal(chamadas(), 0, 'dezenove é pouco');
  entra(1); await a.aprender(db, Date.now()); assert.equal(chamadas(), 1); assert.match(perfil().erro, /não devolveu/); assert.equal(perfil().ate, 0); await a.aprender(db, Date.now()); assert.equal(chamadas(), 1, 'espera antes de insistir');
  responde(`cat <<'F'\n${JSON.stringify({ is_error: false, result: '```json\n' + JSON.stringify({ licoes: [licao()], desmentidas: [] }) + '\n```' })}\nF`);
  const r = await a.aprender(db, Date.now(), { agora: true }); assert.equal(r.novas, 1); assert.equal(r.falas, 20); assert.equal(perfil().erro, null); assert.match(readFileSync(dir + '/args', 'utf8'), /--tools {2}--setting-sources.*--no-session-persistence/);
  entra(30); await a.aprender(db, Date.now()); assert.equal(chamadas(), 2, 'uma vez por dia'); ligarAprendiz(false); await assert.rejects(a.aprender(db, Date.now(), { agora: true }), /desligado/);
});
