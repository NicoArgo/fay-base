import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aplicarGancho, conferirParado } from '../nucleo/estado.mjs';
import { corLivre, CORES } from '../nucleo/projetos.mjs';
import { projetoProvavel } from '../nucleo/conversas.mjs';

const passar = (...evs) => evs.reduce((t, e, i) => ({ ...t, ...aplicarGancho(t, e, 1000 + i) }), { estado: 'iniciando', desde: 0 });
const pedido = { hook_event_name: 'UserPromptSubmit', prompt: 'oi' };
const permissao = { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'rm x' } };

test('do pedido ao fim', () => {
  assert.equal(passar(pedido).estado, 'trabalhando');
  const t = passar(pedido, { hook_event_name: 'Stop', last_assistant_message: 'pronto\n\nok' });
  assert.equal(t.estado, 'terminou'); assert.equal(t.motivo, 'pronto ok');
});
test('permissão mostra o comando e só sai quando a mesma ferramenta anda', () => {
  const t = passar(pedido, permissao);
  assert.equal(t.estado, 'espera'); assert.equal(t.motivo, 'Bash: rm x');
  assert.equal(passar(pedido, permissao, { hook_event_name: 'PostToolUse', tool_name: 'Read' }).estado, 'espera');
  assert.equal(passar(pedido, permissao, { hook_event_name: 'PostToolUse', tool_name: 'Bash' }).estado, 'trabalhando');
});
test('pergunta vira espera com o texto dela', () => {
  assert.equal(passar({ hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Azul?' }] } }).motivo, 'Azul?');
});
test('interrompido com Esc volta a pronto, mas não logo depois de um gancho', () => {
  const t = { estado: 'trabalhando', ultimoGancho: 1000 };
  assert.equal(conferirParado(t, 'idle', 3000), null);
  assert.equal(conferirParado(t, 'busy', 90000), null);
  assert.equal(conferirParado(t, 'idle', 90000).estado, 'pronto');
});
test('cor livre não repete enquanto sobra', () => {
  assert.equal(corLivre([]), CORES[0]); assert.equal(corLivre([CORES[0]]), CORES[1]);
  assert.equal(corLivre(CORES), CORES[0]);
});
test('projeto provável é o mais citado', () => {
  assert.equal(projetoProvavel('/casa/github/a/x /casa/github/b.c/y /casa/github/b.c/z', '/casa'), '/casa/github/b.c');
  assert.equal(projetoProvavel('nada', '/casa'), null);
  assert.equal(projetoProvavel('/casa/jardim/a /casa/jardim/b /casa/Downloads/x /casa/Downloads/y /casa/Downloads/z', '/casa', ['/casa/jardim']), '/casa/jardim', 'projeto fora de ~/github');
});
