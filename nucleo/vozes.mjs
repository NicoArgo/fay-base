// O modo Vozes (dono, 27/12/2026): personagens com voz própria, e as falas de cada um, geradas no ElevenLabs. Irmão do modo Imagens.
// Só o clique do dono, na janela, gasta crédito. A trava lê a conta antes de cada fala e nunca passa do que resta no mês.
import { randomUUID } from 'node:crypto';
import { constants, copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PASTA_CONFIG, gravarJson, lerJson } from './caminhos.mjs';
import { Recusa, baixarAmostra, criarVoz, falar, guardarVoz, lerConta, lerVozes } from './eleven_api.mjs';
import { nomeDeArquivo } from './imagens.mjs';

export const PASTA_VOZES = path.join(PASTA_CONFIG, 'vozes');
const LISTA = path.join(PASTA_CONFIG, 'vozes.json');
/** Sozinha, e fora da cópia diária: chave não se copia. */
const CHAVE = path.join(PASTA_CONFIG, 'eleven-chave.json');
/** O v4 aceita mais; fala de personagem não passa disto, e texto colado por engano não leva o mês embora. */
export const MAX_FALA = 1500;
const POR_VEZ = 200, AMOSTRA = [100, 1000], JEITOS = [0, 0.5, 1];
const texto = (s, n) => String(s ?? '').replace(/\r/g, '').trim().slice(0, n);
/** Um crédito por letra, contando as marcas entre colchetes: ninguém diz se elas saem de graça, então a conta erra para cima. */
export const custa = (t) => [...t].length;
const mil = (n) => n.toLocaleString('pt-BR');

