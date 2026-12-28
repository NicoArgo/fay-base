// O quadro: cartões que os terminais publicam e o dono responde. Os arquivos são copiados para cá, para o cartão
// não ficar em branco quando o original muda; página mostra o original, que é prévia viva, e tem cópia para quando ele some (paginas_guardadas.mjs).
import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync, appendFileSync, openSync, readSync, closeSync } from 'node:fs';
import { copyFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { aproximar } from './aproximar.mjs';
import { PASTA_CONFIG, gravarJson, lerJson } from './caminhos.mjs';

export const PASTA_QUADRO = path.join(PASTA_CONFIG, 'quadro');
const ARQUIVOS = path.join(PASTA_QUADRO, 'arquivos');
const LISTA = path.join(PASTA_QUADRO, 'cartoes.json');
const SOLTOS = path.join(PASTA_QUADRO, 'soltos.json');
const GOSTO = path.join(PASTA_CONFIG, 'gosto.jsonl');
export const TIPOS = ['imagem', 'pagina', 'comparacao', 'link', 'paleta', 'texto'];
/** Só o dono põe: agente publica o que se julga pelo olho parado. */
export const MIDIAS = ['video', 'audio'];
/** Falando um montão, a nota passa fácil dos 8 mil de um cartão de texto. */
const MAX_NOTA = 40000, MAX_PLANO = 19000;
const MB = 1024 * 1024, MAX_IMAGEM = 25 * MB, MAX_MIDIA = { imagem: 25, video: 200, audio: 50 };
/** Passos de Desfazer guardados, e em quanto tempo dois toques seguidos (setas, digitação) contam como um só. */
const PASSOS = 100, JUNTA_MS = 2000;
const TAMANHO = { imagem: [360, 300], pagina: [440, 340], comparacao: [440, 320], link: [300, 130], paleta: [340, 170], texto: [320, 220], nota: [280, 180], video: [480, 340], audio: [340, 130], pilha: [320, 270] };
const FOLGA = 24, COLUNAS = 4 * 464;

/** O tipo pelos bytes, não pelo nome. */
export function tipoDaImagem(b) {
  if (b.subarray(0, 4).toString('hex') === '89504e47') return 'png';
  if (b.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg';
  if (b.subarray(0, 4).toString() === 'GIF8') return 'gif';
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'webp';
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(b.toString('utf8'))) return 'svg';
  return null;
}
/** Vídeo e som, também pelos bytes. */
export function tipoDaMidia(b) {
  const img = tipoDaImagem(b); if (img) return { tipo: 'imagem', ext: img };
  const t = (de, ate) => b.subarray(de, ate).toString('latin1');
  if (t(4, 8) === 'ftyp') return /^M4[AB]/.test(t(8, 12)) ? { tipo: 'audio', ext: 'm4a' } : { tipo: 'video', ext: 'mp4' };
  if (b.subarray(0, 4).toString('hex') === '1a45dfa3') return { tipo: 'video', ext: 'webm' };
  if (t(0, 4) === 'RIFF' && t(8, 12) === 'WAVE') return { tipo: 'audio', ext: 'wav' };
  if (t(0, 4) === 'OggS') return { tipo: 'audio', ext: 'ogg' };
  if (t(0, 3) === 'ID3' || (b[0] === 0xff && [0xfb, 0xf3, 0xf2].includes(b[1]))) return { tipo: 'audio', ext: 'mp3' };
  return null;
}
/** O primeiro vão livre, de cima para baixo e da esquerda para a direita. */
export function vaoLivre(cartoes, w, h) {
  const bate = (x, y) => cartoes.some((c) => !c.pilha && !c.arquivado && x < c.x + c.w + FOLGA && x + w + FOLGA > c.x && y < c.y + c.h + FOLGA && y + h + FOLGA > c.y);
  for (let y = 0; ; y += 20) for (let x = 0; x + w <= COLUNAS; x += 20) if (!bate(x, y)) return { x, y };
}
const texto = (s, n) => String(s ?? '').trim().slice(0, n);

const cor = (s) => (/^#[0-9a-f]{6}$/i.test(s || '') ? s : null);
/** Sem título próprio: as primeiras palavras. */
const tituloDaNota = (t, preso) => { const l = t.trim().split('\n')[0]; return l ? (l.length > 48 ? l.slice(0, 47).replace(/\s+\S*$/, '') + '…' : l) : preso ? 'Balão' : 'Nota'; };

export class Quadro {
  // O Desfazer vive na memória e some ao reiniciar. Cada passo: cartão -> [como era, como ficou], em JSON; null é "não existia".
  feitos = []; desfeitos = []; passos = 0; emGesto = false;
  copiados = []; // o que o Ctrl+C levou, em JSON: vale mesmo se o original sair do quadro
  constructor(aoMudar, aoSumir = () => {}) {
    mkdirSync(ARQUIVOS, { recursive: true, mode: 0o700 });
    const lidos = lerJson(LISTA, null); this.cartoes = lidos ?? [];
    this.aoMudar = (c) => { if (!this.emGesto) aoMudar(c); }; this.aoSumir = aoSumir;
    // Arquivo que saiu do quadro espera o Desfazer. Com a lista ilegível nada parece em uso: aí não se apaga nada.
    this.soltos = lerJson(SOLTOS, {}); if (lidos) this.limpar();
  }
  salvar() { if (!this.emGesto) gravarJson(LISTA, this.cartoes); }

  // ---------- desfazer ----------
  foto() { return new Map(this.cartoes.map((c) => [c.id, JSON.stringify(c)])); }
  /** Grava e avisa o que mudou desde a foto; devolve o passo. */
  conferir(antes) {
    const agora = this.foto(), m = new Map();
    for (const id of new Set([...antes.keys(), ...agora.keys()])) { const a = antes.get(id) ?? null, d = agora.get(id) ?? null; if (a !== d) m.set(id, [a, d]); }
    if (!m.size) return m;
    for (const [a, d] of m.values()) if (a && !d) this.soltar(JSON.parse(a));
    this.salvar();
    for (const [id, [, d]] of m) if (d) this.aoMudar(this.cartoes.find((c) => c.id === id)); else this.aoSumir(id);
    return m;
  }
  /** Tudo o que o dono faz passa por aqui e vira um passo do Desfazer. Falhou no meio, volta inteiro.
      Mesma `chave` em seguida junta no passo anterior: `passo:` sempre, o resto só em JUNTA_MS. */
  gesto(chave, fn, sempre = false) {
    const antes = this.foto(); let r;
    this.emGesto = true;
    try { r = fn(); } catch (e) { this.cartoes = [...antes.values()].map((s) => JSON.parse(s)); throw e; } finally { this.emGesto = false; }
    const m = this.conferir(antes); if (!m.size) return r;
    const k = typeof chave === 'function' ? chave(r) : chave, ult = this.feitos.at(-1), agora = Date.now(), refaz = this.desfeitos.length;
    this.desfeitos = [];
    if (k && ult?.k === k && (sempre || k.startsWith('passo:') || agora - ult.quando < JUNTA_MS)) {
      for (const [id, [a, d]] of m) { const v = ult.m.get(id), de = v ? v[0] : a; if (de === d) ult.m.delete(id); else ult.m.set(id, [de, d]); }
      ult.quando = agora; if (!ult.m.size) this.feitos.pop(); // nota que nasceu e saiu vazia não deixa passo
    } else this.feitos.push({ id: ++this.passos, k, quando: agora, m });
    const passou = this.feitos.length > PASSOS; if (passou) this.feitos.shift();
    if (passou || refaz) this.limpar();
    return r;
  }
  /** Leva só os campos daquele passo: a versão nova que um terminal publicou depois não se perde. */
  aplicar(p, lado) {
    const antes = this.foto();
    for (const [id, par] of p.m) {
      const alvo = par[lado] && JSON.parse(par[lado]), origem = par[1 - lado] && JSON.parse(par[1 - lado]), c = this.cartoes.find((x) => x.id === id);
      if (!alvo) { if (c) { par[1 - lado] = JSON.stringify(c); this.cartoes = this.cartoes.filter((x) => x !== c); } }
      else if (!origem) { if (!c) this.cartoes.push(alvo); }
      else if (c) for (const k of new Set([...Object.keys(alvo), ...Object.keys(origem)])) {
        if (JSON.stringify(alvo[k]) === JSON.stringify(origem[k])) continue;
        if (k === 'liga') {
          const de = origem.liga ?? [], para = alvo.liga ?? [], tem = (l, x) => l.some((y) => y.para === x.para && y.rotulo === x.rotulo), novas = para.filter((l) => !tem(de, l));
          c.liga = [...(c.liga ?? []).filter((l) => (tem(para, l) || !tem(de, l)) && !novas.some((n) => n.para === l.para)), ...novas];
        } else if (alvo[k] === undefined) delete c[k]; else c[k] = alvo[k];
      }
    }
    this.cartoes = this.cartoes.filter((c) => c.tipo !== 'pilha' || this.naPilha(c.id).length); // o passo levou os de dentro
    this.arrumar();
    this.conferir(antes);
  }
  /** Sem `id`, o último passo. Devolve false quando não há o que desfazer. */
  desfazer(id = null) {
    const i = id === null ? this.feitos.length - 1 : this.feitos.findIndex((p) => p.id === id);
    if (i < 0) { if (id === null) return false; throw new Error('Isso não dá mais para desfazer.'); }
    const [p] = this.feitos.splice(i, 1); this.aplicar(p, 0); this.desfeitos.push(p); return true;
  }
  refazer() { const p = this.desfeitos.pop(); if (!p) return false; this.aplicar(p, 1); p.quando = 0; this.feitos.push(p); return true; }
  /** Ninguém fica preso, ligado ou guardado em quem não existe mais. */
  arrumar() {
    const ha = new Set(this.cartoes.map((c) => c.id));
    for (const c of this.cartoes) {
      if (c.preso && !ha.has(c.preso)) c.preso = null;
      if (c.liga?.some((l) => !ha.has(l.para))) c.liga = c.liga.filter((l) => ha.has(l.para));
      if (c.pilha && !ha.has(c.pilha)) delete c.pilha;
    }
  }
  get ultimo() { return this.feitos.at(-1)?.id ?? null; }

  /** O que veio do outro computador: [id, cartão ou null]. Não é gesto do dono aqui, então não entra no Desfazer. */
  receber(mudam) {
    const antes = this.foto();
    for (const [id, novo] of mudam) {
      const i = this.cartoes.findIndex((c) => c.id === id);
      if (!novo) { if (i >= 0) this.cartoes.splice(i, 1); continue; }
      if (i < 0) { this.cartoes.push(novo); continue; }
      const v = this.cartoes[i], sairam = [v.arquivo, v.arquivo2].filter((a) => a && a !== novo.arquivo && a !== novo.arquivo2); if (sairam.length) this.soltar({ arquivo: sairam[0], arquivo2: sairam[1] });
      this.cartoes[i] = novo;
    }
    this.arrumar();
    this.conferir(antes);
  }

  // ---------- arquivos que saíram do quadro ----------
  soltar(c) {
    const l = [c.arquivo, c.arquivo2, ...(c.respostas ?? []).map((r) => r.risco)].filter(Boolean); if (!l.length) return;
    for (const a of l) this.soltos[a] = Date.now();
    gravarJson(SOLTOS, this.soltos);
  }
  /** Apaga do disco o que ninguém mais cita: nem cartão, nem passo do Desfazer, nem o copiado. */
  limpar() {
    const nomes = Object.keys(this.soltos); if (!nomes.length) return;
    const citado = JSON.stringify(this.cartoes) + this.copiados.join('') + [...this.feitos, ...this.desfeitos].flatMap((p) => [...p.m.values()].flat()).join('');
    let mudou = false;
    for (const a of nomes) {
      if (Date.now() - this.soltos[a] < 60000) continue; // recém-guardado, ainda a caminho de virar cartão
      if (!citado.includes(a)) rmSync(path.join(ARQUIVOS, path.basename(a)), { force: true });
      delete this.soltos[a]; mudou = true;
    }
    if (mudou) gravarJson(SOLTOS, this.soltos);
  }
  /** Traz o arquivo do dono para cá, antes de virar cartão: a janela mede e publica já no tamanho certo. */
  async guardarMidia({ caminho, bytes }) {
    if (bytes) { const nome = this.guardarBytes(bytes); this.soltar({ arquivo: nome }); return { tipo: 'imagem', arquivo: nome }; }
    if (typeof caminho !== 'string' || !path.isAbsolute(caminho)) throw new Error('Não achei esse arquivo.');
    let st; try { st = statSync(caminho); } catch { throw new Error('Não achei o arquivo: ' + caminho); }
    if (!st.isFile()) throw new Error('Pasta não entra no quadro. Solte os arquivos dela.');
    if (/\.html?$/i.test(caminho)) return { tipo: 'pagina', caminho };
    const fd = openSync(caminho, 'r'), cabeca = Buffer.alloc(2048);
    let m; try { m = tipoDaMidia(cabeca.subarray(0, readSync(fd, cabeca, 0, 2048, 0))); } finally { closeSync(fd); }
    if (!m) throw new Error(`"${path.basename(caminho)}" não entra no quadro. Valem imagem, vídeo MP4 ou WebM, som MP3, WAV, OGG ou M4A, e página HTML.`);
    if (st.size > MAX_MIDIA[m.tipo] * MB) throw new Error(`"${path.basename(caminho)}" passa do limite de ${MAX_MIDIA[m.tipo]} MB.`);
    const nome = randomUUID() + '.' + m.ext;
    await copyFile(caminho, path.join(ARQUIVOS, nome)); // sem travar os terminais, que moram neste processo
    this.soltar({ arquivo: nome });
    return { tipo: m.tipo, arquivo: nome };
  }
  achar(id) { const c = this.cartoes.find((x) => x.id === id); if (!c) throw new Error('Esse cartão não existe mais.'); return c; }

  guardarImagem(caminho, base) {
    const origem = path.resolve(base, texto(caminho, 4000));
    let st; try { st = statSync(origem); } catch { throw new Error('Não achei a imagem: ' + origem); }
    if (!st.isFile() || st.size > MAX_IMAGEM) throw new Error('A imagem precisa ser um arquivo de até 25 MB.');
    const fd = openSync(origem, 'r'), cabeca = Buffer.alloc(2048);
    let ext; try { ext = tipoDaImagem(cabeca.subarray(0, readSync(fd, cabeca, 0, 2048, 0))); } finally { closeSync(fd); }
    if (!ext) throw new Error('Isso não é imagem PNG, JPG, GIF, WebP ou SVG: ' + origem);
    const nome = randomUUID() + '.' + ext;
    copyFileSync(origem, path.join(ARQUIVOS, nome));
    return nome;
  }
  guardarBytes(base64) {
    const b = Buffer.from(String(base64), 'base64');
    const ext = b.length <= MAX_IMAGEM && tipoDaImagem(b);
    if (!ext) throw new Error('Isso não é uma imagem que eu saiba mostrar.');
    const nome = randomUUID() + '.' + ext;
    writeFileSync(path.join(ARQUIVOS, nome), b, { mode: 0o600 });
    return nome;
  }

  publicar(p, de) {
    const meu = !de.terminal, tipo = TIPOS.includes(p.tipo) || (meu && MIDIAS.includes(p.tipo)) ? p.tipo : null;
    if (!tipo) throw new Error('Tipo de cartão: ' + TIPOS.join(', ') + '.');
    const c = { tipo, titulo: texto(p.titulo, 120) || 'Sem título', nota: texto(p.nota, 2000) };
    const guardado = meu && /^[0-9a-f-]{36}\.\w+$/.test(p.arquivo ?? '') && existsSync(path.join(ARQUIVOS, p.arquivo)) ? p.arquivo : null;
    if (MIDIAS.includes(tipo) && !guardado) throw new Error('Não achei esse arquivo.');
    if (guardado && [...MIDIAS, 'imagem'].includes(tipo)) c.arquivo = guardado;
    else if (tipo === 'imagem') c.arquivo = p.bytes ? this.guardarBytes(p.bytes) : this.guardarImagem(p.caminho, de.cwd);
    if (tipo === 'comparacao') { c.arquivo = p.bytes ? this.guardarBytes(p.bytes) : this.guardarImagem(p.caminho, de.cwd); c.arquivo2 = p.bytes2 ? this.guardarBytes(p.bytes2) : this.guardarImagem(p.caminho_depois, de.cwd); }
    if (tipo === 'pagina') {
      if (p.endereco) {
        let u; try { u = new URL(p.endereco); } catch { throw new Error('Endereço inválido.'); }
        if (u.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(u.hostname)) throw new Error('Prévia viva só de servidor local (http://localhost). Para site de fora, use tipo link.');
        c.endereco = u.href;
      } else {
        let real; try { real = realpathSync(path.resolve(de.cwd, texto(p.caminho, 4000))); } catch { throw new Error('Não achei a página: ' + p.caminho); }
        if (!/\.html?$/i.test(real)) throw new Error('A página precisa ser um arquivo .html.');
        c.pagina = real;
      }
    }
    if (tipo === 'link') { if (!/^https?:\/\/\S+$/i.test(p.endereco || '')) throw new Error('O link precisa começar com http:// ou https://.'); c.endereco = texto(p.endereco, 2000); }
    if (tipo === 'paleta') {
      c.cores = (Array.isArray(p.cores) ? p.cores : []).filter((x) => /^#[0-9a-f]{6}$/i.test(x)).slice(0, 24);
      if (!c.cores.length) throw new Error('A paleta precisa de cores no formato #rrggbb.');
    }
    if (tipo === 'texto') { c.texto = texto(p.texto, 8000); if (!c.texto) throw new Error('O cartão de texto está vazio.'); }

    const velho = p.substitui && this.cartoes.find((x) => x.id === p.substitui && x.terminal === de.terminal);
    if (velho) {
      // Versão nova no mesmo lugar: a resposta de antes vale para a de antes e fica no histórico.
      this.soltar({ arquivo: velho.arquivo, arquivo2: velho.arquivo2 });
      const respostas = velho.respostas;
      for (const k of ['arquivo', 'arquivo2', 'pagina', 'endereco', 'cores', 'texto', 'arquivado']) delete velho[k]; // a versão nova tira do arquivo: é para ser vista
      Object.assign(velho, c, { respostas, veredito: null, versao: velho.versao + 1, criado: Date.now() });
      this.salvar(); this.aoMudar(velho);
      return velho;
    }
    const n = (v, padrao, min) => (meu && Number.isFinite(v) ? Math.round(Math.max(min, Math.min(1600, v))) : padrao), w = n(p.w, TAMANHO[tipo][0], 200), h = n(p.h, TAMANHO[tipo][1], 110);
    // `centro`: onde o dono colou ou soltou. `x` e `y`: ao lado do arquivo de antes, quando soltou vários.
    const ponto = (o) => meu && Number.isFinite(o?.x) && Number.isFinite(o?.y), perto = ponto(p.centro) ? { x: p.centro.x - w / 2, y: p.centro.y - h / 2 } : ponto(p) ? p : null;
    const lugar = perto ? { x: Math.round(perto.x), y: Math.round(perto.y), z: this.topo() } : vaoLivre(this.cartoes, w, h);
    const novo = { id: randomUUID().slice(0, 8), ...c, ...de, cwd: undefined, versao: 1, veredito: null, respostas: [], criado: Date.now(), w, h, ...lugar };
    this.cartoes.push(novo); this.salvar(); this.aoMudar(novo);
    return novo;
  }
  /** Nota do dono. `preso`: balão de um cartão, que anda com ele. Só ele cria: nenhuma ferramenta de agente chega aqui. */
  anotar({ texto: t = '', x, y, preso = null, cor: k = null }, projeto) {
    const dono = preso ? this.achar(preso) : null, [w, h] = TAMANHO.nota; t = String(t ?? '').slice(0, MAX_NOTA);
    const lugar = Number.isFinite(x) && Number.isFinite(y) ? { x: Math.round(x), y: Math.round(y) } : dono ? this.aoLado(dono, w, h) : vaoLivre(this.cartoes, w, h);
    const c = { id: randomUUID().slice(0, 8), tipo: 'nota', titulo: tituloDaNota(t, dono), nota: '', texto: t, cor: cor(k), preso: dono?.id ?? null, terminal: null, conversa: null, projeto: dono?.projeto ?? projeto ?? null,
      versao: 1, veredito: null, respostas: [], criado: Date.now(), w, h, ...lugar, z: this.topo() };
    this.cartoes.push(c); this.salvar(); this.aoMudar(c);
    return c;
  }
  topo() { return Math.max(0, ...this.cartoes.map((o) => o.z || 0)) + 1; }
  /** À direita do cartão, descendo até achar vão. */
  aoLado(d, w, h) {
    const x = d.x + d.w + FOLGA, bate = (y) => this.cartoes.some((c) => !c.pilha && !c.arquivado && x < c.x + c.w && x + w > c.x && y < c.y + c.h + 8 && y + h + 8 > c.y);
    let y = d.y; while (bate(y)) y += 20;
    return { x, y };
  }
  editar(id, { texto: t, cor: k }) {
    const c = this.achar(id);
    if (c.tipo !== 'nota') throw new Error('Só as suas notas podem ser editadas.');
    if (t !== undefined) { c.texto = String(t).slice(0, MAX_NOTA); c.titulo = tituloDaNota(c.texto, c.preso); }
    if (k !== undefined) c.cor = cor(k);
    this.salvar(); this.aoMudar(c);
  }
  /** O balão vira nota solta, no mesmo lugar. */
  soltarBalao(id) {
    const c = this.achar(id); if (!c.preso) return;
    c.preso = null; c.titulo = tituloDaNota(c.texto ?? '', null); this.salvar(); this.aoMudar(c);
  }
  /** A ligação mora no cartão de onde sai: entra na cópia diária e some com ele. `rotulo` null desliga. */
  ligar(de, para, rotulo = '') {
    const c = this.achar(de); this.achar(para);
    if (de === para) throw new Error('Ligue a outro bloco.');
    const fora = (c.liga ?? []).filter((l) => l.para !== para);
    c.liga = rotulo === null ? fora : [...fora, { para, rotulo: texto(rotulo, 60) }];
    this.salvar(); this.aoMudar(c);
  }
  /** O bloco e tudo o que está ligado a ele, na ordem das setas; sem seta que decida, de cima para baixo. */
  plano(id) {
    const vizinhos = (c) => [...(c.tipo === 'pilha' ? this.naPilha(c.id).map((m) => m.id) : []), ...(c.liga ?? []).map((l) => l.para), ...this.cartoes.filter((o) => o.liga?.some((l) => l.para === c.id)).map((o) => o.id)];
    const dentro = new Set([id]); for (const n of dentro) for (const v of vizinhos(this.achar(n))) if (!this.achar(v).arquivado) dentro.add(v);
    const falta = this.cartoes.filter((c) => dentro.has(c.id) && c.tipo !== 'pilha').sort((a, b) => a.y - b.y || a.x - b.x), ordem = [];
    while (falta.length) {
      const i = falta.findIndex((c) => !falta.some((o) => o !== c && o.liga?.some((l) => l.para === c.id)));
      ordem.push(...falta.splice(Math.max(0, i), 1)); // em círculo ninguém vem antes: começa pelo de cima
    }
    const n = (x) => ordem.findIndex((c) => c.id === x) + 1;
    const corpo = (c) => {
      const d = c.preso && this.cartoes.find((x) => x.id === c.preso);
      return (d ? `(sobre o cartão "${d.titulo}", ${d.id}) ` : '') + (c.tipo === 'nota' ? c.texto.trim() || '(vazia)' : this.descrever(c).replace('[Quadro da FAY] Olhe o cartão', 'Cartão'));
    };
    if (ordem.length === 1) return this.caber('[Quadro da FAY] ' + (ordem[0].tipo === 'nota' ? 'Nota minha: ' : '') + corpo(ordem[0]));
    const setas = ordem.flatMap((c) => (c.liga ?? []).filter((l) => n(l.para)).map((l) => `${n(c.id)} leva a ${n(l.para)}${l.rotulo ? ` (${l.rotulo})` : ''}`));
    return this.caber(`[Quadro da FAY] Meu plano, em ${ordem.length} blocos:\n\n${ordem.map((c, i) => `${i + 1}. ${corpo(c)}`).join('\n\n')}${setas.length ? `\n\nLigações: ${setas.join('; ')}.` : ''}`);
  }
  // O recado corta calado aos 20 mil: melhor dizer.
  caber(s) { if (s.length > MAX_PLANO) throw new Error('O plano ficou comprido demais para mandar de uma vez. Mande em partes.'); return s; }
  mover(id, p) {
    const c = this.achar(id), x0 = c.x, y0 = c.y;
    for (const k of ['x', 'y']) if (Number.isFinite(p[k])) c[k] = Math.round(p[k]);
    if (Number.isFinite(p.w)) c.w = Math.max(200, Math.min(1600, Math.round(p.w)));
    if (Number.isFinite(p.h)) c.h = Math.max(110, Math.min(1600, Math.round(p.h)));
    c.z = this.topo(); // o mexido por último fica por cima
    const juntos = c.x !== x0 || c.y !== y0 ? this.presosA(id) : [];
    for (const b of juntos) { b.x += c.x - x0; b.y += c.y - y0; b.z = this.topo(); }
    this.salvar(); for (const m of [c, ...juntos]) this.aoMudar(m);
  }
  /** Anda com o grupo e com os balões de cada um, uma vez só cada, e mantém quem estava por cima de quem. */
  moverVarios(ids, dx, dy) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) throw new Error('Movimento inválido.');
    const todos = new Set(ids.flatMap((id) => [this.achar(id), ...this.presosA(id)]));
    for (const c of [...todos].sort((a, b) => (a.z || 0) - (b.z || 0))) { c.x = Math.round(c.x + dx); c.y = Math.round(c.y + dy); c.z = this.topo(); }
    this.salvar(); for (const c of todos) this.aoMudar(c);
  }
  /** Os espalhados chegam perto; balão vai com o cartão dele, e quem não foi pedido não sai do lugar. */
  aproximar(ids, modo) {
    const l = [...new Set(ids.flatMap((id) => [this.achar(id), ...this.presosA(id)]))].filter((c) => !c.pilha && !c.arquivado);
    if (l.length < 2) throw new Error('Para aproximar, precisa de pelo menos dois cartões.');
    const lugares = aproximar(l, modo, this.cartoes.filter((c) => !c.pilha && !c.arquivado && !l.includes(c))), foram = l.filter((c) => { const p = lugares.get(c.id); return p && (p.x !== c.x || p.y !== c.y); });
    for (const c of foram) Object.assign(c, lugares.get(c.id));
    if (foram.length) this.salvar(); for (const c of foram) this.aoMudar(c);
    return foram;
  }
  /** A versão que está no Covil, ou null. Não é gesto do quadro: o Ctrl+Z daqui não desfaz o que já foi para lá. */
  noCovil(id, versao) {
    const c = this.cartoes.find((x) => x.id === id);
    // Já fora do quadro: a marca sai do que o Desfazer guarda, senão ele voltaria dizendo que ainda está lá.
    if (!versao) for (const p of [...this.feitos, ...this.desfeitos]) { const par = p.m.get(id); if (par) p.m.set(id, par.map((s) => { if (!s) return s; const v = JSON.parse(s); delete v.covil; return JSON.stringify(v); })); }
    if (!c) return;
    if (versao) c.covil = versao; else delete c.covil; this.salvar(); this.aoMudar(c);
  }
  /** A foto da página, feita pela janela: só serve para virar capa. */
  capaDe(base64) {
    const b = Buffer.from(typeof base64 === 'string' ? base64 : '', 'base64');
    if (tipoDaImagem(b) !== 'png' || b.length > MAX_IMAGEM) throw new Error('Não consegui fotografar a página para a capa. Tente de novo.');
    return [{ bytes: b, tipo: 'image/png' }];
  }
  /** Os arquivos que o cartão mostra, na ordem: a imagem, ou o antes e o depois. */
  imagensDo(c) {
    return [c.arquivo, c.arquivo2].filter(Boolean).map((a) => {
      let b; try { b = readFileSync(path.join(ARQUIVOS, path.basename(a))); } catch { throw new Error('A imagem deste cartão não está neste computador.'); }
      const ext = tipoDaImagem(b); if (!ext || ext === 'svg') throw new Error('O Covil não aceita SVG. Mostre no quadro uma captura dele e compartilhe a captura.');
      return { bytes: b, tipo: 'image/' + (ext === 'jpg' ? 'jpeg' : ext) };
    });
  }
  // ---------- vários num cartão só (dono, 25/12/2026) ----------
  /** Os de dentro seguem sendo cartões, com resposta, versão e terminal: só levam `pilha`, e o quadro não os desenha. */
  naPilha(id) { return this.cartoes.filter((c) => c.pilha === id); }
  comOsDeDentro(ids) { return [...new Set(ids.flatMap((id) => [this.achar(id), ...this.naPilha(id)]))]; }
  /** Nasce no lugar de `em`. Balão vai com o cartão dele; pilha escolhida junto se desfaz nesta: não há pilha dentro de pilha. */
  colapsar(ids, em = ids[0]) {
    const { x, y } = this.achar(em);
    const soltos = ids.flatMap((id) => (this.achar(id).tipo === 'pilha' ? this.expandir(id) : [this.achar(id)]));
    const l = [...new Set(soltos.flatMap((c) => [c, ...this.presosA(c.id)]))].filter((c) => !c.pilha);
    if (l.length < 2) throw new Error('Escolha pelo menos dois cartões.');
    const mesmo = l.every((c) => c.projeto?.pasta === l[0].projeto?.pasta), [w, h] = TAMANHO.pilha;
    // `base`: onde ela nasceu. A diferença até onde ela estiver é o quanto os de dentro andam ao sair.
    const p = { id: randomUUID().slice(0, 8), tipo: 'pilha', titulo: 'Cartões colapsados', nota: '', terminal: null, conversa: null, projeto: mesmo ? l[0].projeto ?? null : null, versao: 1, veredito: null, respostas: [], criado: Date.now(), x, y, w, h, z: this.topo(), base: { x, y } };
    for (const c of l) c.pilha = p.id;
    this.cartoes.push(p); this.salvar(); for (const c of [p, ...l]) this.aoMudar(c);
    return p;
  }
  /** Cada um volta ao arranjo que tinha, no lugar onde a pilha está agora. */
  expandir(id) {
    const p = this.achar(id), l = this.naPilha(id).sort((a, b) => (a.z || 0) - (b.z || 0)); if (p.tipo !== 'pilha') throw new Error('Este cartão não tem outros dentro.');
    for (const c of l) { c.x += p.x - p.base.x; c.y += p.y - p.base.y; c.z = this.topo(); delete c.pilha; }
    this.tirar(id); for (const c of l) this.aoMudar(c);
    return l;
  }
  // ---------- arquivar (dono, 27/12/2026: "arquiva eles, sem deletar") ----------
  /** Sai da tela e fica guardado, com arquivo, resposta e ligações. Balão vai com o cartão dele; colapsado se abre antes, e cada um é arquivado sozinho. */
  arquivar(ids) {
    const l = [...new Set(ids.flatMap((id) => (this.achar(id).tipo === 'pilha' ? this.expandir(id) : [this.achar(id)])).flatMap((c) => [c, ...this.presosA(c.id)]))].filter((c) => !c.arquivado);
    const pilhas = new Set(l.map((c) => c.pilha).filter(Boolean)), agora = Date.now();
    for (const c of l) { c.arquivado = agora; delete c.pilha; }
    this.cartoes = this.cartoes.filter((c) => !pilhas.has(c.id) || this.naPilha(c.id).length);
    this.salvar(); for (const c of l) this.aoMudar(c);
    return l;
  }
  /** Volta para onde estava; se alguém ocupou o lugar, para um vão. O balão anda com o cartão. */
  desarquivar(ids) {
    const l = [...new Set(ids.flatMap((id) => [this.achar(id), ...this.presosA(id)]))].filter((c) => c.arquivado), vem = new Set(l.map((c) => c.id));
    for (const c of l) {
      if (vem.has(c.preso)) continue;
      const juntos = this.presosA(c.id).filter((b) => vem.has(b.id));
      if (this.cartoes.some((o) => !o.pilha && !o.arquivado && c.x < o.x + o.w && c.x + c.w > o.x && c.y < o.y + o.h && c.y + c.h > o.y)) { const v = vaoLivre(this.cartoes, c.w, c.h); for (const b of juntos) { b.x += v.x - c.x; b.y += v.y - c.y; } Object.assign(c, v); }
      for (const m of [c, ...juntos]) { delete m.arquivado; m.z = this.topo(); }
    }
    this.salvar(); for (const c of l) this.aoMudar(c);
    return l;
  }
  /** Quanto cada cartão ocupa no disco, em bytes. Arquivo de duas cópias conta em cada uma e uma vez só no total. `outros`: o que o Desfazer ainda guarda. */
  async pesos(paginas = new Map()) {
    const tam = new Map(await Promise.all((await readdir(ARQUIVOS)).map(async (n) => [n, await stat(path.join(ARQUIVOS, n)).then((s) => s.size, () => 0)])));
    const cartoes = {}, citados = new Set();
    for (const c of this.cartoes) { const l = new Set([c.arquivo, c.arquivo2, ...(c.respostas ?? []).map((r) => r.risco)].filter(Boolean).map((a) => path.basename(a))); let n = 0; for (const a of l) { n += tam.get(a) ?? 0; citados.add(a); } n += paginas.get(c.id) ?? 0; if (n) cartoes[c.id] = n; }
    let total = 0, outros = 0; for (const [n, b] of tam) { total += b; if (!citados.has(n)) outros += b; }
    for (const [id, b] of paginas) { total += b; if (!cartoes[id]) outros += b; }
    return { cartoes, total, outros };
  }
  copiar(ids) { this.copiados = this.comOsDeDentro(ids).map((c) => JSON.stringify(c)); this.limpar(); }
  /** Cópia é referência do dono: solta, sem terminal nem resposta (dono, 22/12/2026). As ligações e balões de dentro vêm junto. */
  colar({ ids = null, centro = null, dx = 24, dy = 24 } = {}) {
    const l = (ids ? this.comOsDeDentro(ids).map((c) => JSON.stringify(c)) : this.copiados).map((s) => JSON.parse(s)).sort((a, b) => (a.z || 0) - (b.z || 0));
    if (!l.length) throw new Error('Nada copiado do quadro.');
    if (Number.isFinite(centro?.x) && Number.isFinite(centro?.y)) {
      const v = l.filter((c) => !c.pilha), x0 = Math.min(...v.map((c) => c.x)), x1 = Math.max(...v.map((c) => c.x + c.w)), y0 = Math.min(...v.map((c) => c.y)), y1 = Math.max(...v.map((c) => c.y + c.h));
      dx = centro.x - (x0 + x1) / 2; dy = centro.y - (y0 + y1) / 2;
    }
    const novo = new Map(l.map((c) => [c.id, randomUUID().slice(0, 8)])), saem = [];
    for (const c of l) {
      const preso = novo.get(c.preso) ?? null;
      const n = { ...c, covil: undefined, id: novo.get(c.id), terminal: null, conversa: null, versao: 1, veredito: null, respostas: [], criado: Date.now(), x: Math.round(c.x + dx), y: Math.round(c.y + dy), z: this.topo() };
      if (c.pilha) n.pilha = novo.get(c.pilha);
      if (c.base) n.base = { x: Math.round(c.base.x + dx), y: Math.round(c.base.y + dy) };
      if (c.tipo === 'nota') Object.assign(n, { preso, titulo: tituloDaNota(c.texto ?? '', preso) });
      n.liga = (c.liga ?? []).flatMap((x) => (novo.has(x.para) ? [{ ...x, para: novo.get(x.para) }] : []));
      this.cartoes.push(n); saem.push(n);
    }
    this.salvar(); for (const n of saem) this.aoMudar(n);
    return saem;
  }
  /** Os balões deste cartão, e os balões deles. */
  presosA(id) { return this.cartoes.filter((b) => b.preso === id).flatMap((b) => [b, ...this.presosA(b.id)]); }
  /** Guarda a resposta no cartão e no registro de gosto; devolve o recado para o terminal. */
  responder(id, { veredito = null, comentario = '', risco = null }) {
    const c = this.achar(id);
    if (![null, 'aprovado', 'rejeitado'].includes(veredito)) throw new Error('Resposta desconhecida.');
    comentario = texto(comentario, 4000);
    if (!veredito && !comentario && !risco) throw new Error('Escreva um comentário, ou aprove ou rejeite.');
    const r = { quando: Date.now(), veredito, comentario, versao: c.versao };
    if (risco) r.risco = this.guardarBytes(risco);
    c.respostas.push(r);
    if (veredito) c.veredito = veredito;
    this.salvar(); this.aoMudar(c);
    // O título e a nota são texto dele: iriam ao repositório do dono, e às sessões que leem o gosto (vistoria de 25/12/2026).
    if (!c.convidado) appendFileSync(GOSTO, JSON.stringify({ quando: r.quando, projeto: c.projeto?.nome ?? null, tipo: c.tipo, titulo: c.titulo, nota: c.nota, veredito, comentario }) + '\n', { mode: 0o600 });
    return `[Quadro da FAY] "${c.titulo}" (cartão ${c.id}): ${veredito ? veredito.toUpperCase() : 'comentário'}.` + (comentario ? ` ${comentario}` : '') + (risco ? ` Risquei por cima: veja ${path.join(ARQUIVOS, r.risco)}` : '');
  }
  /** O que já se resolveu fora do quadro sai da espera (dono, 27/12/2026: 95 cartões sem resposta, muitos já no ar). Quem marca é um agente: fica escrito,
   *  não entra no gosto, que é só a palavra do dono, e nunca passa por cima da resposta dele. */
  encerrar(id, { situacao, motivo, versao = null }) {
    const c = this.achar(id), veredito = { implementado: 'aprovado', descartado: 'rejeitado' }[situacao];
    if (!veredito) throw new Error('A situação é "implementado" ou "descartado".');
    if (c.convidado || !c.terminal || c.tipo === 'pilha') throw new Error('Este cartão não espera resposta do dono.');
    if (c.veredito) throw new Error(`Este cartão já está ${c.veredito}.`);
    if (versao !== null && versao !== c.versao) throw new Error('O cartão ganhou versão nova: confira de novo.');
    motivo = texto(motivo, 200); if (!motivo) throw new Error('Diga em uma frase o que foi feito, ou por que não entrou.');
    c.respostas.push({ quando: Date.now(), veredito, comentario: motivo, versao: c.versao, por: 'fay' }); c.veredito = veredito;
    this.salvar(); this.aoMudar(c);
    return c;
  }
  descrever(c) {
    const onde = c.arquivo ? path.join(ARQUIVOS, c.arquivo) : c.pagina || c.endereco || c.cores?.join(' ') || c.texto;
    return `[Quadro da FAY] Olhe o cartão "${c.titulo}" (${c.tipo}): ${onde}${c.nota ? '. ' + c.nota : ''}`;
  }
  /** A pilha leva os de dentro; e some quando sai o último deles. */
  tirar(id) {
    const c = this.achar(id);
    this.cartoes = this.cartoes.filter((x) => x !== c);
    for (const m of this.naPilha(id)) this.tirar(m.id);
    if (c.pilha && !this.naPilha(c.pilha).length) this.cartoes = this.cartoes.filter((x) => x.id !== c.pilha);
    // O balão é texto do dono: o cartão sai e ele fica, solto. As setas que chegavam aqui saem.
    for (const o of this.cartoes) {
      const chegava = o.liga?.some((l) => l.para === id); if (o.preso !== id && !chegava) continue;
      if (o.preso === id) o.preso = null; if (chegava) o.liga = o.liga.filter((l) => l.para !== id);
      this.aoMudar(o);
    }
    this.salvar();
  }
  /** Traz de volta um cartão tirado, mesmo que outros passos tenham vindo depois. */
  devolver(id) {
    const p = this.feitos.findLast((x) => x.m.get(id)?.[1] === null); if (!p) throw new Error('Essa nota não dá mais para trazer de volta.');
    this.desfazer(p.id);
  }
}
export function lerGosto({ projeto = null, limite = 40 } = {}) {
  let linhas = []; try { linhas = readFileSync(GOSTO, 'utf8').trim().split('\n'); } catch { return []; }
  return linhas.flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }).filter((g) => !projeto || g.projeto === projeto).slice(-limite).reverse();
}
