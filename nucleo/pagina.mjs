// A página viva do quadro num arquivo só, para rodar fora daqui (o Quadro do Covil).
// Vai o .html e o que ele aponta dentro da pasta dele: a mesma regra da prévia (`servir`, em app/main.cjs). Nunca a pasta
// inteira: nela pode haver coisa que a página não usa e que o dono não quis mandar.
import { readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fotoLimpa, temLugar } from './foto_limpa.mjs';
import { semCaminho, temSegredo } from './segredos.mjs';

export const MAX_PAGINA = 25 * 1024 * 1024; // o limite de arquivo do Covil
const TIPO = { css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm' };
const deFora = (u) => /^(https?:)?\/\//i.test(u);

const meu = (t) => Object.assign(new Error(t), { meu: true });
const DE_TEXTO = /^(?:text\/|application\/(?:json|javascript|xml)|image\/svg)/;
/** Trocar no meio de um programa o quebraria: aqui se recusa, em vez de censurar. */
const conferir = (t, onde) => { if (temSegredo(t)) throw meu(`${onde} parece ter uma senha ou chave escrita. Tire antes de compartilhar.`); return t; };
/** Conferido e limpo antes de virar base64: depois disso ninguém enxerga o que há dentro (vistoria de 25/12/2026). */
function preparar(bytes, tipo, nome) {
  if (DE_TEXTO.test(tipo)) { let t = semCaminho(conferir(bytes.toString('utf8'), `O arquivo ${nome}, que a página usa,`)); if (tipo === 'text/css') t = semNotas(t); return Buffer.from(t); }
  if (/^image\/(png|jpeg|gif|webp)$/.test(tipo)) try { return fotoLimpa(bytes); } catch { throw meu(`Não consegui tirar os dados escondidos (lugar, aparelho) da imagem ${nome}, que a página usa. Troque por uma captura dela.`); }
  if (/^(video|audio)\//.test(tipo) && temLugar(bytes)) throw meu(`O arquivo ${nome}, que a página usa, diz o lugar onde foi gravado. Tire isso antes de compartilhar.`);
  return bytes;
}
/** Comentário de estilo sai; o que está entre aspas, ou num endereço, fica. */
const semNotas = (css) => css.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\([^)]*\)|\/\*[\s\S]*?\*\//g, (t) => (t.startsWith('/*') ? '' : t));

/** Devolve { html, faltou, comentarios }: `faltou` são os endereços que lá não vão carregar, para o dono saber antes de alguém ver quebrado;
    `comentarios`, se o programa dela leva anotação junto. Tirá-las sem entender o programa poderia quebrá-lo, então ele é avisado. */
export function empacotar(arquivo) {
  let raiz; try {
    raiz = realpathSync(path.dirname(arquivo));
    // Um atalho no lugar da página levaria um arquivo de fora da pasta, que a prévia daqui nem mostra.
    if (!realpathSync(arquivo).startsWith(raiz + path.sep)) throw meu('A página deste cartão é um atalho para outra pasta. Compartilhe a original.');
    if (statSync(arquivo).size > MAX_PAGINA) throw meu('A página passa de 25 MB, o limite do Covil.');
  } catch (e) { throw e.meu ? e : new Error('A página deste cartão não está neste computador.'); }
  const faltou = new Set(); let total = 0, comentarios = false;
  const ler = (u, base) => {
    if (deFora(u)) { faltou.add(u); return null; }
    let relativo; try { relativo = decodeURIComponent(u.split(/[?#]/)[0]); } catch { return null; }
    // Endereço montado pelo programa da página (`${rosto}`) não é arquivo.
    if (!relativo || /[${}<>+]|^[a-z][a-z\d+.-]*:/i.test(relativo)) return null;
    const tipo = TIPO[path.extname(relativo).slice(1).toLowerCase()];
    try {
      const real = realpathSync(path.resolve(base, '.' + path.sep + relativo));
      if (!tipo || !real.startsWith(raiz + path.sep) || path.relative(raiz, real).split(path.sep).some((p) => p.startsWith('.'))) throw 0;
      const crus = readFileSync(real); total += crus.length; if (total > MAX_PAGINA) throw meu('A página, com os arquivos dela, passa de 25 MB, o limite do Covil.');
      const bytes = preparar(crus, tipo, relativo);
      return { bytes, tipo, pasta: path.dirname(real) };
    } catch (e) { if (e.meu) throw e; faltou.add(relativo); return null; }
  };
  const dados = (u, base) => { const a = /^(data:|blob:|#|javascript:|about:)/i.test(u) ? null : ler(u, base); return a && `data:${a.tipo};base64,${a.bytes.toString('base64')}`; };
  const css = (t, base) => semNotas(t).replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (tudo, _a, u) => { const d = dados(u, base); return d ? `url("${d}")` : tudo; })
    .replace(/@import\s+(?:url\()?["']([^"']+)["']\)?/g, (tudo, u) => { faltou.add(u); return tudo; });
  const atributo = (tag, nome) => { const m = new RegExp(`\\s${nome}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag); return m ? m[1] ?? m[2] ?? m[3] : null; };
  const semAtributo = (tag, nome) => tag.replace(new RegExp(`\\s${nome}\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s>]+)`, 'i'), '');
  // Numa passada só, bloco a bloco: o miolo de um <script> não é marcação, e trocar "src=" lá dentro quebraria o programa.
  const html = readFileSync(arquivo, 'utf8').replace(/<!--[\s\S]*?-->|(<script\b[^>]*>)([\s\S]*?)<\/script\s*>|(<style\b[^>]*>)([\s\S]*?)<\/style\s*>|<(?:link|img|source|video|audio|image|input|use)\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi, (tudo, script, programa, estilo, regras) => {
    if (script) {
      const src = atributo(script, 'src');
      if (src !== null) { const a = ler(src, raiz); if (!a) return tudo; programa = a.bytes.toString('utf8'); script = semAtributo(script, 'src'); }
      // Um módulo que chama outro arquivo não tem como achá-lo lá.
      for (const m of programa.matchAll(/(?:^|[;\n])\s*(?:import|export)\b[^;'"()]*?["'](\.{0,2}\/[^"']+)["']/g)) faltou.add(m[1]);
      if (/(?:^|[\n;{}])\s*(?:\/\/|\/\*)/.test(programa)) comentarios = true;
      return src === null ? tudo : script + programa.replace(/<\/(script)/gi, '<\\/$1') + '</script>';
    }
    if (estilo) return estilo + css(regras, raiz) + '</style>';
    if (/^<link/i.test(tudo)) {
      const rel = atributo(tudo, 'rel') ?? '', href = atributo(tudo, 'href');
      if (!href || !/stylesheet/i.test(rel)) return tudo;
      const a = ler(href, raiz); if (!a) return tudo;
      const midia = atributo(tudo, 'media'); return `<style${midia ? ` media="${midia}"` : ''}>${css(a.bytes.toString('utf8'), a.pasta).replace(/<\/style/gi, '<\\/style')}</style>`;
    }
    if (tudo.startsWith('<!--')) return ''; // anotação de quem fez a página
    for (const nome of ['src', 'poster', 'href']) { const u = atributo(tudo, nome), d = u && dados(u, raiz); if (d) tudo = tudo.replace(u, () => d); }
    return tudo;
  }).replace(/(\sstyle\s*=\s*")([^"]*url\([^"]*)(")/gi, (_t, a, regras, z) => a + css(regras, raiz).replace(/url\("([^"]+)"\)/g, 'url($1)') + z);
  // O que já veio embutido em texto se abre para conferir; imagem embutida sai da conta.
  conferir(html.replace(/data:([\w/+.-]+)(?:;[\w=-]+)*;base64,([\w+/=]+)/g, (_t, tipo, d) => (DE_TEXTO.test(tipo) ? Buffer.from(d, 'base64').toString('utf8') : '')), 'A página');
  const bytes = Buffer.from(semCaminho(html));
  if (bytes.length > MAX_PAGINA) throw new Error('A página, com os arquivos dela, passa de 25 MB, o limite do Covil.');
  return { html: bytes, faltou: [...faltou], comentarios };
}
