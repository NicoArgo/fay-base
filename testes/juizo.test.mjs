// O juízo do dono sobre as frases da base da voz: o que se grava, o que se recusa e o que o treino deixa de fora.
import './casa.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { Juizo } from '../nucleo/juizo.mjs';

function casa({ rodada } = {}) {
  const d = mkdtempSync(path.join(os.tmpdir(), 'fay-juizo-')), base = path.join(d, rodada?.base ?? 'voz-treino');
  mkdirSync(path.join(base, 'wavs'), { recursive: true }); mkdirSync(path.join(d, 'voz-piper', rodada?.obra ?? ''), { recursive: true });
  if (rodada) writeFileSync(path.join(d, 'voz-piper/rodada.json'), JSON.stringify(rodada));
  writeFileSync(path.join(base, 'metadata.csv'), '00000.wav|Tá pronto, Ana.\n00001.wav|Cê viu isso?\n00002.wav|Com barra | no meio.\n');
  writeFileSync(path.join(base, 'wavs/00001.wav'), 'som');
  return { j: new Juizo({ dados: d }), d, base };
}

test('lê as frases da rodada em curso, sem juízo nenhum no começo', () => {
  const { j } = casa({ rodada: { base: 'voz-treino-2', obra: 'rodada-2', frases: 1400 } }), r = j.ler();
  assert.deepEqual([r.base, r.meta, r.fechada, r.frases.length], ['voz-treino-2', 1400, false, 3]);
  assert.deepEqual(r.frases[1], { arquivo: '00001.wav', texto: 'Cê viu isso?', nota: null, motivos: [], gostos: [], palavra: '', comentario: '', tipos: ['pergunta', 'curta'] });
  assert.deepEqual(r.frases[0].tipos, ['curta']); assert.ok(r.opcoes.motivos.length > 5 && r.opcoes.gostos.length === 5);
  assert.equal(r.frases[2].texto, 'Com barra | no meio.');
});

test('a ruim guarda o motivo e a palavra; a boa não guarda motivo; desfazer apaga', () => {
  const { j, base } = casa();
  assert.deepEqual(j.julgar({ arquivo: '00001.wav', nota: 'ruim', motivos: ['pergunta', 'inventado', 'palavra'], palavra: '  viu ' }).motivos, ['pergunta', 'palavra']);
  assert.equal(j.ler().frases[1].palavra, 'viu');
  assert.equal(j.julgar({ arquivo: '00000.wav', nota: 'boa', motivos: ['tom'], palavra: 'x' }).motivos.length, 0);
  assert.equal(JSON.parse(readFileSync(path.join(base, 'juizo.json'), 'utf8'))['00001.wav'].texto, 'Cê viu isso?');
  j.julgar({ arquivo: '00001.wav', nota: null });
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(path.join(base, 'juizo.json'), 'utf8'))), ['00000.wav']);
});

test('a boa guarda por que ficou boa, o comentário vale nas duas, e o motivo antigo continua aceito', () => {
  const { j, base } = casa();
  const b = j.julgar({ arquivo: '00000.wav', nota: 'boa', gostos: ['ritmo', 'inventado', 'natural'], motivos: ['monotona'], comentario: '  o Ana saiu inteiro ' + 'x'.repeat(300) });
  assert.deepEqual([b.gostos, b.motivos, b.comentario.length, b.comentario.startsWith('o Ana saiu inteiro')], [['natural', 'ritmo'], [], 200, true]);
  const r = j.julgar({ arquivo: '00001.wav', nota: 'ruim', motivos: ['tom', 'exagerada'], gostos: ['natural'], comentario: 'soa de novela' });
  assert.deepEqual([r.motivos, r.gostos, r.comentario], [['exagerada', 'tom'], [], 'soa de novela']);
  assert.equal(JSON.parse(readFileSync(path.join(base, 'juizo.json'), 'utf8'))['00001.wav'].comentario, 'soa de novela');
});

test('o tipo da frase sai da pontuação e da palavra que abre', async () => {
  const { tiposDe } = await import('../nucleo/juizo.mjs');
  assert.deepEqual([tiposDe('Vixe, isso aí vai dar trabalho.'), tiposDe('Finalmente!'), tiposDe('Sei lá...'), tiposDe('O teste passou de primeira e ninguém notou.')], [['performatica'], ['performatica', 'curta'], ['performatica', 'curta'], []]);
});

test('recusa frase que não está na base, caminho para fora dela e nota inventada', () => {
  const { j } = casa();
  assert.throws(() => j.julgar({ arquivo: '../../x.wav', nota: 'ruim' }), /não está na base/);
  assert.throws(() => j.som('../metadata.csv'), /não está na base/);
  assert.throws(() => j.julgar({ arquivo: '00000.wav', nota: 'ótima' }), /desconhecida/);
  assert.equal(j.som('00001.wav').toString(), 'som');
});

test('com a lista do treino já copiada, avisa que a rodada fechou', () => {
  const { j, d } = casa({ rodada: { base: 'voz-treino-2', obra: 'rodada-2' } });
  writeFileSync(path.join(d, 'voz-piper/rodada-2/base.csv'), '');
  assert.equal(j.ler().fechada, true);
});