export class Vozes {
  #vez = null; #fim = false; #tirados = new Map(); #criando = false; #lendo = null;
  constructor({ avisar = () => {}, projetos = () => [], aviso = () => {}, segurada = () => false } = {}) {
    Object.assign(this, { avisar, projetos, aviso, segurada }); mkdirSync(PASTA_VOZES, { recursive: true, mode: 0o700 });
    const d = lerJson(LISTA, {}); this.itens = Array.isArray(d.itens) ? d.itens : []; this.personagens = Array.isArray(d.personagens) ? d.personagens : [];
    const c = lerJson(CHAVE, {})?.chave; this.chave = typeof c === 'string' ? c : ''; this.conta = null; this.parou = null;
    // Nada recomeça sozinho: o que estava na fila espera outro clique.
    for (const i of this.itens) if (i.estado === 'fila' || i.estado === 'gerando') { i.estado = 'parado'; this.parou = 'A FAY reiniciou com falas na fila. Gere de novo as que faltam.'; }
  }
  publico() {
    const ps = new Map(this.projetos().map((p) => [p.pasta, p])), projeto = (pasta) => ({ pasta, nome: ps.get(pasta)?.nome ?? path.basename(pasta), cor: ps.get(pasta)?.cor ?? null });
    return { temChave: !!this.chave, conta: this.conta, parou: this.parou, criando: this.#criando, personagens: this.personagens.map((p) => ({ ...p, projeto: projeto(p.pasta) })), itens: this.itens.map(({ veio: _, ...i }) => ({ ...i, custa: custa(i.texto) })) };
  }
  #mudou() { gravarJson(LISTA, { itens: this.itens, personagens: this.personagens }); this.avisar(this.publico()); }
  achar(id) { const i = this.itens.find((x) => x.id === id); if (!i) throw new Error('Essa fala não está mais na lista.'); return i; }
  quem(id) { const p = this.personagens.find((x) => x.id === id); if (!p) throw new Error('Esse personagem não está mais aqui.'); return p; }

  // ---------- a lista ----------
  /** `origem` é o endereço da fala no projeto: mandar de novo atualiza. Texto que o dono mudou, ou que já está na fila, fica como está. */
  acrescentar({ pasta, personagem, candidatas, amostra, lista, itens }) {
    if (typeof pasta !== 'string' || !path.isAbsolute(pasta)) throw new Error('Diga de que projeto é.');
    const nome = texto(personagem, 60); if (!nome) throw new Error('Diga de quem são as falas.');
    if (!Array.isArray(itens) || !itens.length || itens.length > POR_VEZ) throw new Error(`Mande de 1 a ${POR_VEZ} falas por vez.`);
    const novas = itens.map((f) => {
      const t = texto(f.texto, MAX_FALA + 1), titulo = texto(f.titulo, 200) || texto(t.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' '), 200);
      if (!t || !titulo) throw new Error('Cada fala precisa de texto.'); if (custa(t) > MAX_FALA) throw new Error(`Fala com mais de ${mil(MAX_FALA)} letras: ${titulo.slice(0, 60)}`);
      return { titulo, texto: t, nota: texto(f.nota, 400), origem: texto(f.origem, 300) || null, arquivo: f.arquivo ? nomeDeArquivo(f.arquivo) : null };
    });
    let p = this.personagens.find((x) => x.pasta === pasta && x.nome.toLowerCase() === nome.toLowerCase());
    if (!p) this.personagens.push(p = { id: randomUUID().slice(0, 8), pasta, nome, voz: null, estabilidade: 0, candidatas: [], amostra: '', provas: [] });
    if (Array.isArray(candidatas)) p.candidatas = candidatas.slice(0, 8).map((c) => ({ nome: texto(c.nome, 80), nota: texto(c.nota, 300), descricao: texto(c.descricao, 1000) })).filter((c) => c.nome && c.descricao);
    if (amostra) p.amostra = texto(amostra, AMOSTRA[1]);
    let ficaram = 0;
    const ids = novas.map((f) => {
      const i = f.origem && this.itens.find((x) => x.personagem === p.id && x.origem === f.origem);
      if (!i) { const n = { id: randomUUID().slice(0, 8), personagem: p.id, lista: texto(lista, 80) || 'Avulsas', ...f, veio: f.texto, estado: 'parado', erro: null, versoes: [], escolhida: null, criado: Date.now() }; this.itens.push(n); return n.id; }
      if (i.texto !== f.texto && (i.texto !== i.veio || i.estado === 'fila' || i.estado === 'gerando')) ficaram++; else Object.assign(i, f, { veio: f.texto });
      return i.id;
    });
    this.#mudou(); return { ids, ficaram };
  }
  editar(id, p) {
    const i = this.achar(id); if (i.estado !== 'parado' && i.estado !== 'falha') throw new Error('Está na fila com o texto de antes. Cancele para mudar.');
    const t = texto(p.texto, MAX_FALA + 1); if (!t) throw new Error('A fala está vazia.'); if (custa(t) > MAX_FALA) throw new Error(`A fala passa de ${mil(MAX_FALA)} letras.`);
    i.texto = t; this.#mudou();
  }
  tirar(id) {
    const i = this.achar(id), n = this.itens.indexOf(i); if (i.estado === 'gerando') throw new Error('Está gerando. Cancele antes de tirar da lista.');
    if (i.estado === 'fila') i.estado = 'parado'; this.itens.splice(n, 1); this.#tirados.set(id, { i, n }); this.#mudou();
  }
  devolver(id) { const t = this.#tirados.get(id); if (!t) throw new Error('Isso não dá mais para desfazer.'); this.#tirados.delete(id); this.itens.splice(t.n, 0, t.i); this.#mudou(); }
  /** A aprovada vai para `vozes-geradas` do projeto, com o nome que o jogo espera. Nunca por cima de um arquivo que já exista. */
  aprovar(id, arquivo) {
    const i = this.achar(id); if (!arquivo) { i.escolhida = null; this.#mudou(); return { salvo: null }; }
    const v = i.versoes.find((x) => x.arquivo === arquivo), p = this.quem(i.personagem); if (!v) throw new Error('Não achei esse som.');
    if (!v.salvo || !existsSync(v.salvo)) {
      if (!existsSync(p.pasta)) throw new Error('A pasta do projeto não está neste computador.');
      const dir = path.join(p.pasta, 'vozes-geradas'), nome = i.arquivo ?? nomeDeArquivo(p.nome + ' ' + i.titulo); mkdirSync(dir, { recursive: true });
      for (let n = 1; ; n++) { const para = path.join(dir, nome + (n > 1 ? '-' + n : '') + '.mp3'); try { copyFileSync(path.join(PASTA_VOZES, arquivo), para, constants.COPYFILE_EXCL); v.salvo = para; break; } catch (e) { if (e.code !== 'EEXIST') throw e; } }
    }
    i.escolhida = arquivo; this.#mudou(); return { salvo: v.salvo };
  }

  // ---------- a conta ----------
  /** Só fica a chave que o ElevenLabs aceitou e que deixa ler quanto resta: sem isso a trava não teria o que olhar. */
  async porChave(chave) {
    const c = String(chave ?? '').trim();
    if (!c) { this.#largar(); if (this.#vez) this.cancelar(this.#vez.id); rmSync(CHAVE, { force: true }); this.chave = ''; this.conta = null; this.#mudou(); return; }
    if (!/^[\w-]{20,200}$/.test(c)) throw new Error('Isso não parece uma chave do ElevenLabs. Copie de novo, inteira.');
    const conta = await lerConta(c); if (conta.usado === null || conta.limite === null) throw new Error('O ElevenLabs não disse quantos créditos restam, então não guardei a chave.');
    gravarJson(CHAVE, { chave: c }); this.chave = c; this.conta = conta; this.parou = null; this.#mudou();
  }
  #comChave() { if (!this.chave) throw new Error('Cole primeiro a chave do ElevenLabs, em Conta.'); return this.chave; }
  /** Pedidos juntos leem uma vez só. */
  async lerConta() {
    const chave = this.#comChave(); this.#lendo ??= lerConta(chave).finally(() => { this.#lendo = null; });
    try { this.conta = await this.#lendo; } catch (e) { this.conta = null; throw e; } finally { this.avisar(this.publico()); }
    return this.conta;
  }
  get #naFila() { return this.itens.filter((i) => i.estado === 'fila' || i.estado === 'gerando').reduce((s, i) => s + custa(i.texto), 0); }
  /** A trava. Lê a conta na hora; sem número, não gasta. */
  async #cabe(n, { comFila = true } = {}) {
    const c = await this.lerConta(); if (c.usado === null || c.limite === null) throw new Recusa('Não sei quantos créditos restam, então não gero.', { para: true });
    if (c.cobraExtra) throw new Recusa('A conta está com cobrança por uso ligada, e passar do plano custaria dinheiro. Desligue no ElevenLabs.', { para: true });
    const resta = c.limite - c.usado - (comFila ? this.#naFila : 0); if (n > resta) throw new Recusa(`Isto pede uns ${mil(n)} créditos, e restam ${mil(Math.max(0, resta))}${comFila && this.#naFila ? ' fora a fila' : ''}. Marque menos falas.`, { para: true });
  }

  // ---------- a voz do personagem ----------
  async vozes() { const l = await lerVozes(this.#comChave()); this.amostras = new Map(l.map((v) => [v.id, v.amostra])); return l.map(({ amostra, ...v }) => ({ ...v, temAmostra: !!amostra })); }
  /** O nome sai do código da voz: ouvir de novo não baixa de novo. */
  async amostra(id) {
    const nome = 'amostra-' + String(id).replace(/[^\w]/g, '').slice(0, 60) + '.mp3', para = path.join(PASTA_VOZES, nome); if (existsSync(para)) return nome;
    const url = this.amostras?.get(id); if (!url) throw new Error('Essa voz não tem amostra pronta.'); writeFileSync(para, await baixarAmostra(url), { mode: 0o600 }); return nome;
  }
  ajustar(id, { voz, estabilidade }) {
    const p = this.quem(id);
    if (voz !== undefined) { if (voz !== null && (typeof voz?.id !== 'string' || !/^\w{5,60}$/.test(voz.id))) throw new Error('Não entendi que voz é.'); p.voz = voz && { id: voz.id, nome: texto(voz.nome, 80) || 'Sem nome' }; }
    if (estabilidade !== undefined) { if (!JEITOS.includes(estabilidade)) throw new Error('Jeito de falar desconhecido.'); p.estabilidade = estabilidade; }
    this.#mudou();
  }
  /** Gasta crédito: três provas, cobradas pelo texto da amostra. Quanto saiu se sabe pela conta, antes e depois. */
  async criar(id, { descricao, amostra }) {
    const p = this.quem(id), d = texto(descricao, 1000), a = texto(amostra, AMOSTRA[1] + 1); if (d.length < 20) throw new Error('Descreva a voz com um pouco mais de detalhe.');
    if (a.length < AMOSTRA[0] || a.length > AMOSTRA[1]) throw new Error(`A amostra precisa ter de ${AMOSTRA[0]} a ${mil(AMOSTRA[1])} letras.`);
    if (this.#criando || this.#vez) throw new Error('Espere terminar o que está gerando.');
    this.#criando = true; p.amostra = a; this.#mudou();
    try {
      // São três provas, e ninguém diz se cada uma conta: a trava supõe que sim.
      await this.#cabe(custa(a) * 3); const antes = this.conta.usado, l = await criarVoz({ chave: this.chave, descricao: d, amostra: a });
      for (const v of p.provas) rmSync(path.join(PASTA_VOZES, v.arquivo), { force: true });
      p.provas = l.map((v) => { const arquivo = randomUUID() + '.mp3'; writeFileSync(path.join(PASTA_VOZES, arquivo), v.dados, { mode: 0o600 }); return { gerada: v.gerada, arquivo, descricao: d }; });
      let creditos = null; try { creditos = Math.max(0, (await this.lerConta()).usado - antes) || null; } catch { /* as provas já vieram; a conta se lê depois */ }
      return { creditos };
    } finally { this.#criando = false; this.#mudou(); this.#andar(); }
  }
  /** Ocupa um lugar de voz na conta dele. Por isso só no clique, e uma por vez. */
  async guardar(id, { arquivo, nome }) {
    const p = this.quem(id), v = p.provas.find((x) => x.arquivo === arquivo); if (!v) throw new Error('Não achei essa prova.');
    if (this.#criando) throw new Error('Espere terminar o que está gerando.'); this.#criando = true; this.avisar(this.publico());
    try { p.voz = await guardarVoz({ chave: this.#comChave(), nome: texto(nome, 60) || p.nome, descricao: v.descricao, gerada: v.gerada }); } finally { this.#criando = false; this.#mudou(); this.#andar(); }
    this.lerConta().catch(() => {});
  }

  // ---------- a fila ----------
  /** `ate`: o total que a tela mostrou no botão. Texto que cresceu no meio pede outro clique. */
  async gerar(ids, ate) {
    this.#comChave(); const l = [...new Set(ids)].map((id) => this.achar(id)).filter((i) => i.estado === 'parado' || i.estado === 'falha'); if (!l.length) return 0;
    const sem = l.map((i) => this.quem(i.personagem)).find((p) => !p.voz); if (sem) throw new Error(`Escolha primeiro a voz de ${sem.nome}.`);
    const total = l.reduce((s, i) => s + custa(i.texto), 0); if (!Number.isFinite(ate) || total > ate) throw new Error(`O texto mudou, e agora são ${mil(total)} créditos. Confira e clique de novo.`);
    await this.#cabe(total); let n = 0;
    // Um clique duplo passa os dois pela conta: só entra quem ainda está parado, e o que entrou no meio volta a ser conferido em cada fala.
    for (const i of l) if (this.itens.includes(i) && (i.estado === 'parado' || i.estado === 'falha')) { i.estado = 'fila'; i.erro = null; i.pediu = Date.now() + n++ / 1000; }
    this.parou = null; this.#mudou(); this.#andar(); return n;
  }
  cancelar(id) { const i = this.achar(id); if (i.estado === 'fila') { i.estado = 'parado'; this.#mudou(); } else if (this.#vez?.id === id) { this.#vez.cancelado = true; this.#vez.corta.abort(); } }
  pararTudo() { this.#largar(); if (this.#vez) this.cancelar(this.#vez.id); this.#mudou(); }
  #largar() { for (const i of this.itens) if (i.estado === 'fila') i.estado = 'parado'; }
  desligar() { this.#fim = true; this.#vez?.corta.abort(); }
  /** O título da que está saindo agora, ou null. */
  get gerando() { return this.#criando ? 'as provas de voz' : this.#vez ? this.itens.find((i) => i.id === this.#vez.id)?.titulo ?? 'uma fala' : null; }
  andar() { this.#andar(); }
  async #andar() {
    if (this.#vez || this.#fim || this.#criando || this.segurada()) return;
    const i = this.itens.filter((x) => x.estado === 'fila').sort((a, b) => a.pediu - b.pediu)[0]; if (!i) return;
    const vez = this.#vez = { id: i.id, cancelado: false, corta: new AbortController() }, p = this.quem(i.personagem); i.estado = 'gerando'; i.desde = Date.now(); this.#mudou();
    const dito = i.texto, voz = p.voz;
    try {
      if (!voz) throw new Recusa(`Escolha primeiro a voz de ${p.nome}.`, { para: true });
      await this.#cabe(custa(dito), { comFila: false }); if (vez.corta.signal.aborted) throw new Recusa('Cancelada.');
      const r = await falar({ chave: this.chave, voz: voz.id, texto: dito, estabilidade: p.estabilidade, sinal: vez.corta.signal });
      const arquivo = randomUUID() + '.mp3'; writeFileSync(path.join(PASTA_VOZES, arquivo), r.dados, { mode: 0o600 });
      i.versoes.push({ arquivo, quando: Date.now(), texto: dito, voz: voz.nome, creditos: r.creditos }); i.estado = 'parado';
    } catch (e) {
      i.estado = vez.cancelado || this.#fim ? 'parado' : 'falha'; i.erro = i.estado === 'falha' ? e.message : null;
      if (i.estado === 'falha') { this.aviso('voz:', e.message); if (!(e instanceof Recusa) || e.para) { if (this.itens.some((x) => x.estado === 'fila')) this.parou = 'Parei a fila. ' + e.message; this.#largar(); } }
    }
    this.#vez = null; this.#mudou();
    if (!this.#fim && this.chave && !this.itens.some((x) => x.estado === 'fila')) this.lerConta().catch(() => {}); // quanto sobrou, de verdade
    this.#andar();
  }
}
