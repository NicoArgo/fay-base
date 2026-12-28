// O quadro igual nos dois computadores (dono, 22/12/2026): cartões, notas, ligações, respostas e imagens. Vídeo e som não vão:
// o GitHub recusa arquivo acima de 100 MB e guarda para sempre o que recebe.
// Cada computador só escreve os arquivos dele (<cartão>--<computador>.json), e por isso o Git nunca acha conflito. Do mesmo
// cartão vale a mudança mais nova. O que já foi visto fica em .git/, que não viaja: é assim que se sabe quem mudou o quê.
import { COPYFILE_FICLONE } from 'node:constants';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gravarJson, lerJson } from './caminhos.mjs';
import { VOLTOU } from './copia.mjs';
import { PASTA_QUADRO, vaoLivre } from './quadro.mjs';
import { temSegredo } from './segredos.mjs';
import { COMPUTADOR, simples } from './sincronia.mjs';

const LISTA = path.join(PASTA_QUADRO, 'cartoes.json'), ARQUIVOS = path.join(PASTA_QUADRO, 'arquivos'), IMAGEM = /^[0-9a-f-]{36}\.(png|jpg|gif|webp|svg)$/;
const EU = simples(COMPUTADOR + '-' + os.hostname());
const listar = (p) => { try { return readdirSync(p); } catch { return []; } };
const emOrdem = (v) => (Array.isArray(v) ? v.map(emOrdem) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, emOrdem(v[k])])) : v);
const textos = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(textos) : []);
const imagensDe = (c) => [c.arquivo, c.arquivo2, ...(c.respostas ?? []).map((r) => r.risco)].filter((a) => IMAGEM.test(a ?? ''));
/** O cartão sem o que só vale neste computador: a pasta do projeto é outra lá, e a página mora dentro dela. */
export function paraViagem(c) {
  const p = c.projeto?.pasta;
  return emOrdem(JSON.parse(JSON.stringify({ ...c, projeto: c.projeto && { nome: c.projeto.nome, cor: c.projeto.cor }, ...(c.pagina && p && c.pagina.startsWith(p + path.sep) && { pagina: '~projeto/' + c.pagina.slice(p.length + 1) }) })));
}
/** De volta: o projeto daqui com o mesmo nome. Sem ele, a pasta fica marcada como de fora, e a página avisa na tela. */
export function paraCa(c, projetos) {
  if (!c.projeto) return c;
  const aqui = projetos.find((p) => p.nome.toLowerCase() === c.projeto.nome?.toLowerCase()), n = { ...c, projeto: { pasta: aqui?.pasta ?? 'fora:' + c.projeto.nome, ...c.projeto } };
  if (aqui && c.pagina?.startsWith('~projeto/')) { const f = path.resolve(aqui.pasta, c.pagina.slice(9)); if (f.startsWith(aqui.pasta + path.sep)) n.pagina = f; }
  return n;
}

