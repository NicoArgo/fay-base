// Os três passos de uma fala, medidos quando acontecem: ouvir, pensar e falar. É o que a janela "Por dentro" acende e cronometra.
// Só tempo e modelo usado; nada do que foi dito passa por aqui.
export class Passos {
  #agora; #aoMudar;
  #p = Object.fromEntries(['ouvir', 'pensar', 'falar'].map((n) => [n, { agora: 0, ms: null, quando: null, como: null }]));
  constructor(aoMudar = () => {}, agora = Date.now) { this.#aoMudar = aoMudar; this.#agora = agora; }
  get dados() { return structuredClone(this.#p); }
  /** Roda `f` e devolve o que ela devolver. `como(r)` diz com que modelo saiu; o que falhou apaga a luz e não vira medida. */
  async medir(nome, f, como = () => null) {
    const p = this.#p[nome], t0 = this.#agora();
    p.agora++; this.#aoMudar(this.dados);
    try { const r = await f(); Object.assign(p, { ms: this.#agora() - t0, quando: this.#agora(), como: como(r) }); return r; }
    finally { p.agora--; this.#aoMudar(this.dados); }
  }
}
/** Quantos trechos de cada tipo ela consegue buscar. */
export const trechosPorTipo = (db) => Object.fromEntries(db.prepare('SELECT tipo, count(*) n FROM passado GROUP BY tipo').all().map((x) => [x.tipo, x.n]));
