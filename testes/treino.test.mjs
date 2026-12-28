// O modo treino: o que o núcleo grava e lê do treino da voz, e o que o anel diz em cada passo.
import './casa.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { Treino } from '../nucleo/treino.mjs';
import { DESPEDIDA, TROCA, falta, legendaDoTreino } from '../web/src/frases-treino.ts';

const AGORA = 1_800_000_000_000;
function casa({ estado, instalado = true } = {}) {
  const d = mkdtempSync(path.join(os.tmpdir(), 'fay-treino-')), obra = path.join(d, 'voz-piper');
  if (instalado) { mkdirSync(path.join(obra, 'venv2'), { recursive: true }); mkdirSync(path.join(obra, 'base')); mkdirSync(path.join(obra, 'pontos')); }
  if (estado) writeFileSync(path.join(obra, 'estado.json'), JSON.stringify(estado));
  const chamadas = [];
  const t = new Treino({ conf: path.join(d, 'treino.json'), obra, agora: () => AGORA, rodar: async (c, a) => { chamadas.push([c, ...a]); return { ok: c !== 'systemctl', saida: '' }; } });
  return { t, obra, chamadas };
}

test('sem o ambiente do treino, não há botão nem serviço', async () => {
  const { t, chamadas } = casa({ instalado: false });
  assert.equal(t.ler().instalado, false);
  assert.match(await t.garantir({}), /instalar-treino/);
  assert.equal(chamadas.length, 0);
});

test('a espera de fábrica são dez minutos, e a escolhida fica gravada', () => {
  const { t } = casa();
  assert.deepEqual([t.ler().modo, t.ler().espera], [false, 600]);
  assert.equal(t.mudar({ espera: 60 }).espera, 60);
  assert.equal(t.mudar({ modo: true }).espera, 60, 'ligar o modo não mexe na espera');
  assert.equal(t.modo, true);
  assert.equal(t.mudar({ espera: 99999 }).espera, 3600, 'uma hora é o teto');
});

test('estado velho é treino desligado: quem vigia conta de 30 em 30 s', () => {
  const vivo = casa({ estado: { fase: 'treinando', volta: 250, voltas: 1000, porVolta: 70.2, salvo: 250, quando: AGORA / 1000 - 20 } }).t.ler();
  assert.deepEqual([vivo.fase, vivo.volta, vivo.voltas, vivo.salvo], ['treinando', 250, 1000, 250]);
  assert.equal(casa({ estado: { fase: 'treinando', volta: 250, quando: AGORA / 1000 - 600 } }).t.ler().fase, 'desligado');
});

test('a placa é do treino no modo, ou com ele em andamento', () => {
  assert.equal(casa({ estado: { fase: 'treinando', quando: AGORA / 1000 } }).t.reservada, true);
  const { t } = casa({ estado: { fase: 'espera', motivo: 'dono', quando: AGORA / 1000 } });
  assert.equal(t.reservada, false);
  t.mudar({ modo: true });
  assert.equal(t.reservada, true);
});

test('garantir liga o serviço uma vez, com o arquivo do modo e a tela do dono', async () => {
  const { t, chamadas } = casa();
  assert.equal(await t.garantir({ PATH: '/usr/bin', WAYLAND_DISPLAY: 'wayland-1' }), null);
  const [, ...a] = chamadas.find(([c]) => c === 'systemd-run');
  assert.ok(a.includes('--unit=fay-treino-voz') && a.includes('--setenv=WAYLAND_DISPLAY=wayland-1') && a.includes('--setenv=FAY_TREINO_CONF=' + t.conf));
  assert.match(a.at(-1), /tools\/treinar-voz\.py$/);
});

test('terminado ou com o outro computador, não liga nada', async () => {
  const a = casa(); writeFileSync(path.join(a.obra, 'pontos', 'pronto'), 'x');
  assert.match(await a.t.garantir({}), /terminou/);
  a.t.mudar({ modo: true }); assert.deepEqual([a.t.modo, a.t.reservada], [false, false], 'terminado, o modo não prende mais a placa');
  const b = casa(); writeFileSync(path.join(b.obra, 'passado'), 'x');
  assert.match(await b.t.garantir({}), /outro computador/);
  assert.equal(a.chamadas.length + b.chamadas.length, 0);
});