export class ParDoQuadro {
  #tocados = new Map(); #novos = new Set();
  /** `quadro`: o vivo, do núcleo. Sem ele (no instalador) só leva o que está no disco: escrever ali seria por baixo do núcleo. */
  constructor(memorias, quadro = null, projetos = () => []) {
    this.pasta = path.join(memorias, 'comum-fay/quadro'); this.imagens = path.join(this.pasta, 'arquivos'); this.visto = path.join(memorias, '.git/fay-quadro.json');
    this.quadro = quadro; this.projetos = projetos;
  }
  /** Quando o cartão mudou de fato: a sincronia pode vir minutos depois. */
  tocou(id) { this.#tocados.set(id, Date.now()); }
  /** De cada cartão, a versão mais nova entre os computadores. */
  #valem() {
    const m = new Map();
    for (const f of listar(this.pasta)) {
      const id = f.match(/^([\w-]+?)--[a-z0-9-]+\.json$/)?.[1], d = id && lerJson(path.join(this.pasta, f), null);
      if (Number.isFinite(d?.mudado) && (d.tirado || d.c?.id === id) && d.mudado > (m.get(id)?.mudado ?? -1)) m.set(id, d);
    }
    return m;
  }
  levar() {
    mkdirSync(this.imagens, { recursive: true, mode: 0o700 }); this.#novos.clear();
    const lista = lerJson(LISTA, null), cartoes = this.quadro?.cartoes ?? lista ?? [];
    // Lista perdida ou ilegível não é "o dono tirou tudo": esquece o que viu, e o que está no outro volta.
    let visto = lerJson(this.visto, {}); if (!Array.isArray(lista) && !cartoes.length) visto = {};
    // Voltou a uma cópia (copia.mjs): o que ela não tem não foi tirado. Do cartão que mudou depois dela fica o mais novo, e o que se tirou depois volta.
    const voltou = lerJson(VOLTOU, null); if (voltou) visto = {};
    const salvo = lista ? statSync(LISTA).mtimeMs : Date.now(), valem = this.#valem(); let presos = 0;
    const por = (id, d, h) => { const mudado = Math.max(Math.round(this.#tocados.get(id) ?? salvo), (visto[id]?.m ?? 0) + 1); gravarJson(path.join(this.pasta, `${id}--${EU}.json`), { mudado, ...d }); visto[id] = { m: mudado, h }; };
    // O que o convidado publica é dele: fica neste computador, fora do repositório do dono.
    // Pilha só com cartões dele também: chegava vazia ao outro computador (vistoria de 26/12/2026, B4).
    const vao = cartoes.filter((c) => !c.convidado && (c.tipo !== 'pilha' || cartoes.some((x) => x.pilha === c.id && !x.convidado)));
    for (const c of vao) {
      const v = paraViagem(c), h = JSON.stringify(v), la = valem.get(c.id);
      if (visto[c.id]?.h !== h) {
        if (temSegredo(textos(v).join('\n'))) { presos++; continue; }
        if (!visto[c.id] && la?.c && JSON.stringify(emOrdem(la.c)) === h) visto[c.id] = { m: la.mudado, h }; // já estava lá, igual
        else if (voltou && la?.c && la.mudado > voltou.feita) visto[c.id] = { m: 0, h }; // o `trazer` põe o de lá
        else { if (!visto[c.id]) this.#novos.add(c.id); por(c.id, { c: v }, h); }
      }
      for (const a of imagensDe(c)) if (!existsSync(path.join(this.imagens, a)) && existsSync(path.join(ARQUIVOS, a))) copyFileSync(path.join(ARQUIVOS, a), path.join(this.imagens, a), COPYFILE_FICLONE);
    }
    const ha = new Set(vao.map((c) => c.id));
    for (const [id, x] of Object.entries(visto)) if (x.h && !ha.has(id)) por(id, { tirado: true }, null);
    gravarJson(this.visto, visto); if (voltou) rmSync(VOLTOU, { force: true });
    return presos;
  }
  trazer() {
    if (!this.quadro) return;
    const visto = lerJson(this.visto, {}), valem = this.#valem(), projetos = this.projetos(), mudam = [];
    for (const [id, d] of valem) {
      const c = this.quadro.cartoes.find((x) => x.id === id), h = c ? JSON.stringify(paraViagem(c)) : null, v = visto[id];
      if (h !== (v?.h ?? null)) continue; // o dono mexeu enquanto o Git trabalhava: fica para a próxima
      const deFora = c?.projeto?.pasta.startsWith('fora:');
      if (v?.m === d.mudado && !deFora) continue;
      const novo = d.tirado ? null : paraCa(d.c, projetos);
      if (v?.m === d.mudado && novo?.projeto.pasta === c.projeto.pasta) continue;
      if (novo) for (const a of imagensDe(novo)) { const de = path.join(this.imagens, a), para = path.join(ARQUIVOS, a); if (existsSync(de) && !existsSync(para)) copyFileSync(de, para, COPYFILE_FICLONE); }
      mudam.push([id, novo]); visto[id] = { m: d.mudado, h: novo && JSON.stringify(paraViagem(novo)) };
    }
    const chegaram = mudam.filter(([id, c]) => c && !this.quadro.cartoes.some((x) => x.id === id)).map(([id]) => id);
    if (mudam.length) this.quadro.receber(mudam);
    gravarJson(this.visto, visto);
    // Os dois publicaram sem se ver, no mesmo primeiro vão livre: o que chega vai para outro.
    for (const id of chegaram) {
      const c = this.quadro.cartoes.find((x) => x.id === id), bate = (o) => !o.pilha && !o.arquivado && this.#novos.has(o.id) && c.x < o.x + o.w && c.x + c.w > o.x && c.y < o.y + o.h && c.y + c.h > o.y;
      if (!c || c.preso || c.pilha || c.arquivado || !this.quadro.cartoes.some(bate)) continue;
      const l = vaoLivre(this.quadro.cartoes, c.w, c.h); this.quadro.moverVarios([id], l.x - c.x, l.y - c.y);
    }
    // Imagem que nenhum cartão cita sai da pasta; no histórico do Git ela fica.
    const citadas = new Set([...valem.values()].flatMap((d) => (d.c ? imagensDe(d.c) : [])).concat(this.quadro.cartoes.filter((c) => !c.convidado).flatMap(imagensDe)));
    for (const a of listar(this.imagens)) if (IMAGEM.test(a) && !citadas.has(a)) rmSync(path.join(this.imagens, a), { force: true });
  }
}
