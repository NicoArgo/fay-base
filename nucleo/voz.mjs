// Liga cada serviço de voz quando preciso e o desliga parado: carregado, segura uns 2 GB.
// servico.py ouve (Whisper) e fala pela Dora; propria.py fala com a voz da FAY. Os dois ficam na placa quando cabem; com um
// jogo aberto não cabem, e aí se revezam. Carregar a voz a cada resposta custava uns 8 s na conversa (22/12/2026).
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASA, PASTA_CONFIG, REGISTRO } from './caminhos.mjs';
import { enviarLinha, lerLinhas } from './linhas.mjs';
import { porExtenso } from './porextenso.mjs';
import { comoSeFala } from './pronuncia.mjs';
import { semMarcas, trechosDe } from './marcas.mjs';

const BASE = path.join(process.env.XDG_DATA_HOME || path.join(CASA, '.local', 'share'), 'fay');
const PYTHON = process.env.FAY_PYTHON_VOZ || path.join(BASE, 'voz', 'bin', 'python');
const SERVICO = process.env.FAY_SERVICO_VOZ || fileURLToPath(new URL('../voz/servico.py', import.meta.url));
const AMOSTRA = process.env.FAY_AMOSTRA || fileURLToPath(new URL('../voz/amostra', import.meta.url));
export const PROPRIA = {
  // A voz sete original não vem nesta cópia: sem a amostra e o serviço, ela não está instalada, e fala a leve ou a Dora.
  python: process.env.FAY_PYTHON_PROPRIA || path.join(BASE, 'voz-propria/bin/python'),
  servico: process.env.FAY_SERVICO_PROPRIA || fileURLToPath(new URL('../voz/propria.py', import.meta.url)),
  falta: () => !existsSync(path.join(AMOSTRA, 'amostra.wav')),
};
const PARADO = 5 * 60 * 1000;
/** MB livres para cada um entrar sem tirar o outro. Os serviços pedem 1800 e 2500; a folga é para quem mais usa a placa. */
export const CABE = { ouvir: 1900, falar: 2700 };
export const livreNaPlaca = () => new Promise((ok) => execFile('nvidia-smi', ['--query-gpu=memory.free', '--format=csv,noheader,nounits'], { timeout: 5000 }, (e, s) => ok(e ? 0 : parseInt(s) || 0)));

