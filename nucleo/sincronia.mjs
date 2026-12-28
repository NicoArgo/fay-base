// O trabalho passa de um computador para o outro pelo GitHub (dono, 22/12/2026): puxa ao abrir, envia ao terminar.
// Nunca força, nunca junta versões de um projeto e nunca guarda arquivo solto: quando não dá, devolve a frase que diz por quê.
// A memória do Claude vai num repositório à parte, uma pasta por projeto com o nome do repositório dele: o mesmo projeto mora
// em ~/github num computador e na Área de trabalho no outro, e a pasta que o Claude escolhe sozinho sai do caminho.
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CASA, PASTA_CONFIG, gravarJson, lerJson } from './caminhos.mjs';
import { temSegredo } from './segredos.mjs';
import { dono } from './dono.mjs';
import { MAC } from './sistema.mjs';

export const PASTA_MEMORIAS = process.env.FAY_DIR ? path.join(PASTA_CONFIG, 'memorias') : path.join(process.env.XDG_DATA_HOME || path.join(CASA, '.local/share'), 'fay/memorias');
/** O sistema, e não o nome da máquina: é como o dono distingue os dois. */
export const COMPUTADOR = process.env.FAY_COMPUTADOR || (MAC ? 'Mac' : null) || (() => { try { return readFileSync('/etc/os-release', 'utf8').match(/^NAME="?([^"\n]+)/m)[1].replace(/ OS$/, ''); } catch { return os.hostname(); } })();

const ambiente = () => {
  // Marcas de um git que chamou a FAY apontariam para o repositório errado; e sem terminal ninguém responde a pergunta de senha.
  const e = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: 'ssh -oBatchMode=yes', LC_ALL: 'C',
    // Desiste de rede parada, e não de envio grande: as imagens do quadro podem somar centenas de MB na primeira vez.
    GIT_HTTP_LOW_SPEED_LIMIT: '1000', GIT_HTTP_LOW_SPEED_TIME: '20' };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete e[k];
  return e;
};
const git = (pasta, args, prazo = 10000) => new Promise((ok, nao) => execFile('git', ['-C', pasta, ...args], { timeout: prazo, maxBuffer: 16e6, env: ambiente() }, (e, s, erro) => (e ? nao(Object.assign(e, { dito: String(erro || e.message).trim() })) : ok(s))));
const tenta = (pasta, args, prazo) => git(pasta, args, prazo).then((s) => s.trim(), () => null);

// ---------- de quem é a pasta ----------
/** "https://github.com/ana/fay.git" -> { dono: 'ana', nome: 'fay' }. */
export function doRemoto(url) {
  const m = String(url ?? '').match(/(?:^|[/:@])github\.com[/:]([^/]+)\/(.+?)(?:\.git)?\/?$/i);
  return m ? { dono: m[1], nome: m[2] } : null;
}
export async function repositorio(pasta) {
  const raiz = await tenta(pasta, ['rev-parse', '--show-toplevel']); if (!raiz) return null;
  const url = await tenta(raiz, ['remote', 'get-url', 'origin']), teste = process.env.FAY_REMOTOS_DE_TESTE;
  const r = doRemoto(url) ?? (teste && url?.startsWith(teste) ? { dono: 'teste', nome: path.basename(url, '.git'), meu: true } : null), meu = dono().github.toLowerCase();
  return { raiz, ...r, meu: !!r && (r.meu === true || (!!meu && r.dono.toLowerCase() === meu)) };
}
export const simples = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sem-nome';
export async function chaveDaMemoria(pasta) {
  if (path.resolve(pasta) === CASA) return 'pasta-pessoal';
  const r = await repositorio(pasta);
  return r?.nome ? simples(r.meu ? r.nome : r.dono + '-' + r.nome) : 'pasta-' + simples(path.basename(r?.raiz ?? pasta));
}

