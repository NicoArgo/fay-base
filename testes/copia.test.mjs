import './casa.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-copia-')); process.env.FAY_DIR = dir;
const { copiar, copias, restaurar, DE_FORA, PASTA_COPIAS, SOLTOS } = await import('../nucleo/copia.mjs');
after(() => rmSync(dir, { recursive: true, force: true }));
const por = (a, s) => { mkdirSync(path.dirname(path.join(dir, a)), { recursive: true }); writeFileSync(path.join(dir, a), s); }, ler = (a) => readFileSync(path.join(dir, a), 'utf8');
const quadro = (...nomes) => JSON.stringify(nomes.map((n) => ({ arquivo: n, respostas: [{ risco: 'r-' + n }] })));

test('copia uma vez por dia, com as imagens, e restaura de verdade', () => {
  por('gosto.jsonl', 'gosto bom\n'); por('projetos.json', '{"a":1}'); por('quadro/cartoes.json', quadro('a.png')); por('quadro/arquivos/a.png', 'IMAGEM'); por('quadro/arquivos/r-a.png', 'RISCO');
  assert.equal(copiar('2026-12-01'), '2026-12-01');
  por('gosto.jsonl', 'estragado'); assert.equal(copiar('2026-12-01'), null, 'a do dia não se refaz');
  por('projetos.json', '{"a":2}'); rmSync(path.join(dir, 'quadro'), { recursive: true });
  const antes = restaurar('2026-12-01');
  assert.equal(ler('gosto.jsonl'), 'gosto bom\n'); assert.equal(ler('projetos.json'), '{"a":1}'); assert.equal(ler('quadro/arquivos/a.png'), 'IMAGEM'); assert.equal(ler('quadro/arquivos/r-a.png'), 'RISCO');
  assert.equal(readFileSync(path.join(antes, 'projetos.json'), 'utf8'), '{"a":2}', 'o que estava em uso foi guardado');
});
test('arquivo ilegível não vira cópia; dia inexistente é recusado', () => {
  por('projetos.json', '{"a":'); assert.throws(() => copiar('2026-12-02'), /ilegível/); assert.deepEqual(copias(), ['2026-12-01']); por('projetos.json', '{}');
  assert.throws(() => restaurar('2026-11-01'), /Não há cópia/); assert.throws(() => restaurar('../x'), /Não há cópia/);
});
test('vídeo fica fora da cópia; som e imagem entram', () => {
  por('quadro/cartoes.json', JSON.stringify([{ tipo: 'video', arquivo: 'v.mp4' }, { tipo: 'audio', arquivo: 's.mp3' }])); por('quadro/arquivos/v.mp4', 'V'); por('quadro/arquivos/s.mp3', 'S'); copiar('2026-12-03');
  assert.ok(existsSync(path.join(PASTA_COPIAS, 'imagens/s.mp3'))); assert.ok(!existsSync(path.join(PASTA_COPIAS, 'imagens/v.mp4')));
});
test('ficam trinta dias, e a imagem que nenhum deles cita sai', () => {
  por('quadro/cartoes.json', quadro('b.png')); por('quadro/arquivos/b.png', 'OUTRA');
  for (let i = 1; i <= 31; i++) copiar(`2027-01-${String(i).padStart(2, '0')}`);
  assert.equal(copias().length, 30); assert.equal(copias()[0], '2027-01-02'); assert.deepEqual(readdirSync(path.join(PASTA_COPIAS, 'imagens')), ['b.png']); assert.ok(existsSync(path.join(dir, 'quadro/arquivos/a.png')), 'a original não é tocada');
});
test('o juízo das frases da voz entra na cópia, até na do dia que já existia, e volta', () => {
  por('voz-treino-2/juizo.json', '{"a.wav":{"nota":"boa"}}'); const dia = copias().at(-1); assert.equal(copiar(dia), null); por('voz-treino-2/juizo.json', '{"a.wav":{"nota":"ruim"}}'); copiar(dia); rmSync(path.join(dir, 'voz-treino-2'), { recursive: true });
  restaurar(dia); assert.equal(ler('voz-treino-2/juizo.json'), '{"a.wav":{"nota":"boa"}}', 'o primeiro do dia vale');
  por('voz-treino/juizo.json', '{"b'); assert.throws(() => copiar('2027-02-01'), /juizo\.json está ilegível/); rmSync(path.join(dir, 'voz-treino'), { recursive: true });
});
test('arquivo ilegível não é apagado pela gravação seguinte: fica ao lado, e o dono fica sabendo uma vez', async () => {
  const { aoAcharIlegivel, gravarJson, lerJson } = await import('../nucleo/caminhos.mjs'), a = path.join(dir, 'lista.json'), ditos = [], guardados = () => readdirSync(dir).filter((n) => n.startsWith('lista.json.ilegivel-'));
  assert.deepEqual(lerJson(a, []), []); gravarJson(a, [1]); assert.deepEqual(guardados(), [], 'não existir é normal');
  writeFileSync(a, '[1, 2, 3'); assert.deepEqual(lerJson(a, []), []); lerJson(a, []); aoAcharIlegivel((n) => ditos.push(n)); assert.deepEqual(ditos, ['lista.json']);
  gravarJson(a, ['novo']); gravarJson(a, ['outro']); assert.equal(guardados().length, 1); assert.equal(readFileSync(path.join(dir, guardados()[0]), 'utf8'), '[1, 2, 3'); assert.deepEqual(lerJson(a, []), ['outro']);
  writeFileSync(a, '{'); lerJson(a, []); writeFileSync(a, '[9]'); lerJson(a, []); gravarJson(a, []); assert.equal(guardados().length, 1, 'consertado antes, nada a guardar');
});
test('juízo de hoje estragado não para a volta no meio: vai como está para a pasta do que havia (vistoria de 25/12/2026, M10)', () => {
  const dia = copias().at(-1); por('gosto.jsonl', 'de hoje\n'); por('voz-treino-2/juizo.json', '{"a.w');
  const antes = restaurar(dia); assert.equal(readFileSync(path.join(antes, 'juizos/voz-treino-2.json'), 'utf8'), '{"a.w'); assert.equal(readFileSync(path.join(antes, 'gosto.jsonl'), 'utf8'), 'de hoje\n');
  assert.equal(ler('voz-treino-2/juizo.json'), '{"a.wav":{"nota":"boa"}}');
});
test('arquivo novo de estado entra na cópia ou diz por que não: três ficaram de fora sem ninguém notar (26/12/2026)', () => {
  const fonte = ['nucleo', 'app'].flatMap((p) => readdirSync(new URL(`../${p}/`, import.meta.url)).filter((n) => /\.[mc]js$/.test(n)).map((n) => readFileSync(new URL(`../${p}/${n}`, import.meta.url), 'utf8'))).join('\n');
  const usados = [...new Set([...fonte.matchAll(/path\.join\((PASTA_CONFIG|PASTA_QUADRO), '([\w/-]+\.jsonl?)'/g)].map(([, p, n]) => (p === 'PASTA_QUADRO' ? 'quadro/' : '') + n))];
  assert.ok(usados.length > 20, 'a busca não achou os arquivos'); assert.deepEqual(usados.filter((n) => !SOLTOS.includes(n) && !(n in DE_FORA)), []); assert.deepEqual(Object.keys(DE_FORA).filter((n) => SOLTOS.includes(n)), []);
});
test('as imagens geradas entram na cópia e voltam; as Preferências voltam marcadas, para a janela não passar por cima', () => {
  por('imagens.json', JSON.stringify({ itens: [{ refs: ['r.png'], sugestao: { refs: ['s.png'] }, versoes: [{ arquivo: 'v.png' }] }] })); for (const n of ['r', 's', 'v', 'solta']) por(`imagens/${n}.png`, 'IMG ' + n);
  por('preferencias.json', JSON.stringify({ quando: 1, p: { v: 9, letra: 17 } })); assert.equal(copiar('2027-03-01'), '2027-03-01'); assert.ok(!existsSync(path.join(PASTA_COPIAS, 'imagens/solta.png')));
  rmSync(path.join(dir, 'imagens'), { recursive: true }); por('preferencias.json', '{"p":{}}'); restaurar('2027-03-01');
  for (const n of ['r', 's', 'v']) assert.equal(ler(`imagens/${n}.png`), 'IMG ' + n); assert.deepEqual(JSON.parse(ler('preferencias.json')), { quando: 1, p: { v: 9, letra: 17 }, voltou: true });
});
