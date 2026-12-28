// O juízo do dono sobre as frases de onde a voz leve aprende: boa ou ruim, e o que tem de errado.
// A base nunca tinha passado pelo ouvido dele: só o reconhecedor conferia as palavras (23/12/2026). O que ele marca como ruim fica em
// juizo.json, ao lado da base, e tools/treinar-voz.py deixa essas de fora ao fechar a lista do treino.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { CASA, gravarJson, lerJson } from './caminhos.mjs';

const DADOS = process.env.FAY_DIR || path.join(process.env.XDG_DATA_HOME || path.join(CASA, '.local', 'share'), 'fay');
// Os motivos ficaram finos (dono, 23/12/2026): em 81 frases julgadas, "tom sem vida" pegou 16 e a medida de tom não separou nenhuma das boas
// (13,1 contra 12,9 semitons). Só o ouvido dele sabe o que é, então a marca tem de dizer. Uma lista só, daqui para a janela e para o celular.
export const MOTIVOS = [['monotona', 'Monótona'], ['robotica', 'Robótica'], ['exagerada', 'Exagerada'], ['enfase', 'Ênfase na palavra errada'], ['pergunta', 'Não soa pergunta'],
  ['rapida', 'Rápida demais'], ['arrastada', 'Arrastada'], ['comeco', 'Comeu o começo'], ['fim', 'Comeu o fim'], ['palavra', 'Palavra errada'], ['corte', 'Ruído ou corte']];
/** O que já foi marcado antes da lista fina continua valendo e aparecendo, mas não se oferece mais. */
export const ANTIGOS = [['tom', 'Tom sem vida']];
/** Por que ficou boa: não muda o treino, que só tira a ruim; diz o que repetir na rodada seguinte. */
export const GOSTOS = [['natural', 'Soa natural'], ['pergunta', 'Pergunta soa pergunta'], ['ironia', 'A ironia saiu certa'], ['ritmo', 'Ritmo bom'], ['inteira', 'Começo e fim inteiros']];
const ABRE = /^(oxe|vixe|eita|ué|opa|ah|ei|nossa|poxa|puxa|finalmente|sério|credo|ufa|aff|olha só|nem vem|que isso)\b/i;
/** De que tipo é a frase, para ele julgar um tipo por vez. Performática: a que pede atuação, pela pontuação ou pela palavra que abre. */
export const tiposDe = (t) => [/\?\s*$/.test(t) && 'pergunta', (/(!|\.\.\.)\s*$/.test(t) || ABRE.test(t.trim())) && 'performatica', t.trim().split(/\s+/).length <= 3 && 'curta', /\b(Fay|Covil)\b/.test(t) && 'nome'].filter(Boolean);
const so = (lista, validos) => validos.map(([id]) => id).filter((id) => Array.isArray(lista) && lista.includes(id));

export class Juizo {
  #dados;
  constructor({ dados = DADOS } = {}) { this.#dados = dados; }
  /** A rodada em curso grava em pasta própria (rodada.json, em tools/treinar-voz.py). */
  get #rodada() { const r = lerJson(path.join(this.#dados, 'voz-piper', 'rodada.json'), {}); return r && typeof r === 'object' ? r : {}; }
  get #base() { const b = this.#rodada.base; return path.join(this.#dados, typeof b === 'string' && /^[\w-]+$/.test(b) ? b : 'voz-treino'); }
  #gravadas() {
    let t = ''; try { t = readFileSync(path.join(this.#base, 'metadata.csv'), 'utf8'); } catch { /* ainda não começou a gravar */ }
    return t.split('\n').filter((l) => l.includes('|')).map((l) => { const i = l.indexOf('|'); return { arquivo: l.slice(0, i), texto: l.slice(i + 1) }; });
  }
  #notas() { const n = lerJson(path.join(this.#base, 'juizo.json'), {}); return n && typeof n === 'object' && !Array.isArray(n) ? n : {}; }
  /** `fechada`: o treino já copiou a lista desta rodada, e o que se julgar agora só vale para a seguinte. */
  ler() {
    const r = this.#rodada, notas = this.#notas(), obra = path.join(this.#dados, 'voz-piper', typeof r.obra === 'string' ? r.obra : '');
    return { base: path.basename(this.#base), meta: Number(r.frases) || null, fechada: existsSync(path.join(obra, 'base.csv')),
      opcoes: { motivos: MOTIVOS, antigos: ANTIGOS, gostos: GOSTOS }, frases: this.#gravadas().map((f) => this.#uma(f, notas[f.arquivo])) };
  }
  #uma(f, n) { return { ...f, nota: n?.nota ?? null, motivos: n?.motivos ?? [], gostos: n?.gostos ?? [], palavra: n?.palavra ?? '', comentario: n?.comentario ?? '', tipos: tiposDe(f.texto) }; }
  /** `nota`: 'boa', 'ruim' ou null, que desfaz. Só se julga frase que está na base: o nome do arquivo vem da janela ou do celular. */
  julgar({ arquivo, nota = null, motivos = [], gostos = [], palavra = '', comentario = '' } = {}) {
    const f = this.#gravadas().find((x) => x.arquivo === arquivo);
    if (!f) throw new Error('Essa frase não está na base.');
    if (![null, 'boa', 'ruim'].includes(nota)) throw new Error('Nota desconhecida.');
    const notas = this.#notas(), ruim = nota === 'ruim';
    if (nota === null) delete notas[arquivo];
    else notas[arquivo] = { nota, motivos: ruim ? so(motivos, [...MOTIVOS, ...ANTIGOS]) : [], gostos: ruim ? [] : so(gostos, GOSTOS), palavra: ruim ? String(palavra).trim().slice(0, 60) : '', comentario: String(comentario).trim().slice(0, 200), texto: f.texto, quando: Date.now() };
    gravarJson(path.join(this.#base, 'juizo.json'), notas);
    return this.#uma(f, notas[arquivo]);
  }
  som(arquivo) {
    if (!this.#gravadas().some((x) => x.arquivo === arquivo) || path.basename(arquivo) !== arquivo) throw new Error('Essa frase não está na base.');
    return readFileSync(path.join(this.#base, 'wavs', arquivo));
  }
}