test('a segunda rodada tem pasta própria: a primeira continua pronta, e o modo volta a valer', () => {
  const { t, obra } = casa(); writeFileSync(path.join(obra, 'pontos', 'pronto'), 'x'); assert.equal(t.ler().fase, 'pronto');
  mkdirSync(path.join(obra, 'rodada-2')); writeFileSync(path.join(obra, 'rodada.json'), JSON.stringify({ obra: 'rodada-2' }));
  writeFileSync(path.join(obra, 'rodada-2', 'estado.json'), JSON.stringify({ fase: 'treinando', volta: 3, voltas: 300, quando: AGORA / 1000 }));
  assert.deepEqual([t.ler().fase, t.ler().volta, t.mudar({ modo: true }).modo], ['treinando', 3, true]);
});

test('só avisa a janela quando algo mudou, e a batida do relógio não conta', () => {
  const { t, obra } = casa({ estado: { fase: 'treinando', volta: 1, voltas: 1000, quando: AGORA / 1000 - 5 } });
  assert.equal(t.mudou(), true); assert.equal(t.mudou(), false);
  writeFileSync(path.join(obra, 'estado.json'), JSON.stringify({ fase: 'treinando', volta: 1, voltas: 1000, quando: AGORA / 1000 }));
  assert.equal(t.mudou(), false);
  writeFileSync(path.join(obra, 'estado.json'), JSON.stringify({ fase: 'treinando', volta: 2, voltas: 1000, quando: AGORA / 1000 }));
  assert.equal(t.mudou(), true);
});

// ---------- o que o anel diz ----------
const base = { modo: false, espera: 600, instalado: true, fase: 'treinando', motivo: null, volta: 250, voltas: 1000, porVolta: 70, salvo: 250, quando: AGORA };

test('treinando, alterna o passo de verdade com uma explicação', () => {
  const par = legendaDoTreino(base, 0), impar = legendaDoTreino(base, TROCA);
  assert.equal(par.texto, 'Volta 250 de 1000, 70 s cada.');
  assert.deepEqual([par.quem, par.progresso, par.ativo], ['Treinando a voz', 0.25, true]);
  assert.notEqual(impar.texto, par.texto);
  assert.doesNotMatch(impar.texto, /^Volta|^Faltam|^Último/);
  assert.equal(legendaDoTreino(base, TROCA * 2).texto, 'Faltam umas 15 h nesse ritmo.');
  assert.equal(legendaDoTreino(base, TROCA * 4).texto, 'Último ponto salvo: volta 250.');
});

test('nenhuma frase leva travessão, e todas cabem na legenda', () => {
  for (const volta of [10, 500, 950]) for (let i = 0; i < 40; i++) {
    const { texto } = legendaDoTreino({ ...base, volta }, i * TROCA);
    assert.doesNotMatch(texto, /[—–]/); assert.ok(texto.length <= 90, texto);
  }
});

test('antes da primeira volta diz que está carregando, sem inventar número', () => {
  assert.equal(legendaDoTreino({ ...base, volta: null, porVolta: null, salvo: null }, 0).texto, 'Carregando o que já aprendi até aqui.');
  assert.equal(falta({ ...base, porVolta: null }), null);
});

test('ele voltou: o anel diz onde parou por dez segundos e some', () => {
  const parou = { ...base, fase: 'parou', motivo: 'voltou', volta: 257 };
  assert.equal(legendaDoTreino(parou, AGORA + 1000).texto, 'Você voltou e eu larguei a placa na volta 257. Sigo da volta 250, que está salva.');
  assert.equal(legendaDoTreino(parou, AGORA + 1000).ativo, false);
  assert.equal(legendaDoTreino(parou, AGORA + DESPEDIDA + 1), null);
});

test('fora do modo treino o anel não aparece enquanto ele usa o computador', () => {
  assert.equal(legendaDoTreino({ ...base, fase: 'espera', motivo: 'dono' }, AGORA), null);
  assert.equal(legendaDoTreino({ ...base, instalado: false }, AGORA), null);
  assert.equal(legendaDoTreino(null, AGORA), null);
});

test('no modo treino o anel fica, e diz o que espera', () => {
  const l = legendaDoTreino({ ...base, modo: true, fase: 'espera', motivo: 'placa' }, AGORA);
  assert.deepEqual([l.quem, l.texto, l.ativo], ['Modo treino', 'Esperando a placa livrar para começar.', false]);
  assert.equal(legendaDoTreino({ ...base, modo: true }, 0).quem, 'Modo treino');
});
