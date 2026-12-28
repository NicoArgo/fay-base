// Quem usa a memória e o processador do computador inteiro, por programa, e o encerrar de um deles.
// Só os processos do dono se abrem: os dos outros usuários (o sistema) entram somados numa linha, sem botão.
// Encerrar vem de clique na janela, nunca da voz (regra 1 do projeto), e não toca na FAY nem na sessão gráfica.
import { readFile, readdir, readlink, stat } from 'node:fs/promises';
import { cpus } from 'node:os';
import path from 'node:path';
import { lerMB, placa } from './partes.mjs';

const POR_SEGUNDO = 100; // CLK_TCK do Linux em x86 e ARM
const VALE = 2000, VELHA = 90000, MOSTRA = 300; // a janela mostra os 30 maiores e procura nos outros pelo nome
// Encerrar um destes derruba a sessão inteira ou o som: aparecem, mas sem botão.
const DO_SISTEMA = /^(systemd|\(sd-pam\)|dbus-(daemon|broker.*)|cosmic-(comp|session|panel|bg|osd|notifications|workspaces.*|settings-daemon|greeter.*|launcher|idle|applet.*|panel-button|app-library)|pipewire.*|wireplumber|Xwayland|Xorg|gnome-(shell|session.*|keyring.*)|xdg-.+|gvfs.+|at-spi.+|ibus.*|polkit.*|sway|login)$/;
const INTERPRETE = /^(node|electron|python[\d.]*|bash|sh|zsh|fish|deno|bun|java|ruby|perl)$/;

/** O executável do Claude instalado se chama pela versão ("2.1.355"): aí vale o nome que o processo se dá. */
export const programa = (exe, comm) => (!exe || /^[\d.]+$/.test(exe) ? comm || exe : exe);
/** O nome que se mostra: o do programa, e para `node` ou `python` também o roteiro, que é o que diz quem é. */
export function nomeDe({ exe, args = [] }) {
  if (!INTERPRETE.test(exe)) return exe;
  const roteiro = args.slice(1).find((a) => a && !a.startsWith('-') && a !== '.');
  return roteiro ? `${exe}: ${path.basename(roteiro)}` : exe;
}
/** O programa de cada processo: sobe pelos pais enquanto o executável é o mesmo. As 30 abas do navegador viram uma linha só. */
export function lideres(procs) {
  const de = new Map();
  for (const [pid, p] of procs) {
    let l = pid;
    for (let n = 0; n < 64; n++) { const pai = procs.get(procs.get(l).pai); if (!pai || pai.exe !== p.exe) break; l = procs.get(l).pai; }
    de.set(pid, l);
  }
  return de;
}
/**
 * Uma linha por programa, do que mais usa memória para o que menos. `fay`: os pids da FAY (núcleo e janelas); o que
 * descende deles é dela e vira uma linha só. `naPlaca`: pid -> MB. O processador sai de duas fotos: na primeira é null.
 */
export function resumir(antes, agora, { fay = new Set(), naPlaca = null } = {}) {
  const { procs } = agora, de = lideres(procs), grupos = new Map(), segundos = antes ? (agora.quando - antes.quando) / 1000 : 0;
  const daFay = (pid) => { for (let p = pid, n = 0; p > 1 && n < 64; p = procs.get(p)?.pai ?? 0, n++) if (fay.has(p)) return true; return false; };
  for (const [pid, p] of procs) {
    const dela = daFay(pid), chave = dela ? 'fay' : de.get(pid), lider = procs.get(de.get(pid));
    const g = grupos.get(chave) ?? { id: dela ? 0 : chave, nasceu: dela ? 0 : lider.nasceu, nome: dela ? 'FAY e os terminais dela' : nomeDe(lider), detalhe: dela ? 'O que cada parte gasta está em Uso, Quem consome.' : lider.args.join(' ').slice(0, 300), tipo: dela ? 'fay' : DO_SISTEMA.test(lider.exe) ? 'sistema' : 'seu', processos: 0, memoria: 0, tiques: 0, placa: 0, pids: [] };
    const v = antes?.procs.get(pid);
    g.processos++; g.memoria += p.mb; g.pids.push(pid); g.placa += naPlaca?.get(pid) ?? 0;
    g.tiques += v && v.nasceu === p.nasceu ? p.total - v.total : antes ? p.total : 0; // nascido no intervalo conta inteiro
    grupos.set(chave, g);
  }
  return [...grupos.values()].sort((a, b) => b.memoria - a.memoria).map(({ tiques, placa: mb, ...g }) => ({ ...g, memoria: Math.round(g.memoria), placa: naPlaca ? mb : null, processador: segundos > 0 ? Math.round(Math.max(0, tiques) / POR_SEGUNDO / segundos * 1000) / 10 : null }));
}

