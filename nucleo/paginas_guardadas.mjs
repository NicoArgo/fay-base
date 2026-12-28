// A cópia das páginas vivas do quadro. O cartão mostra o original, que segue mudando; quando ele some, vale a cópia.
// Nasceu de duas páginas perdidas: moravam em pasta temporária, que o computador esvazia (27/12/2026).
// Vai o .html e o que ele cita dentro da pasta dele, como na prévia (`servir`, em app/main.cjs). Nunca a pasta inteira: uma delas tinha 484 MB.
import { constants, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, realpath, rename, rm, stat, utimes } from 'node:fs/promises';
import path from 'node:path';
import { gravarJson, lerJson } from './caminhos.mjs';
import { PASTA_QUADRO } from './quadro.mjs';

const PASTA = path.join(PASTA_QUADRO, 'paginas'), MB = 1024 * 1024;
/** Quanto uma página pode levar. E por quanto tempo fica a de um cartão que saiu: o mesmo das cópias diárias, que podem trazê-lo de volta. */
const MAX = 200 * MB, MAX_TEXTO = 25 * MB, FICA = 30 * 864e5;
const EXT = 'html?|css|m?js|json|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|mp3|ogg|wav|mp4|webm', DE_PAGINA = new RegExp(`\\.(?:${EXT})$`, 'i'), COM_CITACAO = /\.(?:html?|css|m?js|json|svg)$/i;
const CITADO = new RegExp(`["'\`(]([^"'\`()<>\\n]{1,300}?\\.(?:${EXT}))(?:[?#][^"'\`()\\n]{0,200})?["'\`)]`, 'gi');
/** Nome montado pelo programa da página ("fotos/" + n, `fotos/${n}.png`): não dá para saber qual é, então vai a subpasta. */
const SUBPASTA = /["'`(](\.?\/?[\w-][\w ./-]{0,200}\/)(?:\$\{[^"'\n]{0,200})?["'`]/g;

const ficha = (id) => path.join(PASTA, id + '.json'), pastaDe = (id) => path.join(PASTA, id);
const info = (p) => stat(p).catch(() => null);

/** O que a página usa, com tamanho e data: Map de caminho relativo. `faltou`: o que passou do limite. */
export async function usados(pagina) {
  const real = await realpath(pagina), raiz = path.dirname(real), ha = new Map(), faltou = []; let total = 0;
  const por = async (alvo) => {
    let r; try { r = await realpath(alvo); } catch { return; }
    const rel = path.relative(raiz, r);
    if (!r.startsWith(raiz + path.sep) || ha.has(rel) || faltou.includes(rel) || !DE_PAGINA.test(r) || rel.split(path.sep).some((p) => p.startsWith('.'))) return;
    const s = await info(r); if (!s?.isFile()) return;
    if (total + s.size > MAX) { faltou.push(rel); return; }
    total += s.size; ha.set(rel, { de: r, n: s.size, m: Math.round(s.mtimeMs) });
    if (!COM_CITACAO.test(r) || s.size > MAX_TEXTO) return;
    // Fora o que já vem embutido, que não cita ninguém e é quase todo o tamanho.
    const t = (await readFile(r, 'utf8')).replace(/;base64,[A-Za-z0-9+/=]+/g, ''), solto = (u) => { try { return decodeURIComponent(u); } catch { return u; } };
    for (const u of new Set([...t.matchAll(CITADO)].map((m) => solto(m[1])))) if (!/^[a-z][a-z\d+.-]*:|^\/\//i.test(u)) for (const base of new Set([path.dirname(r), raiz])) await por(path.join(base, u));
    for (const u of new Set([...t.matchAll(SUBPASTA)].map((m) => m[1]))) {
      const p = path.join(raiz, u); if (path.resolve(p) === raiz || !p.startsWith(raiz + path.sep)) continue;
      for (const n of await readdir(p).catch(() => [])) await por(path.join(p, n));
    }
  };
  await por(real);
  return { arquivos: ha, faltou, bytes: total };
}

/** A pasta de onde a página se lê: a do original, a da cópia, ou nenhuma. */
export async function pastaDaPagina(c) {
  if (!c?.pagina || !/^[\w-]{1,64}$/.test(c.id)) return null;
  if ((await info(c.pagina))?.isFile()) return path.dirname(c.pagina);
  return lerJson(ficha(c.id), null)?.pagina === c.pagina && existsSync(path.join(pastaDe(c.id), path.basename(c.pagina))) ? pastaDe(c.id) : null;
}
export const arquivoDaPagina = async (c) => { const p = await pastaDaPagina(c); return p && path.join(p, path.basename(c.pagina)); };

export class PaginasGuardadas {
  #fichas = new Map(); #fila = Promise.resolve();
  constructor() {
    mkdirSync(PASTA, { recursive: true, mode: 0o700 });
    for (const n of readdirSync(PASTA)) if (n.endsWith('.json')) { const f = lerJson(path.join(PASTA, n), null); if (f?.pagina) this.#fichas.set(n.slice(0, -5), f); }
  }
  /** Bytes de cada cópia, para o painel de gasto. */
  get pesos() { return new Map([...this.#fichas].map(([id, f]) => [id, f.bytes ?? 0])); }
  /** O cartão mudou: só trabalha se a página é outra. Mover o cartão passa por aqui dezenas de vezes. */
  tocou(c) { const f = this.#fichas.get(c.id); if (c.tipo === 'pagina' && c.pagina && !c.convidado && (f?.pagina !== c.pagina || f.versao !== c.versao)) this.guardar(c); }
  /** Uma por vez, e nunca derruba o núcleo, que segura os terminais. */
  guardar(c) { const { id, pagina, versao } = c; return (this.#fila = this.#fila.then(() => this.#guardar(id, pagina, versao)).catch((e) => { console.error('Não guardei a cópia da página', id, e.message); })); }
  async #guardar(id, pagina, versao) {
    if (!/^[\w-]{1,64}$/.test(id) || !(await info(pagina))?.size) return; // sumiu, ou está vazia: a cópia de antes vale mais
    const { arquivos, faltou, bytes } = await usados(pagina), marca = JSON.stringify([...arquivos].map(([r, a]) => [r, a.n, a.m]).sort()), antes = this.#fichas.get(id);
    const f = { pagina, versao, marca, bytes, faltou, quando: Date.now() };
    if (antes?.marca !== marca || antes.pagina !== pagina || !existsSync(path.join(pastaDe(id), path.basename(pagina)))) {
      const meio = pastaDe(id) + '.meio'; await rm(meio, { recursive: true, force: true });
      for (const [r, a] of arquivos) {
        const para = path.join(meio, r); await mkdir(path.dirname(para), { recursive: true, mode: 0o700 });
        await copyFile(a.de, para, constants.COPYFILE_FICLONE); await utimes(para, new Date(), new Date(a.m)); // a data é o que diz se a foto guardada ainda vale
      }
      await rm(pastaDe(id), { recursive: true, force: true }); await rename(meio, pastaDe(id));
    }
    this.#fichas.set(id, f); gravarJson(ficha(id), f);
  }
  /** Ao abrir e de hora em hora: a página viva muda depois de publicada. `cartoes` vazio pode ser lista ilegível, e aí nada sai. */
  async passar(cartoes) {
    for (const c of cartoes) if (c.tipo === 'pagina' && c.pagina && !c.convidado) this.guardar(c);
    await this.#fila; if (!cartoes.length) return;
    const ha = new Set(cartoes.map((c) => c.id));
    for (const [id, f] of this.#fichas) {
      if (ha.has(id)) { if (f.fora) { delete f.fora; gravarJson(ficha(id), f); } continue; }
      if (!f.fora) { f.fora = Date.now(); gravarJson(ficha(id), f); continue; }
      if (Date.now() - f.fora < FICA) continue;
      await rm(pastaDe(id), { recursive: true, force: true }); await rm(ficha(id), { force: true }); this.#fichas.delete(id);
    }
  }
}