export class Voz {
  #p = null; #pendentes = new Map(); #n = 0; #relogio = null; #de; #ambiente;
  /** `ambiente`: o que muda a cada vez que o serviço liga. No modo treino ele ouve sem a placa (FAY_VOZ_PLACA). */
  constructor(de = { python: PYTHON, servico: SERVICO }, ambiente = () => ({})) { this.#de = de; this.#ambiente = ambiente; }
  get instalada() { return existsSync(this.#de.python) && !this.#de.falta?.(); }
  get ligada() { return !!this.#p; }
  get pid() { return this.#p?.pid; }
  get ocupada() { return this.#pendentes.size > 0; }
  pedir(op, a, prazo = 60000) {
    if (!this.instalada) return Promise.reject(new Error('A voz ainda não está instalada. Rode: bash tools/instalar-voz.sh'));
    const p = (this.#p ??= this.#ligar());
    clearTimeout(this.#relogio);
    return new Promise((ok, nao) => {
      const id = ++this.#n;
      this.#pendentes.set(id, { ok, nao, op, a, prazo, fim: null });
      enviarLinha(p.stdin, { id, op, a }); this.#daVez();
    });
  }
  /** O serviço atende um por vez, em ordem. O prazo só corre para o da vez: contado desde a fila, um pedido curto atrás de uma transcrição
      longa estourava esperando e derrubava a transcrição. */
  #daVez() {
    const [q] = this.#pendentes.values(); if (!q || q.fim) return;
    q.fim = setTimeout(() => {
      // Travou neste: só ele falha. Os de trás recomeçam num processo novo.
      const p = this.#p, resto = [...this.#pendentes].slice(1); this.#pendentes.clear(); this.#p = null; p?.kill('SIGKILL');
      q.nao(new Error('A voz demorou demais e foi reiniciada. Tente de novo.')); if (!resto.length) return;
      const novo = (this.#p = this.#ligar()); for (const [id, x] of resto) { this.#pendentes.set(id, x); enviarLinha(novo.stdin, { id, op: x.op, a: x.a }); } this.#daVez();
    }, q.prazo);
  }
  #ligar() {
    const log = openSync(REGISTRO, 'a', 0o600);
    const p = spawn(this.#de.python, [this.#de.servico], { stdio: ['pipe', 'pipe', log], env: { ...process.env, FAY_AMOSTRA: AMOSTRA, FAY_VOZ: process.env.FAY_VOZ || path.join(BASE, 'voz-modelos'), ...this.#ambiente() } });
    closeSync(log); // o processo tem a cópia dele; esta ficava aberta a cada vez que a voz ligava
    p.stdin.on('error', () => {});
    lerLinhas(p.stdout, (m) => {
      const q = this.#pendentes.get(m.id);
      if (!q) return;
      this.#pendentes.delete(m.id); clearTimeout(q.fim);
      if (m.erro) q.nao(new Error(m.erro)); else q.ok(m.r);
      this.#daVez();
      if (!this.#pendentes.size) { clearTimeout(this.#relogio); this.#relogio = setTimeout(() => this.desligar(), PARADO); this.#relogio.unref(); }
    });
    const caiu = () => { if (this.#p === p) this.#largar(); };
    p.on('exit', caiu); p.on('error', caiu);
    return p;
  }
  #largar() {
    this.#p = null; clearTimeout(this.#relogio);
    for (const q of this.#pendentes.values()) { clearTimeout(q.fim); q.nao(new Error('A voz parou de repente. Tente de novo.')); }
    this.#pendentes.clear();
  }
  /** Larga na hora, sem esperar a saída: um pedido logo depois iria para o processo que está morrendo. */
  desligar() { const p = this.#p; if (!p) return; this.#largar(); p.kill('SIGKILL'); }
}

// ---------- quem fica na placa ----------
/** Ele começou a falar: o Whisper entra, e a voz própria só sai se não couberem os dois. */
export async function abrirOuvido({ voz, propria, livre = livreNaPlaca }) {
  if (propria.ligada && !voz.ligada && await livre() < CABE.ouvir) propria.desligar();
  const r = await voz.pedir('preparar');
  // Ligado e no modelo leve: faltou placa. Ouvir bem vale mais que responder logo.
  if (r?.forte === false && propria.ligada) { propria.desligar(); await new Promise((ok) => setTimeout(ok, 400)); await voz.pedir('preparar'); }
}
/** A voz própria vai entrar. Devolve se há lugar; quem está transcrevendo não é interrompido, e com `seCouber` ninguém sai. */
export async function abrirFala({ voz, propria, seCouber = false, livre = livreNaPlaca }) {
  if (propria.ligada || !voz.ligada || await livre() >= CABE.falar) return true;
  if (voz.ocupada || seCouber) return false;
  voz.desligar(); return true;
}

/** Faltou placa agora há pouco. Tentar de novo a cada fala tirava o Whisper e ligava um processo inteiro para cair na Dora do mesmo jeito:
    umas vinte vezes em dez minutos de jogo (27/12/2026). Volta a tentar quando há lugar de sobra, ou depois do prazo. */
const TREGUA = 5 * 60 * 1000;
let faltou = 0;
export function notarFalta(e, propria) { if (!/espaço|memory|cuda/i.test(e.message)) return; faltou = Date.now(); propria.desligar?.(); /* sem o modelo, só segura memória */ }
export async function semLugar(livre = livreNaPlaca) {
  if (!faltou) return false;
  if (Date.now() - faltou < TREGUA && await livre() < CABE.falar) return true;
  faltou = 0; return false;
}

// ---------- voz sete leve ----------
const LEVE = path.join(process.env.FAY_VOZ || path.join(BASE, 'voz-modelos'), 'fay-leve.onnx');
export const temLeve = () => existsSync(LEVE);
/** A voz sete no processador, sem disputar a placa. Devolve null quando não dá, e quem chama segue para a original. */
export async function dizerLeve({ voz, texto, velocidade, arquivo, aviso = () => {}, tem = temLeve }) {
  if (!voz.instalada || !tem()) return null;
  const falavel = comoSeFala(porExtenso(texto));
  try { await voz.pedir('dizer', { texto: semMarcas(falavel), trechos: trechosDe(falavel), voz: 'fay_leve', velocidade, arquivo }); return readFileSync(arquivo); } catch (e) { aviso('voz leve:', e.message); return null; } finally { rmSync(arquivo, { force: true }); }
}

// ---------- voz própria ----------
const FALAS = path.join(PASTA_CONFIG, 'falas');
const GUARDA = 300;
const marca = (a) => { try { return statSync(a).mtimeMs; } catch { return 0; } };

/** Fala com a voz da FAY e guarda o som: "Covil espera você." de novo sai na hora. Devolve null quando não dá.
    `soGuardada`: a placa é do treino; frase já falada sai do arquivo, e a nova fica para a Dora. */
export async function dizerPropria({ propria, voz, texto, velocidade, aviso = () => {}, livre = livreNaPlaca, soGuardada = false }) {
  if (!propria.instalada) return null;
  texto = porExtenso(semMarcas(texto)); // antes da chave: a fala atropelada que já estava guardada não volta
  // Trocou a amostra ou o serviço, as falas guardadas não servem mais.
  const chave = createHash('sha256').update(JSON.stringify([texto, velocidade, marca(path.join(AMOSTRA, 'amostra.wav')), marca(PROPRIA.servico)])).digest('hex').slice(0, 32);
  const arquivo = path.join(FALAS, chave + '.wav');
  try { const som = readFileSync(arquivo); const j = new Date(); utimesSync(arquivo, j, j); return som; } catch { /* ainda não falada */ }
  if (soGuardada || await semLugar(livre)) return null;
  mkdirSync(FALAS, { recursive: true, mode: 0o700 });
  const parte = path.join(FALAS, chave + '.parte.wav');
  try {
    await abrirFala({ voz, propria, livre });
    const fazer = () => propria.pedir('dizer', { texto, velocidade, arquivo: parte }, 45000);
    // Os dois couberam ao carregar e faltou na hora da conta: sai o Whisper, e a frase se refaz.
    await fazer().catch((e) => { if (!/espaço|memory|cuda/i.test(e.message) || !voz.ligada || voz.ocupada) throw e; voz.desligar(); return fazer(); });
    renameSync(parte, arquivo);
    const antigas = readdirSync(FALAS).map((n) => path.join(FALAS, n)).sort((a, b) => marca(b) - marca(a)).slice(GUARDA);
    for (const a of antigas) rmSync(a, { force: true });
    return readFileSync(arquivo);
  } catch (e) { rmSync(parte, { force: true }); notarFalta(e, propria); aviso('voz própria:', e.message); return null; }
}