async function foto() {
  const meu = process.getuid(), quando = Date.now(), procs = new Map(); let alheios = 0, kb = 0;
  await Promise.all((await readdir('/proc')).filter((n) => /^\d+$/.test(n)).map(async (n) => {
    try {
      if ((await stat(`/proc/${n}`)).uid !== meu) {
        // Do processo alheio só se lê o `status`: memória própria (anônima) e o que foi para a troca.
        const s = await readFile(`/proc/${n}/status`, 'utf8'), m = +(s.match(/^RssAnon:\s+(\d+)/m)?.[1] ?? 0) + +(s.match(/^VmSwap:\s+(\d+)/m)?.[1] ?? 0);
        if (m) { alheios++; kb += m; }
        return;
      }
      const [s, exe, cmd, mb] = await Promise.all([readFile(`/proc/${n}/stat`, 'utf8'), readlink(`/proc/${n}/exe`).catch(() => ''), readFile(`/proc/${n}/cmdline`, 'utf8').catch(() => ''), lerMB(n)]);
      const fim = s.lastIndexOf(')'), f = s.slice(fim + 2).split(' ').map(Number);
      procs.set(+n, { pai: f[1], total: f[11] + f[12], nasceu: f[19], exe: programa(path.basename(exe.replace(/ \(deleted\)$/, '')), s.slice(s.indexOf('(') + 1, fim)), args: cmd.split('\0').filter(Boolean), mb });
    } catch { /* saiu entre listar e ler */ }
  }));
  return { quando, procs, sistema: { processos: alheios, memoria: Math.round(kb / 1024) } };
}

export class Processos {
  #antes = null; #medindo = null; #ultima = null; #fay;
  /** `fay()` devolve os pids da FAY de agora: o núcleo e as janelas. */
  constructor(fay = () => []) { this.#fay = fay; }
  /** Uma medida por vez, e a mesma para quem pedir junto. */
  medir() {
    if (this.#ultima && Date.now() - this.#ultima.quando < VALE) return Promise.resolve(this.#publico(this.#ultima));
    return (this.#medindo ??= this.#medir().finally(() => { this.#medindo = null; })).then((m) => this.#publico(m));
  }
  #publico({ grupos, ...m }) {
    const lista = grupos.map(({ pids, ...g }) => g), resto = lista.slice(MOSTRA);
    return { ...m, grupos: lista.slice(0, MOSTRA), outros: { n: resto.length, memoria: resto.reduce((s, g) => s + g.memoria, 0) } };
  }
  async #medir() {
    const [f, naPlaca] = await Promise.all([foto(), placa()]), a = this.#antes && f.quando - this.#antes.quando < VELHA ? this.#antes : null;
    this.#antes = f;
    return (this.#ultima = { quando: f.quando, nucleos: cpus().length, sistema: f.sistema, grupos: resumir(a, f, { fay: new Set([process.pid, ...this.#fay()]), naPlaca }) });
  }
  /**
   * Pede para o programa sair (TERM); `forcar` mata (KILL) o que não obedeceu. `nasceu` confere que o número ainda é do
   * mesmo programa: o sistema reaproveita número de processo, e o clique pode chegar depois de ele ter saído.
   */
  async encerrar({ id, nasceu, forcar = false } = {}) {
    this.#ultima = null;
    const f = await foto(), g = resumir(null, f, { fay: new Set([process.pid, ...this.#fay()]) }).find((x) => x.id === id && x.id !== 0);
    if (!g || g.nasceu !== nasceu) throw new Error('Esse programa já saiu.');
    if (g.tipo !== 'seu') throw new Error('Esse não se encerra daqui: é da sessão do sistema.');
    let n = 0;
    // Os filhos antes do pai: pai que sai primeiro pode deixar filho órfão rodando.
    for (const pid of g.pids.sort((a, b) => (a === id) - (b === id))) try { process.kill(pid, forcar ? 'SIGKILL' : 'SIGTERM'); n++; } catch { /* já saiu */ }
    console.error('processos:', forcar ? 'matei' : 'encerrei', g.nome, n, 'processos');
    return { n, nome: g.nome };
  }
}
