import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
process.env.FAY_DIR ??= '/nao-existe-fay-teste';
const { deixaAvisar, nomeDoAnexo, regrasDeAviso } = await import('../nucleo/celular.mjs');

test('avisos: por tipo, por projeto e pelo horário, inclusive passando da meia-noite', () => {
  const t = { estado: 'terminou', pasta: '/a' }, r = (x) => regrasDeAviso(x);
  assert.equal(deixaAvisar(r(), t, '03:00'), true);
  assert.equal(deixaAvisar(r({ calados: ['terminou'] }), t, '12:00'), false);
  assert.equal(deixaAvisar(r({ calados: ['terminou'] }), { ...t, estado: 'espera' }, '12:00'), true);
  assert.equal(deixaAvisar(r({ mudos: ['/a'] }), t, '12:00'), false);
  assert.equal(deixaAvisar(r({ mudos: ['/a'] }), { ...t, pasta: '/b' }, '12:00'), true);
  const noite = r({ silencio: { de: '22:00', ate: '07:00' } });
  assert.deepEqual(['21:59', '22:00', '00:00', '06:59', '07:00'].map((h) => deixaAvisar(noite, t, h)), [true, false, false, false, true]);
  const almoco = r({ silencio: { de: '12:00', ate: '13:00' } });
  assert.deepEqual(['11:59', '12:00', '12:59', '13:00'].map((h) => deixaAvisar(almoco, t, h)), [true, false, false, true]);
});
test('avisos: valor estranho vira o padrão', () => {
  assert.deepEqual(regrasDeAviso({ calados: ['x', 'erro'], mudos: 'nada', silencio: { de: '25:00', ate: '07:00' } }), { calados: ['erro'], mudos: [], silencio: null });
  assert.deepEqual(regrasDeAviso(null ?? undefined), { calados: [], mudos: [], silencio: null });
});
test('arquivo do celular: o nome não sai da pasta nem quebra a linha do terminal', () => {
  assert.equal(nomeDoAnexo('../../.bashrc'), 'bashrc');
  assert.equal(nomeDoAnexo('Foto da praça (1).JPG'), 'Foto-da-praca-1-.JPG');
  assert.equal(nomeDoAnexo('a\n; rm -rf /'), 'a-rm--rf-');
  assert.equal(nomeDoAnexo('...'), 'arquivo');
});

test('o que o celular pode pedir é esta lista, e mais nada: op nova entra aqui de propósito', async () => {
  const { readFileSync } = await import('node:fs'), fonte = readFileSync(new URL('../nucleo/celular.mjs', import.meta.url), 'utf8');
  const pode = fonte.slice(fonte.indexOf('  PODE = {'), fonte.indexOf('\n  };', fonte.indexOf('  PODE = {'))).split('\n').map((l) => l.match(/^    (\w+): /)?.[1]).filter(Boolean);
  assert.deepEqual(pode.sort(), ['abrir', 'acordar', 'agentes', 'ajustarAvisos', 'anexar', 'avisos', 'buscar', 'consumo', 'conversar', 'conversas', 'demonstrar', 'desfazerFechar', 'desinscrever', 'devolverParecer', 'dizer', 'estado', 'falas', 'fechar', 'frases', 'inscrever', 'julgarFrase', 'lerUso', 'maquina', 'memoria', 'midia', 'novaConversa', 'ouvir', 'ouvirFrase', 'parceria', 'pausarConversa', 'pedidoDaConversa', 'permissao', 'porNoQuadro', 'prepararVoz', 'provarAviso', 'recado', 'recadosAgora', 'recadosTirar', 'renomear', 'responderCartao', 'retomar', 'revisar', 'visivel', 'visto']);
  // Da voz, só ler a base, ouvir uma frase e marcar: nada que apague som, mexa no treino ou troque a rodada.
  assert.deepEqual(pode.filter((o) => /rase|voz|trein/i.test(o)), ['frases', 'julgarFrase', 'ouvirFrase', 'prepararVoz']);
});

test('o que um convidado pode pedir é esta lista, e mais nada; e cada pedido com terminal ou cartão confere de quem é', async () => {
  const { readFileSync } = await import('node:fs'), fonte = readFileSync(new URL('../nucleo/celular.mjs', import.meta.url), 'utf8'), i = fonte.indexOf('  PODE_CONVIDADO = {'), corpo = fonte.slice(i, fonte.indexOf('\n  };', i));
  const linhas = corpo.split('\n').filter((l) => /^    \w+: /.test(l)), nome = (l) => l.match(/^    (\w+): /)[1];
  assert.deepEqual(linhas.map(nome).sort(), ['abrir', 'acordar', 'anexar', 'codigo', 'desfazerFechar', 'desinscrever', 'entrar', 'estado', 'falas', 'fechar', 'inscrever', 'midia', 'permissao', 'provarAviso', 'recado', 'recadosAgora', 'recadosTirar', 'renomear', 'visivel', 'visto']);
  for (const l of linhas.filter((x) => /\(\{ (t|id)\b/.test(x))) assert.match(l, /#doConvidado\(s, t\)|convidado\.id\) throw/, nome(l));
});
