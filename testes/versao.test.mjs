// A FAY sabe que ficou para trás: a impressão do código que roda contra a do último commit, num repositório de mentira.
import './casa.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { impressaoDoNucleo, marcar, pecasEmDia, situacao } from '../nucleo/versao.mjs';
import { descansoDoAnel } from '../web/src/descanso.ts';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-versao-')); after(() => rmSync(dir, { recursive: true, force: true }));
const git = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' });
const por = (p, t) => { mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); writeFileSync(path.join(dir, p), t); }, salvar = (m, ...ps) => { git('add', ...ps); git('commit', '-qm', m); };

test('avisa só do que mudou no código que roda, diz o quê, e separa janela de núcleo', async () => {
  git('init', '-q'); por('web/tela com espaço.ts', '1'); por('app/main.cjs', '1'); por('nucleo/a.mjs', '1'); por('docs/x.md', '1'); salvar('começo', 'web', 'app', 'nucleo', 'docs');
  let j = await marcar('janela', dir), n = await marcar('nucleo', dir); const ve = () => situacao({ janela: j, nucleo: n }, dir);
  assert.equal((await ve()).nova, false);
  por('docs/x.md', '2'); salvar('só documento', 'docs'); assert.equal((await ve()).nova, false, 'documento não é versão');
  por('web/tela com espaço.ts', '2'); assert.equal((await ve()).nova, false, 'mudança sem commit é trabalho de alguém no meio');
  salvar('A tela mudou', 'web'); let v = await ve(); assert.deepEqual([v.nova, v.janela, v.nucleo, v.mudou], [true, true, false, ['A tela mudou']]);
  por('nucleo/a.mjs', '2'); por('nucleo/novo.mjs', '1'); n = await marcar('nucleo', dir); salvar('O núcleo mudou', 'nucleo'); v = await ve(); assert.equal(v.nucleo, false, 'o commit só guardou o que já rodava');
  por('nucleo/a.mjs', '3'); salvar('E de novo', 'nucleo'); v = await ve(); assert.equal(v.nucleo, true); assert.deepEqual(v.mudou.toSorted(), ['A tela mudou', 'E de novo', 'O núcleo mudou'].toSorted());
  assert.equal((await situacao({ janela: undefined, nucleo: n }, dir)).janela, true, 'janela de antes do aviso é antiga'); assert.equal((await situacao({ janela: null, nucleo: null }, dir)).nova, false, 'sem saber, cala');
  assert.equal(await marcar('janela', os.tmpdir()), null); assert.equal((await situacao({ janela: undefined, nucleo: undefined }, os.tmpdir())).nova, false);
});
test('mexer na voz também é versão nova do núcleo; e o processo do celular vê qualquer arquivo dele mudar', async () => {
  const n = await marcar('nucleo', dir), j = await marcar('janela', dir), i = impressaoDoNucleo(dir);
  por('voz/ouvir.py', '1'); salvar('A voz mudou', 'voz'); const v = await situacao({ janela: j, nucleo: n }, dir); assert.deepEqual([v.janela, v.nucleo, v.mudou], [false, true, ['A voz mudou']]);
  assert.equal(impressaoDoNucleo(dir), i); por('nucleo/agentes.mjs', 'abreDeLonge'); const k = impressaoDoNucleo(dir); assert.notEqual(k, i); por('nucleo/agentes.mjs', 'outra trava'); assert.notEqual(impressaoDoNucleo(dir), k);
});
test('o instalador só refaz as peças quando a lista mudou', () => {
  const lista = (p) => JSON.stringify({ packages: p }), a = { version: '1.0.0', integrity: 'x' };
  por('package-lock.json', lista({ '': {}, 'node_modules/a': a, 'node_modules/so-no-mac': { ...a, optional: true } })); assert.equal(pecasEmDia(dir), false, 'sem peça nenhuma');
  por('node_modules/.package-lock.json', lista({ 'node_modules/a': a })); assert.equal(pecasEmDia(dir), true);
  por('node_modules/.package-lock.json', lista({ 'node_modules/a': { ...a, version: '0.9.0' } })); assert.equal(pecasEmDia(dir), false);
  por('node_modules/.package-lock.json', lista({ 'node_modules/a': a, 'node_modules/sobrou': a })); assert.equal(pecasEmDia(dir), false);
});
test('o anel dorme em pausa, respira devagar no silêncio e acompanha o som sem perder quadro', () => {
  assert.equal(descansoDoAnel('pausa', 0, 100, true), 0, 'a passagem se vê inteira'); assert.equal(descansoDoAnel('pausa', 0.2, 900, true), 0, 'o som acaba de descer');
  assert.equal(descansoDoAnel('pausa', 0, 900, true), Infinity); assert.equal(descansoDoAnel('ouve', 0.01, 900, true), 83); assert.equal(descansoDoAnel('fala', 0.4, 900, true), 0);
  assert.equal(descansoDoAnel('pensa', 0, 900, true), 0); assert.equal(descansoDoAnel('fala', 0.4, 900, false), 83, 'com outro programa na frente');
});
