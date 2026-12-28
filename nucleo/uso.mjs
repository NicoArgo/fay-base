// Quanto resta da cota de cada agente. Cada um tem uma ficha que diz de onde ler; o que não informa fica "sem cota", nunca zero.
//   Claude       linha de estado das sessões da FAY (o próprio Claude manda, depois de cada resposta)
//   Antigravity  "agy usage --json"; não gasta cota
//   opencode     não tem cota: só o consumo, do banco dele
import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { statfs } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASA, PASTA_CONFIG, gravarJson, lerJson } from './caminhos.mjs';

const ARQUIVO = path.join(PASTA_CONFIG, 'uso.json');
export const LIMIARES = [90, 70];
const inteiro = (n) => Math.round(Math.min(100, Math.max(0, n)));

/** O que o Claude manda à linha de estado: a cota da conta e o quanto esta conversa encheu. */
export function daLinha(d) {
  const j = (nome, x) => (Number.isFinite(x?.used_percentage) ? [{ grupo: '', nome, usado: inteiro(x.used_percentage), volta: x.resets_at ? x.resets_at * 1000 : null }] : []);
  const cheio = d.context_window?.used_percentage;
  return { cotas: [...j('5 horas', d.rate_limits?.five_hour), ...j('Semana', d.rate_limits?.seven_day)], conversa: { modelo: d.model?.display_name ?? null, cheio: Number.isFinite(cheio) ? inteiro(cheio) : null } };
}
/**
 * O comando da linha de estado: avisa a FAY e, se o dono já tem a linha dele, entrega a ela o mesmo dado e mostra o que ela
 * disser. Antes a dele tomava o lugar, e a cota do Claude ficava indisponível para sempre (Pop!_OS, 22/12/2026).
 */
export function linhaDeEstado(avisa, dele) {
  const comum = dele?.type === 'command' && typeof dele.command === 'string' && dele.command.trim();
  if (!comum) return { type: 'command', command: avisa };
  return { ...dele, command: `d=$(cat); printf '%s' "$d" | { ${avisa}; } >/dev/null 2>&1 & printf '%s' "$d" | {\n${dele.command}\n}` };
}
/** Várias sessões mandam a mesma cota, e uma parada pode mandar número velho: na mesma janela o uso só cresce. */
export function juntarCotas(antes, novas) {
  const l = [...antes];
  for (const n of novas) {
    const i = l.findIndex((x) => x.nome === n.nome && x.grupo === n.grupo), v = l[i];
    if (!v) l.push(n); else if ((n.volta ?? 0) > (v.volta ?? 0) || (n.volta === v.volta && n.usado >= v.usado)) l[i] = n;
  }
  return l;
}
export function doAgy(texto) {
  const g = JSON.parse(texto).command?.data?.groups;
  if (!Array.isArray(g)) throw new Error('resposta estranha');
  return g.flatMap((x) => (x.buckets ?? []).filter((b) => Number.isFinite(b.remaining_fraction)).map((b) => ({
    grupo: x.name.replace(/ models?$/i, '').replace(/ and /g, ' e '), sobre: (x.description ?? '').replace(/^.*?:\s*/, ''),
    nome: b.window === '5h' ? '5 horas' : b.window === 'weekly' ? 'Semana' : b.name, usado: inteiro(100 - b.remaining_fraction * 100), volta: Date.parse(b.reset_time) || null })))
    .sort((a, b) => (a.grupo === b.grupo ? (a.nome === '5 horas' ? -1 : 1) : 0));
}
/** Passou da hora de renovar e ninguém leu de novo: o número velho já não vale. */
export const valendo = (cotas, agora = Date.now()) => cotas.map((c) => (c.volta && c.volta <= agora ? { ...c, usado: null } : c));
/** Um aviso por janela e por degrau, para não repetir a cada leitura. Devolve [chave, texto]. */
export function avisosDeCota(agentes, dados, agora = Date.now()) {
  return agentes.flatMap((a) => valendo(a.cotas, agora).flatMap((c) => {
    const l = c.usado === null ? null : LIMIARES.find((x) => c.usado >= x);
    if (!l) return [];
    const chave = [a.id, c.grupo, c.nome, Math.round((c.volta ?? 0) / 3600e3), l].join('|');
    return dados[chave] ? [] : [[chave, `${a.nome}${c.grupo ? ', ' + c.grupo : ''}: ${c.usado}% da cota ${c.nome === 'Semana' ? 'da semana' : 'de ' + c.nome} já foi.`]];
  }));
}

