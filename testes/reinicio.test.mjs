// Fechar e reabrir sem cortar nada: o que segura, quem não volta, quem se recusa a sair e quem precisa subir de novo. Núcleo de verdade, pasta descartável.
import './casa.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { emUso, naoVolta } from '../nucleo/em_uso.mjs';
import * as janela from '../web/src/nucleo.ts';

const raiz = fileURLToPath(new URL('..', import.meta.url)), dir = mkdtempSync(path.join(os.tmpdir(), 'fay-reinicio-')), pasta = path.join(dir, 'raiz/jardim'), casa = path.join(dir, 'casa'); mkdirSync(pasta, { recursive: true }); mkdirSync(casa);
Object.assign(process.env, { FAY_DIR: dir, FAY_RAIZES: path.join(dir, 'raiz'), CLAUDE_CONFIG_DIR: path.join(dir, 'c'), FAY_CLAUDE: path.join(raiz, 'testes/claude-falso.sh'), FAY_AGY: path.join(raiz, 'testes/agy-falso.sh'), FAY_PASTA_AGY: path.join(dir, 'agy'), FAY_OPENCODE: '/nao-existe', SHELL: '/bin/bash',
  FAY_VIGIA_CELULAR: '400', FAY_PONTO: 'http://127.0.0.1:9' });
const { conectar } = await import('../nucleo/cliente.mjs'), { SOQUETE_CELULAR } = await import('../nucleo/caminhos.mjs');
let c = await conectar();
const vivo = (p) => { try { process.kill(p, 0); return true; } catch { return false; } };
const espere = async (f, oque, vezes = 160) => { for (let i = 0; i < vezes; i++) { const r = await f(); if (r) return r; await new Promise((ok) => setTimeout(ok, 50)); } assert.fail('não chegou: ' + oque); };
const estado = async (id) => (await c.pedir('estado')).terminais.find((t) => t.id === id)?.estado;
after(async () => {
  const n = await conectar({ subir: false }).catch(() => null); await n?.pedir('encerrar').catch(() => {}); await new Promise((ok) => setTimeout(ok, 900));
  // Depois do núcleo: antes, ele erguia outro, que ficava vivo de um dia para o outro.
  const cel = await conectar({ soquete: SOQUETE_CELULAR, subir: false }).catch(() => null); await cel?.pedir('encerrar').catch(() => {}); rmSync(dir, { recursive: true, force: true });
});
const t = (estado, mais = {}) => ({ id: 'x', tipo: 'claude', agente: 'Claude', titulo: '', projeto: { nome: 'Jardim' }, conversa: 'c1', estado, ...mais });

