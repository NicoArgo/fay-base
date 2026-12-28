// A ligação do celular com um computador, pelo ponto de encontro. Sem tela: o teste a usa no Node.
import { DADO, RECUSA, RESPOSTA, chamar, idDe, lerSaudacao } from '../../nucleo/fio.mjs';

/** O computador atendeu e disse não: `recusou`. O resto, inclusive o núcleo fechado, é passageiro, e vale tentar de novo. */
const DE_PASSAGEM = /está fechada neste computador|núcleo (caiu|não subiu)/;

/** 'desligado': o computador tirou este celular. 'longe': o ponto atende e o computador não está lá. */
export class Ligacao {
  estado = 'conectando'; desde = null; nome;
  #o; #ws = null; #canal = null; #aperto = null; #vez = 0; #relogio = null; #pulso = null; #respondeu = 0; #tentativas = 0; #recusas = 0; #n = 0; #pendentes = new Map(); #fila = Promise.resolve();
  /** @param {any} o
   *  `computador`: { publica, codigo, nome, segredo? }. `aoParear(codigo)`: o código definitivo, que troca o do QR. */
  constructor({ endereco, fixa, computador, aparelho = '', aoEvento = () => {}, aoEstado = () => {}, aoParear = () => {}, visivel = () => true }) {
    this.#o = { endereco: endereco.replace(/^http/, 'ws'), http: endereco, fixa, computador, aparelho, aoEvento, aoEstado, aoParear, visivel }; this.nome = computador.nome ?? '';
  }
  #por(e) { if (e === this.estado) return; this.estado = e; if (e !== 'ligado') this.#largarPedidos(); this.#o.aoEstado(e, this); }
  #largarPedidos() { for (const p of this.#pendentes.values()) { clearTimeout(p.fim); p.nao(new Error('A ligação com o computador caiu. Tente de novo.')); } this.#pendentes.clear(); }
  async ligar() {
    this.fechar(); const vez = this.#vez, { endereco, computador } = this.#o, id = await idDe(computador.publica);
    if (vez !== this.#vez) return;
    const w = (this.#ws = new WebSocket(`${endereco}/ws/cel/${id}`, ['fay', 't.' + computador.codigo])); w.binaryType = 'arraybuffer'; let abriu = false;
    w.onopen = () => { abriu = true; this.#tentativas = 0; this.#recusas = 0; this.#respondeu = Date.now(); clearInterval(this.#pulso); this.#pulso = setInterval(() => { if (Date.now() - this.#respondeu > 50000) return caiu(); try { w.send('pulso'); } catch { /* o close vem */ } }, 20000); };
    w.onmessage = ({ data }) => { this.#respondeu = Date.now(); if (data === 'pulso' || this.#ws !== w) return; this.#fila = this.#fila.catch(() => {}).then(() => (this.#ws === w ? this.#chegou(data) : undefined)).catch(() => this.#refazer()); };
    const caiu = async (e) => {
      if (this.#ws !== w) return; this.#ws = null; this.#canal = null; clearInterval(this.#pulso); try { w.close(); } catch { /* já foi */ }
      if (e?.code === 4003) return this.#por('desligado');
      if (abriu || this.estado !== 'recusado') this.#por('sem-rede');
      const ms = computador.segredo ? 2000 : Math.min(30000, 1000 * 2 ** this.#tentativas++); this.#relogio = setTimeout(() => { if (vez === this.#vez) this.ligar(); }, ms);
      // Recusa antes de abrir e falta de rede chegam iguais ao navegador: pergunta-se ao ponto para dizer a verdade na tela.
      // No pareamento, só na terceira seguida: link já usado aparecia como "Sem internet" por 45 s (23/12/2026).
      if (abriu) return;
      const atende = await fetch(this.#o.http + '/api/vapid').then((r) => r.status < 600, () => false); if (vez !== this.#vez || this.#ws) return;
      if (!atende) this.#por('sem-rede'); else if (!computador.segredo || ++this.#recusas >= 3) this.#por('recusado');
    };
    w.onclose = caiu; w.onerror = () => caiu();
  }
  /** Voltou a olhar para o aplicativo, ou a rede voltou: não espera o relógio. */
  acordar() { if (this.estado === 'desligado') return; if (!this.#ws || Date.now() - this.#respondeu > 45000) { this.#tentativas = 0; this.ligar(); } }
  fechar() { this.#vez++; clearTimeout(this.#relogio); clearInterval(this.#pulso); const w = this.#ws; this.#ws = null; this.#canal = null; this.#largarPedidos(); try { w?.close(); } catch { /* ainda abrindo */ } }
  #refazer() { this.#canal = null; setTimeout(() => this.#apertar().catch(() => {}), 400); }
  async #apertar() { const w = this.#ws; if (w?.readyState !== 1) return; this.#canal = null; const c = this.#o.computador; const a = await chamar(this.#o.fixa, c.publica, c.segredo ?? null); if (this.#ws !== w) return; this.#aperto = a; w.send(a.quadro); }
  async #chegou(data) {
    if (typeof data === 'string') {
      const m = JSON.parse(data);
      if (m.computador === true) return this.#apertar();
      if (m.computador === false) { this.#canal = null; this.desde = m.desde ?? null; this.#por('longe'); }
      return;
    }
    const q = new Uint8Array(data);
    if (q[0] === RECUSA) { if (lerSaudacao(q).motivo === 'desconhecido') { this.fechar(); return this.#por('desligado'); } return this.#refazer(); }
    if (q[0] === RESPOSTA) { if (!this.#aperto) return; const a = this.#aperto; this.#aperto = null; this.#canal = await a.fechar(q); return this.#enviar({ nome: this.#o.aparelho, visivel: this.#o.visivel() }); }
    if (q[0] !== DADO || !this.#canal) return;
    const m = await this.#canal.receber(q); if (m === undefined) return;
    if (m.ev === 'pareado') { this.nome = m.computador; const { segredo: _s, ...c } = this.#o.computador; this.#o.computador = { ...c, codigo: m.codigo, nome: m.computador }; await this.#o.aoParear(this.#o.computador); return void this.ligar(); }
    if (m.ev === 'oi') { if (this.#o.computador.segredo) return; this.nome = m.computador; this.nucleo = m.nucleo; return this.#por('ligado'); }
    if (m.ev) return this.#o.aoEvento(m, this);
    const p = this.#pendentes.get(m.id); if (!p) return; this.#pendentes.delete(m.id); clearTimeout(p.fim);
    if (m.erro) p.nao(Object.assign(new Error(m.erro), { recusou: !DE_PASSAGEM.test(m.erro) })); else p.ok(m.r);
  }
  #enviar(m) { const w = this.#ws; return this.#canal.enviar(m, (q) => { if (w?.readyState === 1) w.send(q); }); }
  pedir(op, a, prazo = 30000) {
    if (this.estado !== 'ligado' || !this.#canal) return Promise.reject(new Error(`Sem ligação com o ${this.nome || 'computador'}.`));
    return new Promise((ok, nao) => {
      const id = ++this.#n, fim = setTimeout(() => { this.#pendentes.delete(id); nao(new Error('O computador demorou demais para responder.')); }, prazo);
      this.#pendentes.set(id, { ok, nao, fim }); this.#enviar({ id, op, a }).catch(nao);
    });
  }
}