// ---------- projetos ----------
// Neles o push põe no ar, e publicar pede o dono. Quais: { "publicam": ["nome"] } em ~/.config/fay/sincronia.json.
const PUBLICAM = [];
/** Além da lista, o repositório que diz publicar no próprio fluxo do GitHub. */
export function publica({ raiz, nome }) {
  const l = lerJson(path.join(PASTA_CONFIG, 'sincronia.json'), {}).publicam;
  if ([...PUBLICAM, ...(Array.isArray(l) ? l : [])].some((x) => String(x).toLowerCase() === nome.toLowerCase())) return true;
  const fluxos = path.join(raiz, '.github/workflows');
  try { return readdirSync(fluxos).some((f) => { const t = readFileSync(path.join(fluxos, f), 'utf8'); return /^\s*(on:.*\bpush\b|-?\s*push\s*:?\s*$)/m.test(t) && /deploy|publish|wrangler/i.test(t); }); } catch { return false; }
}
/** Usa a Cloudflare e o dono ainda não disse se enviar publica: a ligação feita pelo painel dela não deixa rastro no repositório. */
export function duvida({ raiz, nome }) {
  const l = lerJson(path.join(PASTA_CONFIG, 'sincronia.json'), {}).naoPublicam;
  if (Array.isArray(l) && l.some((x) => String(x).toLowerCase() === nome.toLowerCase())) return false;
  const tem = (p) => { try { return readdirSync(p).some((f) => /^wrangler\.(toml|jsonc?)$/.test(f)); } catch { return false; } };
  try { return tem(raiz) || readdirSync(raiz, { withFileTypes: true }).some((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules' && tem(path.join(raiz, d.name))); } catch { return false; }
}
/** A resposta do dono, uma vez por projeto. */
export async function classificar(pasta, publicaSim) {
  const r = await repositorio(pasta); if (!r?.meu) throw new Error('Este projeto não está no seu GitHub.');
  const f = path.join(PASTA_CONFIG, 'sincronia.json'), d = lerJson(f, {}), sem = (l) => (Array.isArray(l) ? l : []).filter((x) => String(x).toLowerCase() !== r.nome.toLowerCase());
  gravarJson(f, { ...d, publicam: [...sem(d.publicam), ...(publicaSim ? [r.nome] : [])], naoPublicam: [...sem(d.naoPublicam), ...(publicaSim ? [] : [r.nome])] });
}
const quantos = (n, um, varios) => (n === 1 ? '1 ' + um : n + ' ' + varios);
const conta = async (raiz) => { const s = await tenta(raiz, ['rev-list', '--left-right', '--count', 'HEAD...@{u}']); const m = s?.match(/^(\d+)\s+(\d+)$/); return m && { daqui: +m[1], deLa: +m[2] }; };

const filas = new Map();
/** Um git por vez em cada repositório: dois terminais terminando juntos disputariam a trava dele. */
function naVez(raiz, f) {
  const p = (filas.get(raiz) ?? Promise.resolve()).then(f, f); filas.set(raiz, p.catch(() => {}));
  return p;
}
/** Traz o que o outro computador enviou. Devolve o que dizer ao dono, ou null se não há nada a dizer. */
/** `ocupado()` se pergunta de novo no último instante: buscar no GitHub demora, e nesse meio alguém pode ter começado a trabalhar. */
export async function puxar(pasta, { ocupado = () => false } = {}) {
  const r = await repositorio(pasta); if (!r?.meu) return null;
  return naVez(r.raiz, async () => {
    if (!(await conta(r.raiz))) return null; // sem ramo remoto, ou no meio de outra coisa
    try { await git(r.raiz, ['fetch', '--quiet', 'origin']); } catch { return 'Não consegui ver no GitHub se há novidade do outro computador.'; }
    const { daqui, deLa } = await conta(r.raiz) ?? {};
    if (!deLa) return null;
    const novos = quantos(deLa, 'novidade', 'novidades');
    if (daqui) return `Este projeto andou nos dois computadores (${daqui} daqui, ${deLa} de lá). Peça ao Claude para juntar.`;
    if (await tenta(r.raiz, ['status', '--porcelain', '--untracked-files=no']) !== '') return `Há ${novos} do outro computador. Não puxei porque há arquivo mexido aqui, sem commit.`;
    if (ocupado()) return `Há ${novos} do outro computador. Não puxei porque outro terminal está trabalhando aqui.`;
    try { await git(r.raiz, ['merge', '--ff-only', '--quiet', '@{u}'], 30000); } catch { return `Há ${novos} do outro computador, e o Git não conseguiu puxar. Peça ao Claude para ver.`; }
    return `Puxei ${novos} do outro computador.`;
  });
}
/** Envia os commits já feitos. O que não tem commit fica, e ela avisa. */
export async function enviar(pasta) {
  const r = await repositorio(pasta); if (!r?.meu) return null;
  return naVez(r.raiz, async () => {
    const c = await conta(r.raiz); if (!c) return null;
    const soltos = (await tenta(r.raiz, ['status', '--porcelain']) ?? '').split('\n').filter(Boolean).length;
    const falta = soltos ? `${quantos(soltos, 'arquivo', 'arquivos')} sem commit: o outro computador ainda não vê.` : null;
    if (!c.daqui) return falta;
    const meus = quantos(c.daqui, 'commit', 'commits');
    if (publica(r)) return `${meus} por enviar. Neste projeto enviar publica, então fica com você.`;
    if (duvida(r)) return `${meus} por enviar. Este projeto usa a Cloudflare. Enviar publica?`; // a janela põe os botões ao ver o fim da frase
    const alvo = await tenta(r.raiz, ['rev-parse', '--abbrev-ref', '@{u}']), ramo = await tenta(r.raiz, ['branch', '--show-current']);
    if (!ramo || alvo !== 'origin/' + ramo) return `${meus} por enviar. O ramo daqui tem outro nome no GitHub, então não enviei.`;
    try { await git(r.raiz, ['push', '--quiet', 'origin', `HEAD:refs/heads/${ramo}`], 120000); } catch (e) {
      return /rejected|non-fast-forward|fetch first/i.test(e.dito) ? 'O outro computador enviou antes. Peça ao Claude para juntar e enviar.' : `Não consegui enviar ${meus} ao GitHub.`;
    }
    return falta ? `Enviei ${meus}. Ainda há ${falta}` : `Enviei ${meus}.`;
  });
}

// ---------- memória ----------
/** Os dois escrevem nas mesmas listas: a junção fica com as linhas de ambos, em vez de parar num conflito. */
const ATRIBUTOS = '*.md merge=union\n*.jsonl merge=union\n';
/** Trava que o Git deixa ao morrer no meio (queda de luz) barra tudo para sempre. Nenhum passo daqui a segura por 10 min. */
const TRAVA_VELHA = 10 * 60e3;
function tirarTravas(pasta) {
  const dentro = path.join(pasta, '.git'), l = readdirSync(dentro).filter((n) => n.endsWith('.lock'));
  try { l.push(...readdirSync(path.join(dentro, 'refs'), { recursive: true }).filter((n) => n.endsWith('.lock')).map((n) => path.join('refs', n))); } catch { /* repositório que ainda não tem ramo */ }
  for (const n of l) try { const f = path.join(dentro, n); if (Date.now() - statSync(f).mtimeMs > TRAVA_VELHA) { rmSync(f); console.error('memórias: tirei a trava velha', n); } } catch { /* saiu sozinha */ }
}
/** Onde guardar a segunda versão de uma nota que o Git não sabe juntar, sem passar por cima de nada. */
function aoLado(c) { for (let i = 1; ; i++) { const f = c.replace(/\.md$/, `-outra-versao${i > 1 ? '-' + i : ''}.md`); if (!existsSync(f)) return f; } }

export class Memorias {
  #vez = Promise.resolve();
  /** As notas que acabaram em duas versões nesta rodada, para dizer ao dono. */
  #dobradas = [];
  /** Quantas vezes seguidas não deu. */
  seguidas = 0;
  /** `par`: o que mais viaja junto (pareamento.mjs), levado antes e trazido depois do Git. */
  constructor(pasta = PASTA_MEMORIAS, par = null) { this.pasta = pasta; this.par = par; }
  get ligada() { return existsSync(path.join(this.pasta, '.git')); }
  /** Onde o Claude guarda as deste projeto; null deixa como ele faz sozinho. */
  async de(pasta) {
    if (!this.ligada) return null;
    const p = path.join(this.pasta, await chaveDaMemoria(pasta)); mkdirSync(p, { recursive: true, mode: 0o700 });
    return p;
  }
  /** Guarda, junta com o que o outro computador mandou e envia. Devolve o problema a dizer, ou null. */
  sincronizar() { const p = this.#vez.then(() => this.#sincronizar()); this.#vez = p.catch(() => {}); return p; }
  // A nota que parece ter senha fica aqui, sem commit, e o Git recusava juntar por cima dela: parava a sincronia inteira (vistoria de
  // 24/12/2026). Para juntar, ela sai da frente e volta com a mudança do outro. O cofre é o próprio .git, que nunca viaja.
  get #cofre() { return path.join(this.pasta, '.git/fay-presas.json'); }
  async #tirarDaFrente(presos) {
    const vem = new Set((await git(this.pasta, ['diff', '--name-only', '-z', 'HEAD...@{u}'])).split('\0')), guarda = {};
    for (const f of presos) if (vem.has(f)) guarda[f] = { texto: readFileSync(path.join(this.pasta, f), 'utf8'), base: await git(this.pasta, ['show', 'HEAD:' + f]).catch(() => null) };
    if (!Object.keys(guarda).length) return;
    gravarJson(this.#cofre, guarda); // antes de mexer: caindo a luz no meio, a volta seguinte devolve
    for (const [f, { base }] of Object.entries(guarda)) if (base === null) rmSync(path.join(this.pasta, f)); else await git(this.pasta, ['checkout', '--quiet', 'HEAD', '--', ':(literal)' + f]);
  }
  async #devolver() {
    if (!existsSync(this.#cofre)) return;
    for (const [f, { texto, base }] of Object.entries(JSON.parse(readFileSync(this.#cofre, 'utf8')))) {
      const c = path.join(this.pasta, f), deles = existsSync(c) ? readFileSync(c, 'utf8') : null; let fica = texto;
      if (deles !== null && deles !== base && deles !== texto) {
        const lados = [texto, base ?? '', deles].map((t, i) => { const a = this.#cofre + '.' + i; writeFileSync(a, t, { mode: 0o600 }); return a; });
        // Com byte nulo ele recusa, e recusaria em toda rodada: as duas ficam, lado a lado (vistoria de 25/12/2026, B5).
        try { fica = await git(this.pasta, ['merge-file', '-p', '--union', ...lados]); } catch { writeFileSync(aoLado(c), texto, { mode: 0o600 }); this.#dobradas.push(f); fica = deles; } finally { for (const a of lados) rmSync(a, { force: true }); }
      }
      mkdirSync(path.dirname(c), { recursive: true, mode: 0o700 }); writeFileSync(c, fica);
    }
    rmSync(this.#cofre);
  }
  /** Junta com o que veio. A união do Git não resolve nota apagada de um lado e editada do outro, e isso parava tudo: fica a que ainda
      existe (vistoria de 25/12/2026, M6). Nota que ele toma por binária fica nas duas versões. Outro conflito segue sendo do dono. */
  async #juntar(g) {
    // Só o `recursive` do Git 2.43 obedece ao no-renames. Aqui nada se renomeia: imagem apagada de um lado e outra igual nascida do outro viravam conflito, e tudo parava (25/12/2026).
    try { await g(['merge', '--quiet', '--no-edit', '-s', 'recursive', '-X', 'no-renames', '@{u}']); return; } catch (e) {
      const lados = new Map();
      for (const l of (await g(['ls-files', '-u', '-z'])).split('\0').filter(Boolean)) { const [antes, f] = l.split('\t'); lados.set(f, (lados.get(f) ?? '') + antes.split(' ')[2]); }
      if (!lados.size || [...lados].some(([f, q]) => !['12', '13'].includes(q) && !(f.endsWith('.md') && ['23', '123'].includes(q)))) throw e;
      const dobradas = [];
      for (const [f, q] of lados) {
        const so = ':(literal)' + f, c = path.join(this.pasta, f);
        await g(['checkout', '--quiet', q === '13' ? '--theirs' : '--ours', '--', so]);
        if (q.endsWith('23')) { const outra = aoLado(c); copyFileSync(c, outra); dobradas.push(f); await g(['checkout', '--quiet', '--theirs', '--', so]); await g(['add', '--', ':(literal)' + path.relative(this.pasta, outra)]); }
        await g(['add', '--', so]);
      }
      await g(['commit', '--quiet', '--no-verify', '--no-edit']); this.#dobradas.push(...dobradas);
    }
  }
  async #sincronizar() {
    if (!this.ligada) return null;
    this.#dobradas = [];
    const g = (args, prazo = 120000) => git(this.pasta, args, prazo), presos = [];
    let semIr = 0;
    try {
      tirarTravas(this.pasta); await this.#devolver();
      const atributos = path.join(this.pasta, '.gitattributes'); if (!existsSync(atributos) || readFileSync(atributos, 'utf8') !== ATRIBUTOS) writeFileSync(atributos, ATRIBUTOS);
      semIr = this.par?.levar() ?? 0;
      const mudados = (await g(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames'])).split('\0').filter(Boolean).map((x) => x.slice(3)).filter((x) => x.endsWith('.md') || x === '.gitattributes' || x.startsWith('comum-fay/'));
      const vao = mudados.filter((f) => {
        const c = path.join(this.pasta, f); if (!existsSync(c)) return true; // apagada também se conta
        if (!f.endsWith('.md')) return true; // o pareamento já olhou, registro por registro
        if (statSync(c).size < 1e6 && !temSegredo(readFileSync(c, 'utf8'))) return true;
        presos.push(f); return false;
      });
      if (vao.length) { for (let i = 0; i < vao.length; i += 200) await g(['add', '-A', '--', ...vao.slice(i, i + 200).map((f) => ':(literal)' + f)]); await g(['commit', '--quiet', '--no-verify', '-m', 'Memórias, no ' + COMPUTADOR]); }
      await g(['fetch', '--quiet', 'origin'], 900000);
      const c = await conta(this.pasta);
      if (c?.deLa) try { await this.#tirarDaFrente(presos); await this.#juntar(g); } catch (e) { console.error('memórias, ao juntar:', (e.dito ?? e.message).slice(0, 300)); await tenta(this.pasta, ['merge', '--abort']); this.seguidas++; return 'As memórias mudaram nos dois computadores e não consegui juntar. Nada se perdeu; peça ao Claude para ver.'; } finally { await this.#devolver(); }
      // Sem conta é repositório que ainda não recebeu nada: o primeiro envio cria o ramo lá.
      this.par?.trazer();
      if ((await conta(this.pasta))?.daqui || (!c && await tenta(this.pasta, ['rev-parse', '--verify', 'HEAD']))) await g(['push', '--quiet', '-u', 'origin', 'HEAD'], 900000);
      this.seguidas = 0;
    } catch (e) { this.seguidas++; console.error('memórias:', (e.dito ?? e.message).slice(0, 300)); return 'As memórias não foram ao GitHub agora. Tento de novo na próxima vez.'; }
    const gosto = semIr ? `${quantos(semIr, 'registro', 'registros')} de gosto, humor ou quadro com cara de senha não ${semIr === 1 ? 'foi' : 'foram'} ao GitHub.` : null;
    const notas = presos.length ? `${quantos(presos.length, 'memória parece', 'memórias parecem')} ter senha escrita e só ${presos.length === 1 ? 'fica' : 'ficam'} neste computador: ${presos.map((f) => path.basename(f, '.md')).slice(0, 3).join(', ')}.` : null;
    const duas = this.#dobradas.length ? `Não deu para juntar ${this.#dobradas.map((f) => path.basename(f, '.md')).slice(0, 3).join(', ')}: ficaram as duas versões, lado a lado.` : null;
    return [notas, duas, gosto].filter(Boolean).join(' ') || null;
  }
}