const rodar = (p, args, opcoes = {}) => new Promise((ok, nao) => execFile(p, args, { timeout: 30000, maxBuffer: 8e6, cwd: CASA, ...opcoes }, (e, s) => (e ? nao(e) : ok(s))));
/** Os discos de verdade em /proc/mounts: um por aparelho, sem partida, recuperação nem pacote do sistema. */
export function discosDe(montados) {
  const vistos = new Set();
  return montados.split('\n').flatMap((l) => {
    const [aparelho, onde = ''] = l.split(' ').map((x) => x.replace(/\\([0-7]{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))));
    if (!aparelho.startsWith('/dev/') || aparelho.startsWith('/dev/loop') || /^\/(boot|recovery|snap|var\/snap)(\/|$)/.test(onde) || vistos.has(aparelho)) return [];
    vistos.add(aparelho);
    return [{ nome: onde === '/' ? 'Sistema' : Buffer.from(path.basename(onde), 'latin1').toString('utf8'), onde: Buffer.from(onde, 'latin1').toString('utf8') }];
  });
}
/** Espaço em MB. Disco que não responde em 2 s fica sem número, e não segura os outros. */
async function espaco(d) {
  let r;
  const f = await Promise.race([statfs(d.onde).catch(() => null), new Promise((ok) => { r = setTimeout(ok, 2000, null); })]);
  clearTimeout(r);
  // Como o df: o que o sistema reserva para si não conta como livre, nem como usado.
  return f && f.blocks ? { ...d, usado: Math.round((f.blocks - f.bfree) * f.bsize / 2 ** 20), livre: Math.round(f.bavail * f.bsize / 2 ** 20) } : { ...d, usado: null, livre: null };
}
export async function maquina() {
  const m = Object.fromEntries([...readFileSync('/proc/meminfo', 'utf8').matchAll(/^(\w+):\s+(\d+)/gm)].map(([, k, v]) => [k, v / 1024]));
  const discos = Promise.all(discosDe(readFileSync('/proc/mounts', 'latin1')).map(espaco));
  let placa = null;
  try {
    const [nome, usado, total, uso] = (await rodar('nvidia-smi', ['--query-gpu=name,memory.used,memory.total,utilization.gpu', '--format=csv,noheader,nounits'], { timeout: 4000 })).split('\n')[0].split(', ');
    placa = { nome: nome.replace(/^NVIDIA (GeForce )?/, ''), usado: +usado, total: +total, uso: +uso };
  } catch { /* sem placa NVIDIA */ }
  return { placa, memoria: { usado: Math.round(m.MemTotal - m.MemAvailable), total: Math.round(m.MemTotal), cache: Math.round(Math.max(0, m.MemAvailable - m.MemFree)), troca: { usado: Math.round(m.SwapTotal - m.SwapFree), total: Math.round(m.SwapTotal) } }, processador: inteiro(os.loadavg()[0] / os.cpus().length * 100), discos: await discos };
}

export class Uso {
  // Nos testes (FAY_DIR) só entra o agente que o teste indicar: o de verdade usaria a conta do dono.
  #agy = process.env.FAY_AGY || (process.env.FAY_DIR ? '' : [path.join(CASA, '.local/bin/agy')].find(existsSync) || '');
  #lendo = null; #avisar; #env;
  constructor({ avisar, env }) {
    this.#avisar = avisar; this.#env = env;
    const g = lerJson(ARQUIVO, {});
    this.avisados = g.avisados ?? {};
    this.agentes = [
      { id: 'claude', nome: 'Claude', cotas: [], lido: null, erro: null, modelos: null },
      ...(this.#agy ? [{ id: 'agy', nome: 'Antigravity', cotas: [], lido: null, erro: null, modelos: null }] : []),
      { id: 'opencode', nome: 'opencode', cotas: [], lido: null, erro: null, modelos: null, semCota: true },
    ].map((a) => ({ ...a, ...(g.agentes ?? []).find((x) => x.id === a.id), nome: a.nome }));
  }
  get dados() { return this.agentes.map((a) => ({ ...a, cotas: valendo(a.cotas) })); }
  #de(id) { return this.agentes.find((a) => a.id === id); }
  #mudou() {
    const novos = avisosDeCota(this.agentes, this.avisados);
    for (const [k] of novos) this.avisados[k] = Date.now();
    for (const [k, q] of Object.entries(this.avisados)) if (Date.now() - q > 8 * 86400e3) delete this.avisados[k];
    gravarJson(ARQUIVO, { agentes: this.agentes, avisados: this.avisados });
    this.#avisar(this.dados, novos.map(([, t]) => t));
  }
  linha(d) {
    const { cotas, conversa } = daLinha(d), a = this.#de('claude');
    if (cotas.length) { a.cotas = juntarCotas(a.cotas, cotas); a.lido = Date.now(); this.#mudou(); }
    return conversa;
  }
  /** De onde veio o gasto da semana; null se não deu para contar. */
  origem = null; get contando() { return !!this.#contando; } #contando = null; #contado = 0;
  /** Só os registros deste computador, sem chamar agente: 0,1 s quando já se contou antes. `idade`: aceita conta de até tantos ms. */
  contar(idade = 0) {
    if (idade && Date.now() - this.#contado < idade) return Promise.resolve();
    return (this.#contando ??= rodar(process.execPath, ['--no-warnings', fileURLToPath(new URL('./consumo.mjs', import.meta.url))], { env: { ...this.#env(), ELECTRON_RUN_AS_NODE: '1' }, timeout: 120000 }) // dentro da FAY o execPath é o Electron: sem isto ele abre janela
      .then((s) => { const c = JSON.parse(s); this.origem = c.origem; for (const id of ['claude', 'opencode']) { const a = this.#de(id); if (c[id]) a.modelos = c[id]; a.semConta = !c[id]; } })
      .catch((e) => { this.origem = null; for (const id of ['claude', 'opencode']) this.#de(id).semConta = true; console.error('consumo:', e.message.slice(0, 200)); })
      .finally(() => { this.#contando = null; this.#contado = Date.now(); }));
  }
  /** Relê o que se busca (o Claude manda sozinho). Uma leitura por vez. */
  ler() {
    return (this.#lendo ??= (async () => {
      const env = this.#env(), agy = this.#de('agy');
      await Promise.all([
        agy && rodar(this.#agy, ['usage', '--json'], { env }).then((s) => { agy.cotas = doAgy(s); agy.lido = Date.now(); agy.erro = null; this.#mudou(); }).catch((e) => { agy.erro = 'O Antigravity não informou a cota.'; console.error('agy:', e.message.slice(0, 200)); }),
        this.contar(),
      ]);
      this.#mudou();
    })().finally(() => { this.#lendo = null; }));
  }
}
