// Quanto cada parte da FAY pesa no computador: processador, memória e placa, por processo, somados por quem os abriu.
// Lê o /proc sem travar o núcleo, que está repassando os terminais. Uma medida custa perto de 0,2 s de processador, e só se mede com o painel à vista (22/12/2026).
import { execFile } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { cpus } from 'node:os';
import { MAC } from './sistema.mjs';

const POR_SEGUNDO = 100; // CLK_TCK do Linux em x86 e ARM
const VALE = 2000, VELHA = 90000;
const FIXAS = [['falar', 'Voz que fala'], ['ouvir', 'Voz que ouve'], ['janela', 'Janela'], ['nucleo', 'Núcleo e consultas'], ['provas', 'Provas em curso'], ['treino', 'Treino da voz']];

/** Um processo do /proc: o que gastou e o que os filhos já encerrados gastaram, em tiques. O nome pode ter espaço e parêntese. */
export function lerStat(s) {
  const f = s.slice(s.lastIndexOf(')') + 2).split(' ').map(Number);
  return { pai: f[1], total: f[11] + f[12] + f[13] + f[14] };
}
/** De quem é cada processo: sobe pelos pais até achar um que se conhece. `donos`: pid -> parte. */
export function repartir(procs, donos) {
  const de = new Map();
  for (const pid of procs.keys()) for (let p = pid, n = 0; p > 1 && n < 64; p = procs.get(p)?.pai ?? 0, n++) if (donos.has(p)) { de.set(pid, donos.get(p)); break; }
  return de;
}
/**
 * Tiques gastos por parte entre duas fotos. Quem morreu no meio passa a conta da vida inteira ao pai: sem descontar o que já
 * tinha sido contado, fechar um terminal apareceria como um pico do núcleo.
 */
export function gastoPorParte(antes, agora) {
  const g = new Map(), soma = (parte, n) => { if (parte) g.set(parte, (g.get(parte) ?? 0) + n); };
  for (const [pid, p] of agora.procs) {
    const v = antes.procs.get(pid);
    // Nascido de fora do intervalo e só agora reconhecido não conta: o que gastou não foi neste intervalo.
    if (v || p.nasceu === undefined || p.nasceu > antes.quando) soma(agora.de.get(pid), p.total - (v?.total ?? 0));
  }
  for (const [pid, v] of antes.procs) if (!agora.procs.has(pid)) {
    let p = v.pai; while (p > 1 && !agora.procs.has(p)) p = antes.procs.get(p)?.pai ?? 0;
    soma(agora.de.get(p), -v.total);
  }
  return new Map([...g].map(([k, n]) => [k, Math.max(0, n)]));
}
/** MB por processo, das linhas do `nvidia-smi pmon -s m`. */
export function daPlaca(texto) {
  const m = new Map();
  for (const l of texto.split('\n')) { const c = l.trim().split(/\s+/); if (/^\d+$/.test(c[0]) && /^\d+$/.test(c[1]) && /^\d+$/.test(c[3])) m.set(+c[1], +c[3]); }
  return m;
}

export const lerMB = async (pid) => {
  try { let kb = 0; for (const [, n] of (await readFile(`/proc/${pid}/smaps_rollup`, 'utf8')).matchAll(/^(?:Pss|SwapPss):\s+(\d+)/gm)) kb += +n; return kb / 1024; } catch { return 0; } // acabou de sair
};
export const placa = () => new Promise((ok) => execFile('nvidia-smi', ['pmon', '-c', '1', '-s', 'm'], { timeout: 4000 }, (e, s) => ok(e ? null : daPlaca(s))));
async function foto(donos) {
  const quando = Date.now(), procs = new Map(), d = new Map(donos), subiu = Number((await readFile('/proc/uptime', 'utf8')).split(' ')[0]);
  await Promise.all((await readdir('/proc')).filter((n) => /^\d+$/.test(n)).map(async (n) => {
    try {
      const [s, a] = await Promise.all([readFile(`/proc/${n}/stat`, 'utf8'), readFile(`/proc/${n}/cmdline`, 'utf8')]), pid = +n, args = a.split('\0');
      const nasceu = quando - (subiu - Number(s.slice(s.lastIndexOf(')') + 2).split(' ')[19]) / POR_SEGUNDO) * 1000;
      procs.set(pid, { ...lerStat(s), nasceu });
      if (d.has(pid)) return;
      if (/(^|\/)node$/.test(args[0]) && /(^|\/)(tools\/(provar|medir-movimento)|testes\/)[^/]*\.mjs$/.test(args.find((x) => x.endsWith('.mjs')) ?? '')) d.set(pid, 'provas');
      else if (args.some((x) => /tools\/(treinar-voz|gerar-base-voz)\.py$/.test(x))) d.set(pid, 'treino');
    } catch { /* saiu entre listar e ler */ }
  }));
  return { quando, procs, de: repartir(procs, d) };
}

export class Partes {
  #antes = null; #medindo = null; #ultima = null; #quem;
  /** `quem()` devolve { janelas: [pid], falar, ouvir, terminais: [{ id, pid, nome, cor, tipo }] } com os pids de agora. */
  constructor(quem) { this.#quem = quem; }
  /** Uma medida por vez, e a mesma para quem pedir junto: duas janelas não dobram o custo. */
  medir() {
    if (MAC) return Promise.resolve({ quando: Date.now(), nucleos: cpus().length, partes: [] }); // o Mac não tem /proc; a tela esconde esta parte
    if (this.#ultima && Date.now() - this.#ultima.quando < VALE) return Promise.resolve(this.#ultima);
    return (this.#medindo ??= this.#medir().finally(() => { this.#medindo = null; }));
  }
  async #medir() {
    const q = this.#quem(), donos = new Map([[process.pid, 'nucleo']]);
    for (const pid of q.janelas ?? []) donos.set(pid, 'janela');
    if (q.falar) donos.set(q.falar, 'falar');
    if (q.ouvir) donos.set(q.ouvir, 'ouvir');
    for (const t of q.terminais) donos.set(t.pid, 't:' + t.id);
    const f = await foto(donos), a = this.#antes && f.quando - this.#antes.quando < VELHA ? this.#antes : null;
    const gasto = a && gastoPorParte(a, f), segundos = a && (f.quando - a.quando) / 1000, mb = new Map(), naPlaca = await placa(), video = new Map();
    await Promise.all([...f.de].map(async ([pid, k]) => { const n = await lerMB(pid); mb.set(k, (mb.get(k) ?? 0) + n); if (naPlaca?.has(pid)) video.set(k, (video.get(k) ?? 0) + naPlaca.get(pid)); }));
    this.#antes = f;
    const linha = (id, resto) => ({ id, ...resto, processador: gasto ? Math.round((gasto.get(id) ?? 0) / POR_SEGUNDO / segundos * 1000) / 10 : null, memoria: Math.round(mb.get(id) ?? 0), placa: naPlaca ? video.get(id) ?? 0 : null });
    const partes = [
      ...FIXAS.filter(([id]) => mb.has(id)).map(([id, nome]) => linha(id, { nome })),
      ...q.terminais.filter((t) => mb.has('t:' + t.id)).map((t) => linha('t:' + t.id, { nome: t.nome, cor: t.cor, tipo: t.tipo })),
    ];
    return (this.#ultima = { quando: f.quando, nucleos: cpus().length, partes });
  }
}
