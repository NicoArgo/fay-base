// O que um teste ou uma prova abre e grava não fica para trás, nem se ele falhar no meio. Eram umas 800 pastas em /tmp, um núcleo e um processo
// do celular vivos de um dia para o outro (vistorias de 25 e 26/12/2026, B13 e B12). Basta importar: o temporário passa a ser uma pasta só
// desta rodada, e todo processo filho leva o nome dela no ambiente. É por ele que se acham os que sobraram, e nunca um programa do dono.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const pai = os.tmpdir();
export const base = realpathSync(mkdtempSync(path.join(pai, 'fay-r-'))), temporario = path.join(base, 't');
mkdirSync(temporario); process.env.TMPDIR = temporario;
// Terminal aberto por prova escrevia no histórico do bash do dono.
process.env.HISTFILE = '/dev/null';
const doFim = new Set();
/** Programa que fica aberto até o fim de propósito (a tela virtual, a janela): sai primeiro, e não conta como sobra. */
export function encerrarNoFim(p) { doFim.add(p); p.once('exit', () => doFim.delete(p)); return p; }

/** Os processos vivos que nasceram desta rodada: [pid, comando]. O ambiente é o de quando nasceram, então este aqui não entra. */
export function vivos() {
  const marca = 'TMPDIR=' + temporario;
  return readdirSync('/proc').filter((p) => /^\d+$/.test(p) && +p !== process.pid).flatMap((p) => {
    try {
      if (!readFileSync(`/proc/${p}/environ`, 'utf8').split('\0').includes(marca) || /^\d+ \(.*\) Z/s.test(readFileSync(`/proc/${p}/stat`, 'utf8'))) return [];
      return [[+p, readFileSync(`/proc/${p}/cmdline`, 'utf8').replaceAll('\0', ' ').trim().slice(0, 160)]];
    } catch { return []; } // saiu, ou não é nosso
  });
}
const dormir = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
let aoSobrar = null;
/** Quem quer cobrar recebe a lista dos que não saíram sozinhos em `espera` ms. */
export function cobrarSobras(f) { aoSobrar = f; }
process.once('exit', () => {
  for (const p of doFim) try { p.kill('SIGKILL'); } catch { /* já saiu */ }
  // O núcleo que recebeu "encerrar" ainda dá 3 s a quem ignora o pedido de sair.
  let l = vivos(); for (let n = 0; aoSobrar && l.length && n < 40; n++) { dormir(100); l = vivos(); }
  if (l.length) aoSobrar?.(l);
  for (const [p] of l) try { process.kill(p, 'SIGKILL'); } catch { /* já saiu */ }
  if (l.length) dormir(100);
  // Duas vezes: navegador morrendo recria a pasta dele, vazia, logo depois da primeira.
  const apagar = () => rmSync(base, { recursive: true, force: true, maxRetries: 3 });
  try { apagar(); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100); apagar(); } catch (e) { console.error('Sobrou a pasta ' + base + ': ' + e.message); }
});
// Sem isto, Ctrl+C e o prazo de quem chamou encerram sem passar pela limpeza.
for (const [s, n] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.once(s, () => process.exit(n));
