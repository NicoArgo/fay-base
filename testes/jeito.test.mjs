import './casa.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-jeito-')); process.env.FAY_DIR = dir;
const { antesDeFazer } = await import('../nucleo/jeito.mjs'), { atender } = await import('../nucleo/mcp.mjs');
const pasta = path.join(dir, 'jeito'); mkdirSync(pasta);
const por = (n, chama, texto) => writeFileSync(path.join(pasta, n + '.md'), `# ${n.toUpperCase()}\n\n> chama: ${chama}\n\n${texto}\n`);
por('movimento', 'anima, transição, recolh', 'Saída mais rápida.'); por('agencia', 'preferência, opç, configura', 'Vira opção.'); por('texto', 'rótulo, mensagem', 'Sem jargão.'); por('som', 'som, áudio', 'Discreto.');

test('entrega só o que o pedido toca, com acento, plural e nome do assunto', () => {
  const r = antesDeFazer('Painel lateral que recolhe, com ANIMAÇÕES', pasta); assert.match(r, /Saída mais rápida/); assert.doesNotMatch(r, /Vira opção|Discreto|chama:/); assert.match(r, /pelo nome:.*agencia/);
  assert.match(antesDeFazer('opções nas preferências', pasta), /Vira opção/); assert.match(antesDeFazer('texto', pasta), /Sem jargão/);
  assert.doesNotMatch(antesDeFazer('personagem', pasta), /Discreto/, '"som" no meio de palavra não conta'); assert.match(antesDeFazer('migrar o banco', pasta), /Nada guardado.*movimento/);
  assert.equal((antesDeFazer('animação, som, mensagem e preferência', pasta).match(/^# /gm)).length, 3, 'três assuntos no máximo');
});
test('a ferramenta só aparece quando a central tem a pasta', async () => {
  const nomes = async (ctx) => (await atender({ id: 1, method: 'tools/list' }, ctx)).result.tools.map((f) => f.name);
  assert.ok(!(await nomes({ soBusca: true })).includes('antes_de_fazer')); assert.ok((await nomes({ soBusca: true, jeito: pasta })).includes('antes_de_fazer'));
  const r = await atender({ id: 2, method: 'tools/call', params: { name: 'antes_de_fazer', arguments: { o_que: 'transição' } } }, { soBusca: true, jeito: pasta }); assert.match(r.result.content[0].text, /Saída mais rápida/);
});