test('o que segura, dito pelo nome; imagem só conta por último, e só com o núcleo indo junto', () => {
  assert.deepEqual(emUso({ terminais: [t('pronto'), t('terminou'), t('dormindo')] }), { espera: [], soImagem: true, perde: [] });
  const u = emUso({ terminais: [t('trabalhando', { titulo: 'Pincel' }), t('pronto', { conversa: null, tipo: 'shell', agente: 'Terminal comum' })], janela: ['fala', 'gravacao'], imagem: 'Pedra' });
  assert.deepEqual(u, { espera: ['Pincel (Jardim) parar', 'a gravação de tela terminar', 'a Fay terminar de falar', 'a imagem "Pedra" sair'], soImagem: false, perde: ['Terminal comum (Jardim)'] });
  assert.deepEqual(emUso({ terminais: [t('trabalhando')], janela: ['microfone'], imagem: 'Pedra', soJanela: true }), { espera: ['você terminar de falar'], soImagem: false, perde: [] });
  assert.equal(emUso({ imagem: 'Pedra' }).soImagem, true);
});
test('a janela e o núcleo concordam sobre quem não volta', () => {
  for (const x of [t('pronto'), t('dormindo'), t('dormindo', { conversa: null }), t('pronto', { conversa: null }), t('iniciando', { conversa: null })]) assert.equal(janela.naoVolta(x), naoVolta(x));
});
test('a gravação da janela segura até acabar, e some com a janela', async () => {
  const j = await conectar(); await j.pedir('janelaEmUso', { quais: ['gravacao', 'inventada'] });
  assert.deepEqual((await c.pedir('emUso', { soJanela: true })).espera, ['a gravação de tela terminar']);
  await j.pedir('janelaEmUso', { quais: [] }); assert.deepEqual((await c.pedir('emUso')).espera, []);
  await j.pedir('janelaEmUso', { quais: ['microfone'] }); j.fechar(); await espere(async () => !(await c.pedir('emUso')).espera.length, 'a janela caiu, nada segura');
});
test('quem espera só a imagem prende a fila; se desiste e sai, ela anda', async () => {
  const titulos = ['Primeira', 'Segunda'];
  writeFileSync(path.join(dir, 'imagens.json'), JSON.stringify({ itens: titulos.map((titulo, n) => ({ id: 'i' + n, pasta, lista: 'x', titulo, prompt: n ? 'curta' : 'DEMORA', formato: null, nota: '', refs: [], estado: 'parado', erro: null, versoes: [], escolhida: null })) }));
  const { pid } = await c.pedir('estado'); await c.pedir('encerrar'); await espere(() => !vivo(pid), 'saiu'); c = await conectar();
  await c.pedir('imagensGerar', { ids: ['i0', 'i1'] }); const quem = await conectar(); await espere(async () => /Primeira/.test((await quem.pedir('emUso', { segurar: true })).espera.join()), 'espera a imagem');
  await c.pedir('imagensCancelar', { id: 'i0' }); await espere(async () => !(await quem.pedir('emUso', { segurar: true })).espera.length, 'a de agora acabou'); await new Promise((ok) => setTimeout(ok, 300));
  const item = async () => (await c.pedir('imagens')).itens.find((i) => i.id === 'i1'); assert.equal((await item()).estado, 'fila', 'a próxima ficou presa'); quem.fechar(); await espere(async () => (await item()).versoes.length, 'solta, andou');
});
test('quem ignora o pedido de sair não sobrevive ao núcleo', async () => {
  const s = await c.pedir('abrir', { pasta, tipo: 'shell' }), arq = path.join(dir, 'teimoso'); await c.pedir('escrever', { t: s.id, d: `trap '' HUP TERM; echo $$ > ${arq}; while :; do sleep 0.2; done\r` });
  const teimoso = Number(await espere(() => { try { return readFileSync(arq, 'utf8').trim(); } catch { return ''; } }, 'pid')), { pid } = await c.pedir('estado');
  await c.pedir('encerrar'); await espere(() => !vivo(pid), 'núcleo saiu'); assert.equal(vivo(teimoso), false); c = await conectar();
});
test('o núcleo ergue o processo do celular que caiu, só se há celular pareado', async () => {
  const la = () => conectar({ soquete: SOQUETE_CELULAR, subir: false }).catch(() => null);
  await new Promise((ok) => setTimeout(ok, 900)); assert.equal(await la(), null, 'sem celular, sem processo');
  writeFileSync(path.join(dir, 'celular.json'), JSON.stringify({ aparelhos: [{ id: 'a1', nome: 'Teste', criado: 1 }] })); const um = await espere(la, 'subiu');
  await um.pedir('encerrar').catch(() => {}); um.fechar(); await new Promise((ok) => setTimeout(ok, 350)); (await espere(la, 'subiu de novo')).fechar();
});
test('pelo terminal: com um comum aberto, não fecha nada e diz qual é', async () => {
  const s = await c.pedir('abrir', { pasta, tipo: 'shell', titulo: 'Servidor' }), { pid } = await c.pedir('estado');
  const p = spawn(process.execPath, [path.join(raiz, 'tools/reiniciar.mjs'), '--so-fechar'], { env: { ...process.env, HOME: casa }, stdio: ['ignore', 'pipe', 'inherit'] }); let disse = ''; p.stdout.on('data', (b) => { disse += b; });
  assert.equal(await new Promise((ok) => p.once('exit', ok)), 1); assert.match(disse, /nada foi fechado.*Servidor \(jardim\)/i); assert.equal(vivo(pid), true); await c.pedir('fechar', { t: s.id });
});
