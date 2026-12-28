// A janela como fica no Mac, provada no Linux com FAY_SISTEMA=darwin: atalhos com Command e o que não existe lá fora da tela.
// Não prova o Mac: menu, microfone, assinatura e o FAY.app só se conferem num Mac de verdade.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirJanela, esperar, telaVirtual } from './janela-de-prova.mjs';

const raiz = fileURLToPath(new URL('..', import.meta.url)), dir = mkdtempSync(path.join(os.tmpdir(), 'fay-prova-mac-'));
mkdirSync(path.join(dir, 'raiz/jardim'), { recursive: true }); mkdirSync(path.join(raiz, '.provas'), { recursive: true });
writeFileSync(path.join(dir, 'dono.json'), JSON.stringify({ nome: 'Ana', github: '', respondeu: true }));
const env = { FAY_SISTEMA: 'darwin', FAY_RAIZES: path.join(dir, 'raiz'), CLAUDE_CONFIG_DIR: path.join(dir, 'claude'), FAY_CLAUDE: path.join(raiz, 'testes/claude-falso.sh') };
process.once('SIGTERM', () => process.exit(2));
let falhas = 0; const j = await abrirJanela({ dir, tela: await telaVirtual(), env });
const passo = async (nome, f) => { try { await f(); console.log('ok     ' + nome); } catch (e) { falhas++; await j.foto(path.join(raiz, `.provas/falha-mac-${falhas}.png`)).catch(() => {}); console.log('FALHA  ' + nome + ': ' + e.message); } };
/** Uma tecla com Command (e Shift), como o Mac manda. */
const comando = (key, code, shiftKey = false) => j.js(`(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, code: ${JSON.stringify(code)}, metaKey: true, shiftKey: ${shiftKey}, bubbles: true, cancelable: true }))`);
const some = async (texto) => { if (await j.js(`document.body.textContent.includes(${JSON.stringify(texto)})`)) throw new Error('aparece: ' + texto); };
try {
  await passo('a janela sabe que é Mac, e as barras do computador não aparecem', async () => {
    await j.ate(`document.body.textContent.includes('Começar num projeto')`, 'início'); if (!(await j.js('window.fay.mac'))) throw new Error('não sabe'); await esperar(500);
    if (await j.js(`!!document.querySelector('[aria-label*="Recolher as barras do computador"], [title*="Ctrl+Shift+D"]')`)) throw new Error('as barras estão lá');
  });
  await passo('Command+Shift+T abre o terminal novo, e o Claude responde nele', async () => {
    await comando('t', 'KeyT', true); await j.ate(`document.activeElement?.type === 'search'`, 'busca em foco'); await j.texto('jardim'); await j.ate(`document.querySelectorAll('.lista .linha').length === 1`, 'uma linha'); await j.tecla('Enter');
    await j.ate(`document.querySelector('.painel.atual .estado')?.textContent === 'Pronto'`, 'pronto'); await j.foto(path.join(raiz, '.provas/mac-terminal.png'));
  });
  await passo('Command+Shift+D não faz nada', async () => { await comando('d', 'KeyD', true); await esperar(300); if (await j.js(`!!document.querySelector('dialog[open]')`)) throw new Error('abriu'); });
  await passo('Preferências sem o Ctrl da direita, sem convite, e dizendo que falta o ponto de encontro', async () => {
    await j.clicar('.topo button[aria-label="Preferências"]'); await j.ate(`document.body.textContent.includes('Sem ponto de encontro')`, 'sem ponto');
    for (const t of ['Ctrl da direita', 'Convidar alguém', 'Barras do computador', 'Termux']) await some(t);
    if (!(await j.js(`[...document.querySelectorAll('dialog input')].some((i) => i.value === 'Ana')`))) throw new Error('sem o nome'); await j.foto(path.join(raiz, '.provas/mac-preferencias.png'));
  });
  await passo('nenhum erro na janela', async () => { if (j.erros.length) throw new Error(j.erros.join(' | ')); });
} finally { await j.js(`window.fay.pedir('encerrar')`).catch(() => {}); await esperar(700); await j.fechar(); }
console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo.'); process.exitCode = falhas ? 1 : 0; if (!falhas) rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(), 500);
