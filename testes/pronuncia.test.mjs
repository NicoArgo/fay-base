import './casa.mjs';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-'));
process.env.FAY_DIR = dir;
const { comoSeFala, tabela } = await import('../nucleo/pronuncia.mjs');
after(() => rmSync(dir, { recursive: true, force: true }));

test('a palavra de fora sai na grafia que soa como se fala', () => {
  assert.equal(comoSeFala('O feedback do design chegou no desktop.'), 'O fídibéqui do dizáini chegou no désquitópi.');
  assert.equal(comoSeFala('Prompt com timeout.'), 'Prômpiti com taimiáuti.', 'a maiúscula do começo fica');
  assert.equal(comoSeFala('Dois FRAMES e um Token'), 'Dois Frêimis e um Tôquen');
  assert.equal(comoSeFala('O deploy, o site e o backup.'), 'O deploy, o site e o backup.', 'a que a voz já lia bem não entra na tabela');
});
test('só a palavra inteira, e nunca dentro de endereço, arquivo ou nome composto', () => {
  for (const t of ['O tokenizador e os streamers.', 'Abra frame.css e design.google.com.', 'O pre-prompt e o stream-deck.', 'mande para feedback@exemplo.com']) assert.equal(comoSeFala(t), t);
  assert.equal(comoSeFala('Era um frame. E o prompt?'), 'Era um frêimi. E o prômpiti?', 'a pontuação depois não atrapalha');
});
test('a tabela do dono vale sobre a de fábrica, e grafia vazia devolve a leitura normal', () => {
  writeFileSync(path.join(dir, 'pronuncia.json'), JSON.stringify({ Token: 'tôquem', design: '', Covil: 'covíu', torto: 7 }));
  const t = tabela();
  assert.equal(t.token, 'tôquem'); assert.equal(t.design, undefined); assert.equal(t.covil, 'covíu'); assert.equal(t.torto, undefined);
  assert.equal(comoSeFala('O design do Covil gasta token.'), 'O design do Covíu gasta tôquem.');
  writeFileSync(path.join(dir, 'pronuncia.json'), '[quebrado');
  assert.equal(comoSeFala('token'), 'tôquen', 'arquivo estragado não cala a de fábrica');
});
