// Quem consome: a conta por parte da FAY e o peso dos tokens por projeto.
import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { origem, projetoDe, respostaDaLinha } from '../nucleo/consumo.mjs';
import { Partes, daPlaca, gastoPorParte, lerStat, repartir } from '../nucleo/partes.mjs';

const foto = (quando, lista, donos) => { const procs = new Map(lista.map(([pid, pai, total, nasceu = 0]) => [pid, { pai, total, nasceu }])); return { quando, procs, de: repartir(procs, new Map(donos)) }; };

test('o nome do processo pode ter espaço e parêntese', () => {
  assert.deepEqual(lerStat('7 (a (b) c) S 3 7 7 0 -1 4194304 10 0 0 0 11 22 33 44 20 0'), { pai: 3, total: 110 });
});
test('cada processo é de quem está mais perto na família: o núcleo de uma prova não é o núcleo do dono', () => {
  const { de } = foto(0, [[10, 1, 0], [11, 10, 0], [12, 11, 0], [20, 12, 0], [21, 20, 0], [99, 1, 0]], [[10, 'nucleo'], [11, 't:a'], [20, 'provas']]);
  assert.deepEqual([...de], [[10, 'nucleo'], [11, 't:a'], [12, 't:a'], [20, 'provas'], [21, 'provas']]);
});
test('terminal fechado não vira pico do núcleo, e comando curto conta para quem o rodou', () => {
  const donos = [[10, 'nucleo'], [11, 't:a'], [12, 't:b']];
  const a = foto(1000, [[10, 1, 100], [11, 10, 5000], [12, 10, 50], [13, 11, 700]], donos);
  // O 11 e o filho 13 saíram: o núcleo herdou 5000 + 700, mais 8 gastos no fim. O 12 rodou e encerrou um comando de 30.
  const b = foto(5000, [[10, 1, 100 + 5708 + 2], [12, 10, 80]], donos);
  assert.deepEqual([...gastoPorParte(a, b)], [['nucleo', 10], ['t:b', 30]]);
});
test('processo novo conta desde que nasceu; antigo que só agora apareceu, não', () => {
  const b = foto(5000, [[10, 1, 100], [14, 10, 40, 3000], [15, 10, 9000, 200]], [[10, 'nucleo']]);
  assert.deepEqual([...gastoPorParte(foto(1000, [[10, 1, 100]], [[10, 'nucleo']]), b)], [['nucleo', 40]]);
});
test('a placa por processo, sem o cabeçalho e sem os que não informam', () => {
  assert.deepEqual([...daPlaca('# gpu  pid  type  fb  ccpm  command\n# Idx  #  C/G  MB  MB  name\n    0  1474  G  461  0  Xorg\n    0  1698  G  -  0  x\n    0  -  -  -  -  -\n')], [[1474, 461]]);
});
test('de verdade: a primeira medida diz que ainda não sabe o processador, e a segunda traz número', async () => {
  const relogio = Date.now, p = new Partes(() => ({ falar: undefined, ouvir: undefined, terminais: [] })), eu = (m) => m.partes.find((x) => x.id === 'nucleo');
  const um = await p.medir(); assert.equal(eu(um).processador, null); assert.ok(eu(um).memoria > 10);
  assert.equal(await p.medir(), um, 'pedido em seguida aproveita a mesma medida');
  for (const t = relogio(); relogio() - t < 300;) Math.sqrt(t);
  Date.now = () => relogio() + 2500;
  try { assert.ok(eu(await p.medir()).processador > 0); } finally { Date.now = relogio; }
});
test('o projeto sai da pasta, mesmo de dentro dele', () => {
  assert.deepEqual(['/h', '/h/github/fay/web', '/h/github', '/h/jardim/crates/app', '/h/.claude/x', '/tmp/x', '/home2', undefined].map((c) => projetoDe(c, '/h')), ['/h', '/h/github/fay', '/h', '/h/jardim', '/h', '', '', '']);
});
test('peso por tipo de token, e a semana anterior só quando o registro a alcança', () => {
  const agora = 1e12, r = (dias, o = {}) => [agora - dias * 86400e3, o.m ?? 'claude-opus-5-6', o.novo ?? 0, o.relido ?? 0, o.escrito ?? 0, o.m5 ?? 0, o.h1 ?? 0, o.p ?? '/a', o.q ?? ''];
  const s = origem([r(1, { novo: 2e5, m5: 1e5, h1: 1e5 }), r(2, { relido: 1e6, p: '/b', q: 's' }), r(3, { escrito: 1e5, q: 'c', m: 'claude-sonnet-5-6' }), r(8, { escrito: 1e6 })], agora);
  const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} x ${b}`);
  perto(s.gastos.guardar, 1.3); perto(s.gastos.reler, 0.2); perto(s.gastos.escrever, 1); perto(s.total, 2.5); perto(s.subagentes, 0.2); perto(s.longas, 0.2); perto(s.conversa, 1);
  assert.deepEqual(s.projetos.map((x) => x.pasta), ['/a', '/b']); assert.equal(s.antes, null, 'sem registro de duas semanas não há comparação');
  perto(origem([r(1), r(13.5, { escrito: 1e6 })], agora).antes, 20);
  const l = respostaDaLinha(JSON.stringify({ type: 'assistant', isSidechain: true, cwd: '/fora', timestamp: new Date(agora).toISOString(), message: { id: 'x', model: 'claude-opus-5-6', usage: { input_tokens: 1, cache_creation_input_tokens: 10, cache_creation: { ephemeral_1h_input_tokens: 4 }, output_tokens: 3 } } }));
  assert.deepEqual(l, ['x', [agora, 'claude-opus-5-6', 11, 0, 3, 6, 4, '', 's']]);
});
