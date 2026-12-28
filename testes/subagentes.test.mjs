// O painel de agentes: o que se lê das conversas do Claude. Pasta falsa, sem a conta do dono.
import './casa.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-'));
Object.assign(process.env, { FAY_DIR: dir, CLAUDE_CONFIG_DIR: path.join(dir, 'claude') });
const { Agentes, MUDO, VELHO, atividade, crescer, familia, novaLeitura, resumo, somarLinha } = await import('../nucleo/subagentes.mjs');
after(() => rmSync(dir, { recursive: true, force: true }));

const AGORA = Date.parse('2026-12-22T15:00:00Z'), pasta = path.join(dir, 'claude', 'projects', '-casa-x');
const fala = (id, modelo, quando, blocos, extra = {}) => JSON.stringify({ type: 'assistant', timestamp: new Date(quando).toISOString(), cwd: '/casa/x', ...extra,
  message: { id, model: modelo, usage: { input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 50 }, content: blocos } }) + '\n';
const usa = (name, input) => ({ type: 'tool_use', name, input });

test('a ferramenta vira palavra de gente', () => {
  assert.deepEqual(atividade('Read', { file_path: '/a/b/recados.mjs' }), { fazendo: 'lendo', alvo: 'recados.mjs' });
  assert.deepEqual(atividade('Grep', { pattern: 'conferirParado' }), { fazendo: 'buscando', alvo: 'conferirParado' });
  assert.equal(atividade('mcp__fay__ler_quadro').fazendo, 'usando fay');
  assert.equal(atividade('Coisa', null).fazendo, 'usando Coisa');
  assert.equal(familia('claude-haiku-5-5'), 'haiku'); assert.equal(familia('gpt'), 'outro');
});

test('a mesma resposta em duas linhas conta uma vez, e a última ferramenta é a atividade', () => {
  const l = novaLeitura();
  somarLinha(l, fala('m1', 'claude-opus-5-6', AGORA - 5000, [usa('Read', { file_path: 'a.mjs' })]).trim());
  somarLinha(l, fala('m1', 'claude-opus-5-6', AGORA - 4000, [usa('Edit', { file_path: 'b.mjs' })]).trim());
  somarLinha(l, 'isto não é json');
  const r = resumo(l, AGORA);
  assert.equal(r.tokens, 1150); assert.equal(r.modelo, 'Opus 5.6'); assert.equal(r.fazendo, 'escrevendo'); assert.equal(r.alvo, 'b.mjs');
  // 100 de entrada a 4, 1000 relidos a 0,2 e 50 escritos a 20, por milhão.
  assert.ok(Math.abs(r.peso - (100 * 4 + 1000 * 0.2 + 50 * 20) / 1e6) < 1e-12);
  somarLinha(l, fala('m2', 'claude-opus-5-6', AGORA - 1000, [{ type: 'text', text: 'Achei.' }]).trim());
  assert.equal(resumo(l, AGORA).fazendo, 'respondendo');
});

test('lê só o que cresceu, e linha cortada no meio espera o resto', () => {
  const a = path.join(dir, 'cresce.jsonl'), l = novaLeitura(), inteira = fala('m1', 'claude-sonnet-5-6', AGORA, [usa('Bash', { description: 'rodar ação' })]);
  writeFileSync(a, inteira.slice(0, 40));
  assert.equal(crescer(l, a), true); assert.equal(l.respostas.size, 0);
  appendFileSync(a, inteira.slice(40));
  crescer(l, a); assert.equal(l.respostas.size, 1); assert.equal(l.alvo, 'rodar ação');
  crescer(l, a); assert.equal(l.respostas.size, 1);
  writeFileSync(a, ''); crescer(l, a); assert.equal(l.respostas.size, 0, 'arquivo que encolheu recomeça');
});

test('a árvore: tronco, galhos, quem terminou, quem ficou mudo e a faixa da hora', () => {
  const sub = path.join(pasta, 'conv1', 'subagents'); mkdirSync(sub, { recursive: true });
  writeFileSync(path.join(pasta, 'conv1.jsonl'), fala('p1', 'claude-fable-5-2', AGORA - 60000, [usa('Agent', { description: 'contar testes' })])
    + fala('velho', 'claude-haiku-5-5', AGORA - 60000, [], { isSidechain: true }));
  const galho = (id, modelo, quando, ficha) => {
    writeFileSync(path.join(sub, id + '.jsonl'), JSON.stringify({ type: 'user', timestamp: new Date(quando - 1000).toISOString(), message: { content: 'Conte os arquivos de teste.' } }) + '\n' + fala(id, modelo, quando, [usa('Glob', { pattern: '*.test.mjs' })]));
    if (ficha) writeFileSync(path.join(sub, id + '.meta.json'), JSON.stringify(ficha));
  };
  galho('agent-a1', 'claude-haiku-5-5', AGORA - 30000, { description: 'contar testes', agentType: 'Explore', model: 'claude-haiku-5-5', finished: false });
  galho('agent-b2', 'claude-opus-5-6', AGORA - 2 * 3600e3, { description: 'revisar a fila', agentType: 'general-purpose', finished: true });
  galho('agent-c3', 'claude-sonnet-5-6', AGORA - MUDO - 60000, null);
  writeFileSync(path.join(sub, '..passeio.jsonl'), 'x');
  const a = new Agentes(), r = a.ler([{ id: 't1', conversa: 'conv1' }, { id: 't2', conversa: 'nao-existe' }, { id: 't3', conversa: null }], AGORA);
  assert.equal(r.terminais.length, 1);
  const [t] = r.terminais;
  assert.equal(t.id, 't1'); assert.equal(t.tokens, 1150, 'o subagente gravado na conversa principal não entra no tronco');
  assert.equal(t.fazendo, 'delegando'); assert.equal(t.contando, false);
  assert.deepEqual(t.subagentes.map((s) => s.id), ['agent-b2', 'agent-c3', 'agent-a1'], 'do mais antigo ao mais novo');
  const [b, c, um] = t.subagentes;
  assert.deepEqual([um.tarefa, um.tipo, um.modelo, um.familia, um.terminou, um.mudo, um.fazendo, um.alvo], ['contar testes', 'Explore', 'Haiku 5.5', 'haiku', false, false, 'buscando', '*.test.mjs']);
  assert.equal(b.terminou, true); assert.equal(b.mudo, false);
  assert.equal(c.mudo, true); assert.equal(c.tarefa, 'Conte os arquivos de teste.', 'sem ficha, vale o pedido');
  // Na última hora: o tronco em Fable, um Haiku e o Sonnet; o Opus de duas horas atrás fica fora.
  assert.deepEqual(r.hora.map((h) => h.familia), ['fable', 'sonnet', 'haiku']);
  assert.equal(a.ler([{ id: 't1', conversa: 'conv1' }], AGORA + VELHO + 3600e3).terminais[0].subagentes.length, 0, 'parado há mais de 6 h não aparece');
  const falas = a.falas('conv1', 'agent-a1');
  assert.deepEqual(falas, [{ quem: 'pedido', texto: 'Conte os arquivos de teste.' }, { quem: 'ferramenta', texto: 'buscando *.test.mjs' }]);
  assert.deepEqual(a.falas('conv1', '../../conv1'), [], 'código fora do formato não vira caminho');
});
