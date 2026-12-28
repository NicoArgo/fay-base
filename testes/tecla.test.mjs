// O botão da FAY (Ctrl da direita): a decisão, e o X de verdade num servidor só do teste.
import './casa.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { esperar, telaVirtual } from '../tools/janela-de-prova.mjs';
const aqui = (n) => fileURLToPath(new URL(n, import.meta.url));

test('toque, segurar e atalho não se confundem', () => { assert.equal(execFileSync('python3', [aqui('./tecla_teste.py')], { encoding: 'utf8' }).trim(), 'ok'); });
// Sem WAYLAND_DISPLAY: no Pop!_OS ele vem do COSMIC, e a tecla.py iria pelo caminho do Wayland ("teclado não liberado").
test('no X, só o Ctrl da direita sozinho chama', async (t) => {
  const tela = await telaVirtual(); if (!tela) return t.skip('falta o Xvfb');
  const env = { ...process.env, DISPLAY: tela, WAYLAND_DISPLAY: '' }, p = spawn('python3', [aqui('../app/tecla.py')], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  t.after(() => p.kill()); // sem isto, uma falha no meio deixa o teste preso
  let saida = ''; p.stdout.on('data', (b) => { saida += b; });
  const dito = () => saida.trim().split('\n').join(' ');
  // Espera a resposta, e não um tempo fixo: com a suíte inteira rodando, 150 ms não bastavam (27/12/2026). Para o que não pode chamar, só o tempo diz.
  const aperta = async (a, quer, porque) => { saida = ''; execFileSync('python3', [aqui('./tecla_teste.py'), 'apertar', ...a], { env }); await esperar(150); for (let i = 0; quer && i < 60 && dito() !== quer; i++) await esperar(50); assert.equal(dito(), quer, porque); };
  for (let i = 0; i < 200 && !saida; i++) await esperar(50); /* com o computador cheio, abrir passou de 2,5 s (26/12/2026) */ assert.equal(saida.trim(), 'pronto');
  await aperta(['+ctrl', '0.08', '-ctrl'], 'toque'); await aperta(['+ctrl', '0.6', '-ctrl'], 'segurou soltou');
  await aperta(['+ctrl', '0.05', '+c', '-c', '-ctrl'], ''); await aperta(['+esq', '0.05', '-esq'], '', 'o Ctrl da esquerda não chama');
  await aperta(['+c', '+ctrl', '0.05', '-ctrl', '-c'], ''); await aperta(['+ctrl', '0.4', '+c', '-c', '-ctrl'], 'segurou junto');
  // No Alt+Tab o sistema toma o teclado, e a FAY não vê a tecla subir.
  await aperta(['+c', '0.05', 'toma', '-c', '0.05', 'larga', '0.05', '+ctrl', '0.08', '-ctrl'], 'toque', 'tecla solta com o teclado tomado não fica contando');
  // A mesa digitalizadora deixou o Y embaixo antes de a FAY abrir: não pode calar o botão para sempre.
  execFileSync('python3', [aqui('./tecla_teste.py'), 'apertar', '+c'], { env });
  const q = spawn('python3', [aqui('../app/tecla.py')], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  t.after(() => q.kill());
  let dela = ''; q.stdout.on('data', (b) => { dela += b; }); for (let i = 0; i < 200 && !dela; i++) await esperar(50);
  await aperta(['+ctrl', '0.08', '-ctrl'], '', 'tecla recém-apertada ainda é atalho'); assert.equal(dela.trim().split('\n').join(' '), 'pronto toque', 'tecla presa de antes não conta');
  q.stdin.end(); execFileSync('python3', [aqui('./tecla_teste.py'), 'apertar', '-c'], { env });
  p.stdin.end(); await esperar(300); assert.equal(p.exitCode, 0, 'sai com quem o abriu');
});
