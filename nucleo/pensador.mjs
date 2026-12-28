// Pensa os lances da Fay no Hexdrez, sem IA e fora do núcleo: 1,5 s de conta seguida travaria os terminais.
// Este arquivo é os dois lados: quem pede e a linha de execução que calcula. As regras e o motor (`hexdrez/`) são cópia do
// Covil (`worker/src/lib`); mudou lá, copie de novo. `testes/pensador.test.mjs` reprova quando as duas divergem.
import os from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

export const MS = 1500;
const PRESO = 6000, OCIOSO = 120000;

if (!isMainThread && parentPort) {
  // No Linux vale só para esta linha: jogo e voz do dono passam na frente.
  try { os.setPriority(10); } catch { /* sem isso, só fica menos educada */ }
  const { pensar } = await import('./hexdrez/motorHexdrez.ts');
  parentPort.on('message', ({ n, pos, vistas, ms }) => { let lance = null; try { lance = pensar(pos, vistas, ms)?.lance ?? null; } catch { /* posição que não entende: o Covil joga por ela */ } parentPort.postMessage({ n, lance }); });
}

export class Pensador {
  #w = null; #n = 0; #fila = new Map(); #ocioso = null;
  /** O lance, ou null se não soube. Nunca rejeita e nunca passa de 6 s: do outro lado há uma mesa esperando. */
  pensar(pos, vistas, ms = MS) {
    if (!pos || typeof pos !== 'object' || !pos.tab || typeof pos.tab !== 'object') return Promise.resolve(null);
    clearTimeout(this.#ocioso);
    if (!this.#w) {
      const w = this.#w = new Worker(new URL(import.meta.url), { execArgv: [] }); w.unref();
      w.on('message', ({ n, lance }) => this.#fila.get(n)?.(lance)); w.on('error', () => this.parar()); w.on('exit', () => { if (this.#w === w) this.parar(); });
    }
    const n = ++this.#n;
    return new Promise((ok) => {
      const preso = setTimeout(() => this.parar(), PRESO); preso.unref();
      this.#fila.set(n, (l) => { clearTimeout(preso); this.#fila.delete(n); ok(l); if (!this.#fila.size) { this.#ocioso = setTimeout(() => this.parar(), OCIOSO); this.#ocioso.unref(); } });
      this.#w.postMessage({ n, pos, vistas: vistas ?? {}, ms });
    });
  }
  parar() { clearTimeout(this.#ocioso); const w = this.#w; this.#w = null; for (const f of [...this.#fila.values()]) f(null); clearTimeout(this.#ocioso); w?.terminate(); }
}
