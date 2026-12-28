import './casa.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-'));
Object.assign(process.env, { FAY_DIR: dir, FAY_RAIZES: path.join(dir, 'raiz'), CLAUDE_CONFIG_DIR: path.join(dir, 'claude') });
const { abrirBanco, atualizar, buscar, consulta } = await import('../nucleo/indice.mjs'), { semSegredo } = await import('../nucleo/segredos.mjs');
const { espalhar, roteiro } = await import('../nucleo/gravacao.mjs');
after(() => rmSync(dir, { recursive: true, force: true }));

const conversa = path.join(dir, 'claude/projects/-x/abc.jsonl');
const linha = (type, content, x = {}) => JSON.stringify({ type, message: { content }, timestamp: '2026-12-01T10:00:00Z', cwd: '/casa/github/covil', ...x }) + '\n';
mkdirSync(path.dirname(conversa), { recursive: true }); mkdirSync(path.join(dir, 'raiz/covil/docs'), { recursive: true });
writeFileSync(conversa, linha('user', 'Decidimos a paleta violeta<system-reminder>lixo interno</system-reminder>') + linha('user', [{ type: 'tool_result', content: 'saidadeferramenta' }]) + linha('assistant', [{ type: 'text', text: 'Combinado, violeta em tudo.' }]));
writeFileSync(path.join(dir, 'raiz/covil/docs/a.md'), '# Um\n\ntexto\n## Porquê\n\nO som é gótico');
const db = abrirBanco(path.join(dir, 'i.db'));

test('acha sem acento, sabe quem disse, e não guarda recheio nem saída de ferramenta', () => {
  atualizar(db);
  const r = buscar(db, 'decidimos PALETA'); assert.equal(r.length, 1); assert.equal(r[0].quem, 'dono'); assert.equal(r[0].fonte, 'abc'); assert.equal(r[0].projeto, 'covil');
  assert.match(buscar(db, 'gotico')[0].trecho, /Porquê/);
  for (const q of ['lixo', 'saidadeferramenta', '"', '* OR']) assert.equal(buscar(db, q).length, 0, q);
});
test('segunda volta só lê o que é novo, sem repetir', () => {
  appendFileSync(conversa, linha('user', 'Agora turquesa')); writeFileSync(path.join(dir, 'raiz/covil/docs/a.md'), '# Outro');
  atualizar(db); atualizar(db);
  assert.equal(buscar(db, 'turquesa').length, 1); assert.equal(buscar(db, 'combinado').length, 1); assert.equal(buscar(db, 'gotico').length, 0);
});
test('linha escrita pela metade espera a outra metade', () => {
  const l = linha('user', 'frase interrompida'); appendFileSync(conversa, l.slice(0, 40)); atualizar(db); appendFileSync(conversa, l.slice(40)); atualizar(db);
  assert.equal(buscar(db, 'interrompida').length, 1);
});
test('segredo conhecido não entra', () => {
  assert.equal(semSegredo('token: abcdef123456 e ghp_' + 'a'.repeat(36)), 'token: [segredo] e [segredo]');
  assert.equal(consulta('cor "azul" NEAR'), '"cor"* "azul"* "NEAR"*');
});
test('gravação: quadros espalhados e linha do tempo na ordem', () => {
  const l = Array.from({ length: 100 }, (_, i) => i), e = espalhar(l, 30); assert.equal(e.length, 30); assert.equal(e[0], 0); assert.equal(e.at(-1), 99);
  const r = roteiro([{ arquivo: 'q1.jpg', t: 0 }, { arquivo: 'q2.jpg', t: 65 }], [{ de: 3, texto: 'este botão' }]);
  assert.ok(r.indexOf('[00:00] tela') < r.indexOf('[00:03] fala: este botão') && r.indexOf('fala: ') < r.indexOf('[01:05] tela: q2.jpg'));
});

test('projetos em pastas ditas: direto ou um nível abaixo, com espaço e acento no nome', async () => {
  const { dasDitas } = await import('../nucleo/projetos.mjs');
  const mesa = path.join(dir, 'Área de trabalho');
  for (const p of ['fay/.git', 'Jogos/Labirinto/.git', 'Jogos/fotos', 'Downloads/x', '.oculta/.git']) mkdirSync(path.join(mesa, p), { recursive: true });
  assert.deepEqual(dasDitas([mesa]).map((p) => path.relative(mesa, p)).sort(), ['Jogos/Labirinto', 'fay']);
  assert.deepEqual(dasDitas([path.join(dir, 'nao-existe')]), []);
});
test('documento sem leitura não para a busca, e volta quando a permissão volta', () => {
  const f = path.join(dir, 'raiz/covil/docs/b.md'), g = path.join(dir, 'raiz/covil/docs/c.md'); writeFileSync(f, '# Trancado\n\npalavra trancafiada'); chmodSync(f, 0); writeFileSync(g, '# Depois\n\npalavra vizinha');
  atualizar(db); assert.equal(buscar(db, 'vizinha').length, 1); assert.equal(buscar(db, 'trancafiada').length, 0); chmodSync(f, 0o600); atualizar(db); assert.equal(buscar(db, 'trancafiada').length, 1);
});
test('índice estragado se refaz sozinho, e o antigo fica ao lado', () => {
  const indice = path.join(dir, 'indice.db'), roda = () => execFileSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('../nucleo/indice.mjs', import.meta.url))], { encoding: 'utf8' });
  roda(); writeFileSync(indice, 'isto não é um banco, '.repeat(400)); assert.match(roda(), /estragado, refeito/); const novo = abrirBanco(indice); assert.equal(buscar(novo, 'turquesa').length, 1); novo.close();
  assert.equal(readdirSync(dir).filter((n) => /^indice\.db\.ilegivel-/.test(n)).length, 1);
});
