// O celular como máquina extra: nota que ele chegou na rede de casa e abre o terminal dele sozinha. O lado de lá está em
// tools/termux/, e quem liga os dois é tools/ligar-termux.mjs.
// - Só procura na rede em que foi ligado (a do mesmo roteador): noutra, estaria batendo na porta de aparelho dos outros.
// - Quem garante que é ele é a chave do aparelho, conferida pelo ssh, e não o endereço, que o roteador troca.
// - Fechado pelo dono, só reabre quando o celular sair e voltar; se foi a rede que caiu, reabre assim que der.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { CASA, PASTA_CONFIG, gravarJson, lerJson } from './caminhos.mjs';

export const ID = 'termux', PORTA = 8022, CHAVE = path.join(CASA, '.ssh/fay-termux');
const ARQUIVO = path.join(PASTA_CONFIG, 'meus-agentes.json');
export const argsDoSsh = ['-i', CHAVE, '-p', String(PORTA), '-o', 'IdentitiesOnly=yes', '-o', 'HostKeyAlias=fay-termux', '-o', 'StrictHostKeyChecking=accept-new', '-o', 'PasswordAuthentication=no', '-o', 'KbdInteractiveAuthentication=no', '-o', 'ConnectTimeout=8', '-o', 'ServerAliveInterval=20'];

const lista = () => { const l = lerJson(ARQUIVO, []); return Array.isArray(l) ? l : []; };
export const lerMaquina = () => { const m = lista().find((a) => a?.id === ID); return m?.rede?.usuario && m.rede.ip ? m : null; };
export function gravarMaquina({ usuario, ip, roteador, sozinho = true }) {
  gravarJson(ARQUIVO, [...lista().filter((a) => a?.id !== ID), { id: ID, nome: 'Celular', comando: 'ssh', args: [...argsDoSsh, '-t', `${usuario}@${ip}`], soNoComputador: true, sozinho, rede: { usuario, ip, roteador } }]);
}
/** Os endereços físicos dos roteadores de agora; com VPN há mais de um. */
export function roteadores(rotas = readFileSync('/proc/net/route', 'utf8'), vizinhos = readFileSync('/proc/net/arp', 'utf8')) {
  const saidas = rotas.trim().split('\n').slice(1).map((l) => l.split(/\s+/)).filter((c) => c[1] === '00000000' && c[2] !== '00000000').map((c) => c[2].match(/../g).reverse().map((h) => parseInt(h, 16)).join('.'));
  return vizinhos.trim().split('\n').slice(1).map((l) => l.split(/\s+/)).filter((c) => saidas.includes(c[0]) && c[3] !== '00:00:00:00:00:00').map((c) => c[3]);
}
const atende = (ip, ms) => new Promise((ok) => { const s = net.connect({ host: ip, port: PORTA }), fim = (v) => { s.destroy(); ok(v); }; s.setTimeout(ms, () => fim(false)); s.on('connect', () => fim(true)); s.on('error', () => fim(false)); });
export const entra = (usuario, ip) => new Promise((ok) => execFile('ssh', [...argsDoSsh, '-o', 'BatchMode=yes', `${usuario}@${ip}`, 'true'], { timeout: 15000 }, (e) => ok(!e)));
/** O endereço mudou: bate só na porta do Termux, só na faixa desta máquina, 32 por vez (uns 8 s). */
export async function procurar(usuario) {
  const meus = Object.values(os.networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal && i.netmask === '255.255.255.0').map((i) => i.address), achados = [];
  const todos = [...new Set(meus.map((m) => m.replace(/\d+$/, '')))].flatMap((f) => Array.from({ length: 254 }, (_, i) => f + (i + 1))).filter((ip) => !meus.includes(ip));
  await Promise.all(Array.from({ length: 32 }, async () => { for (let ip; (ip = todos.shift());) if (await atende(ip, 1000)) achados.push(ip); }));
  for (const ip of achados) if (await entra(usuario, ip)) return ip;
  return null;
}

const DE_VERDADE = { ler: lerMaquina, gravar: gravarMaquina, roteadores, atende: (ip) => atende(ip, 3000), procurar, agora: Date.now };
export class Vigia {
  #f; #perto = false; #falhas = 0; #andando = false; #recuo = 0; #ate = 0; #estado = 'sem';
  /** `aberto()` diz se já há terminal dele; `abrir()` abre um. */
  constructor({ aberto, abrir, aoMudar = () => {}, aviso = () => {}, ...f }) { this.#f = { ...DE_VERDADE, ...f, aberto, abrir, aoMudar, aviso }; }
  publico() { const m = this.#f.ler(); return { existe: !!m, sozinho: m ? m.sozinho !== false : false, estado: m ? this.#estado : 'sem' }; }
  #por(e) { if (e !== this.#estado) { this.#estado = e; this.#f.aoMudar(this.publico()); } }
  ajustar({ sozinho }) {
    const m = this.#f.ler(); if (!m) throw new Error('O Termux do celular ainda não foi ligado a este computador.');
    // Ligar de novo é pedir para conectar agora, mesmo que ele tenha fechado o terminal antes.
    if (typeof sozinho === 'boolean') { this.#f.gravar({ ...m.rede, sozinho }); this.#perto = false; this.#ate = 0; }
    this.#f.aoMudar(this.publico()); this.passo(); return this.publico();
  }
  /** O terminal dele acabou. O ssh sai com 255 quando a ligação cai; com outro número, foi o dono que saiu. */
  saiu(codigo, durou) {
    if (codigo !== 255) return;
    this.#perto = false; this.#recuo = durou > 60000 ? 0 : Math.min(600000, (this.#recuo || 15000) * 2); this.#ate = this.#f.agora() + this.#recuo;
  }
  async passo() {
    if (this.#andando) return; this.#andando = true;
    try { await this.#olhar(); } catch (e) { this.#f.aviso('termux:', e.message); } finally { this.#andando = false; }
  }
  async #olhar() {
    const f = this.#f, m = f.ler(); if (!m) return this.#por('sem');
    if (f.aberto()) { this.#perto = true; this.#falhas = 0; return this.#por('ligado'); }
    if (m.sozinho === false) return this.#por('desligado');
    if (!f.roteadores().includes(m.rede.roteador)) { this.#perto = false; return this.#por('fora'); }
    if (!(await f.atende(m.rede.ip))) {
      // Uma falha só é o Wi-Fi do celular cochilando. Procurar na rede: na segunda, e depois a cada 5 min.
      if (++this.#falhas < 2) return;
      this.#perto = false; this.#por('longe'); if (this.#falhas % 20 !== 2) return;
      const ip = await f.procurar(m.rede.usuario); if (!ip) return;
      f.gravar({ ...m.rede, ip, sozinho: f.ler()?.sozinho !== false }); f.aviso('termux: endereço novo');
    }
    this.#falhas = 0;
    if (this.#perto) return this.#por('fechado');
    if (f.agora() < this.#ate || f.aberto() || f.ler()?.sozinho === false) return;
    this.#perto = true; await f.abrir(); this.#por('ligado');
  }
}
