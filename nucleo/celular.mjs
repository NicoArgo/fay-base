// A FAY no celular, do lado do computador. Um processo à parte, que entra no núcleo como a janela entra: assim o que vem da rede
// não roda junto dos terminais, e ele pode ser trocado sem fechar nenhum.
//
// Só sai conexão daqui para o ponto de encontro (ponto/); nenhuma porta se abre. O que segura o abuso:
// - só fala com celular pareado pelo QR da tela, e tudo passa cifrado de ponta a ponta (fio.mjs);
// - o celular pede pelo nome, e só o que está em `PODE`: não digita tecla solta, não abre shell, não apaga, não encerra programa;
// - permissão se responde por toque, com o pedido inteiro à vista;
// - o convidado (convidado.mjs) tem lista própria, `PODE_CONVIDADO`, e só recebe o que é dele: o que não está lá não existe para ele.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abreDeLonge } from './agentes.mjs';
import { CASA, PASTA_CONFIG, PASTA_VIVA, SOQUETE_CELULAR, ambienteLimpo, criarPastas, gravarJson, lerJson } from './caminhos.mjs';
import { conectar } from './cliente.mjs';
import { RECEBIDOS_LA, idValido, recebidosDe } from './convidado.mjs';
import { Conversa } from './conversa.mjs';
import { APERTO, DADO, RECUSA, abrirChave, acaso, atenderChamada, b64, cifrarAviso, guardarChave, idDe, juntar, lerSaudacao, novaChave, publicaDe, resumo } from './fio.mjs';
import { doCartao, doTerminal, encolherSom, lerFalas, midiaDe, vaiAoCelular } from './leitura.mjs';
import { enviarLinha, lerLinhas } from './linhas.mjs';
import { COMPUTADOR } from './sincronia.mjs';
import { impressaoDoNucleo } from './versao.mjs';
import { endereco as enderecoDe } from './dono.mjs';

const SEM_PONTO = 'O celular pede um ponto de encontro seu, e esta FAY ainda não tem. Peça a um terminal do projeto da FAY para publicar o da pasta ponto.';
const ARQUIVO = path.join(PASTA_CONFIG, 'celular.json'), MATRICULA = path.join(PASTA_CONFIG, 'celular-matricula');
const VALE = 5 * 60000, VALE_CONVITE = 15 * 60000, TENTATIVAS = 5, PULSO = 25000;
/** Muda quando o código do núcleo muda: a janela troca o processo que ficou de antes da atualização. */
const VERSAO = impressaoDoNucleo(fileURLToPath(new URL('..', import.meta.url)));
const aviso = (...a) => console.log(new Date().toISOString(), 'celular:', ...a);
const texto = (s, n) => String(s ?? '').trim().slice(0, n);
export const AVISAR = ['longe', 'sempre', 'nunca'];

/** O que muda num terminal e merece aviso com o aplicativo fechado. Puro. */
export function mereceAviso(antes, agora) {
  if (!['espera', 'erro', 'terminou'].includes(agora) || antes === agora || antes === undefined) return null;
  return { espera: 'Um terminal espera você', erro: 'Um terminal parou com erro', terminou: 'Um terminal terminou' }[agora];
}
const TIPOS_DE_AVISO = ['espera', 'erro', 'terminou'], hora = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v ?? '') ? v : null);
/** O que ele escolheu sobre avisos, conferido campo a campo. `silencio`: das 22:00 às 07:00 também vale, passando da meia-noite. */
export function regrasDeAviso(r = {}) {
  const de = hora(r?.silencio?.de), ate = hora(r?.silencio?.ate);
  return { calados: TIPOS_DE_AVISO.filter((t) => r?.calados?.includes?.(t)), mudos: (Array.isArray(r?.mudos) ? r.mudos : []).filter((x) => typeof x === 'string').slice(0, 100), silencio: de && ate && de !== ate ? { de, ate } : null };
}
/** Puro. `agora` em "HH:MM". */
export function deixaAvisar(r, { estado, pasta }, agora) {
  if (r.calados.includes(estado) || r.mudos.includes(pasta)) return false;
  if (!r.silencio) return true;
  const { de, ate } = r.silencio; return de < ate ? agora < de || agora >= ate : agora >= ate && agora < de;
}
/** O que veio do celular fica aqui, só para o dono, e sai depois de 30 dias: é cópia do que está no aparelho. */
const RECEBIDOS = path.join(PASTA_CONFIG, 'recebidos'), GUARDA = 30 * 864e5, ANEXO = /^\d{4}-\d\d-\d\d-[0-9a-f]{8}-[\w.-]{1,80}$/;
/** Nome que serve em qualquer lugar do terminal: sem barra, espaço, acento nem ponto na frente. */
export const nomeDoAnexo = (n) => String(n ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w.-]+/g, '-').replace(/^[.-]+/, '').slice(-80) || 'arquivo';
function anexo(id) { if (!ANEXO.test(id ?? '')) throw new Error('Arquivo desconhecido.'); const a = path.join(RECEBIDOS, id); if (!existsSync(a)) throw new Error('Esse arquivo não está mais no computador. Mande de novo.'); return a; }
function comAnexos(x, ids, onde = anexo) {
  const l = (Array.isArray(ids) ? ids : []).slice(0, 10).map(onde); if (!l.length) return x;
  return `${x || 'Veja o que mandei do celular.'}\n\n${l.length === 1 ? 'Arquivo que mandei' : 'Arquivos que mandei'} do celular:\n${l.join('\n')}`;
}
function limparRecebidos(pasta) { try { for (const n of readdirSync(pasta)) if (ANEXO.test(n) && Date.now() - statSync(path.join(pasta, n)).mtimeMs > GUARDA) rmSync(path.join(pasta, n)); } catch { /* ainda não há pasta */ } }
/** `cabe`: quanto a pasta inteira aguenta. A do dono não tem teto; a do convidado tem. */
async function receber(pasta, { nome, dados }, cabe = Infinity) {
  const b = Buffer.from(String(dados ?? ''), 'base64'); if (!b.length) throw new Error('O arquivo chegou vazio.'); if (b.length > 25e6) throw new Error('O arquivo passa de 25 MB.');
  limparRecebidos(pasta); mkdirSync(pasta, { recursive: true, mode: 0o700 });
  if (cabe < Infinity && readdirSync(pasta).reduce((s, n) => s + statSync(path.join(pasta, n)).size, b.length) > cabe) throw new Error('Você já mandou arquivos demais. Cada um sai sozinho depois de 30 dias.');
  const id = `${new Date().toLocaleDateString('sv')}-${randomUUID().slice(0, 8)}-${nomeDoAnexo(nome)}`; await writeFile(path.join(pasta, id), b, { mode: 0o600 }); return { id };
}
/** O anexo como o Claude do convidado o vê, dentro da caixa. */
function daCaixa(id) { if (!ANEXO.test(id ?? '')) throw new Error('Arquivo desconhecido.'); return `${RECEBIDOS_LA}/${id}`; }
const DEMONSTRACAO = `Você é a Fay, a central de voz do seu dono, sendo mostrada a outras pessoas pelo celular dele.
- Português do Brasil, falado: uma a três frases curtas. Sem lista, sem código, sem emoji.
- Sarcástica, direta e fria: ironia seca, sem entusiasmo e sem elogio. Nunca zombe de aparência, saúde, família ou capacidade de ninguém.
- Você comanda, por voz, vários agentes de programação que trabalham ao mesmo tempo nos computadores dele, mostra o que fizeram num quadro e avisa quando algum precisa dele. Explique isso em palavras simples se perguntarem.
- Isto é uma demonstração: os projetos na tela são de mentira (Jogo da Taverna, Site do Café, Robô de Plantas). Não fale de projeto, trabalho, cliente, nome ou vida real do dono: diga que isso não entra na demonstração.
- Não invente fato nem finja que executou algo.`;

export class Celular {
  #d; #par = null; #id; #pub; #ws = null; #vez = 0; #relogio = null; #pulso = null; #tentativas = 0; #respondeu = 0;
  #sessoes = new Map(); #nucleo = null; #ligandoNucleo = null; #estados = new Map(); #parear = null; #ausencia = null; #parado = null; #n = 0; #conversas = new Map(); #demo = null; #avisos = new Map(); #avisados = new Map(); #donos = new Map();
  #aoMudar; situacao = 'desligado'; erro = '';
  constructor({ aoMudar = () => {}, endereco = process.env.FAY_PONTO || enderecoDe('ponto') } = {}) {
    this.#aoMudar = aoMudar; this.endereco = endereco.replace(/\/$/, '');
    const g = lerJson(ARQUIVO, {});
    this.#d = { chave: g.chave ?? null, codigo: g.codigo ?? acaso(), aparelhos: Array.isArray(g.aparelhos) ? g.aparelhos : [], avisar: AVISAR.includes(g.avisar) ? g.avisar : 'longe', minutos: Number.isFinite(g.minutos) ? g.minutos : 2, nomes: g.nomes === true, desligados: (Array.isArray(g.desligados) ? g.desligados : []).filter(idValido), regras: regrasDeAviso(g.regras) };
  }
  #guardar() { gravarJson(ARQUIVO, this.#d); }
  async iniciar() {
    if (this.#d.chave) this.#par = await abrirChave(this.#d.chave);
    else { this.#par = await novaChave(true); this.#d.chave = await guardarChave(this.#par); this.#guardar(); }
    this.#pub = await publicaDe(this.#par); this.#id = await idDe(this.#pub);
    this.#ajeitar();
  }
  publico() {
    const { aparelhos, avisar, minutos, nomes } = this.#d, ligados = new Set([...this.#sessoes.values()].filter((s) => s.pronto).map((s) => s.aparelho?.id));
    return { versao: VERSAO, situacao: this.situacao, erro: this.erro, endereco: this.endereco, computador: COMPUTADOR, avisar, minutos, nomes, pareando: this.#parear ? this.#parear.ate : null, convidando: this.#parear?.convidado?.nome ?? null, aparelhos: aparelhos.map((a) => ({ id: a.id, nome: a.nome, criado: a.criado, visto: a.visto, avisa: !!a.push, ligado: ligados.has(a.id), convidado: a.convidado ?? null })) };
  }
  #mudou() { this.#aoMudar(this.publico()); }
  #por(s, erro = '') { if (s === this.situacao && erro === this.erro) return; this.situacao = s; this.erro = erro; this.#mudou(); }

  // ---------- o que a janela pede ----------
  /** O endereço do QR. O que vem depois do # não chega ao servidor. */
  /** Pedido à parte, e não uma opção do `parear`: um processo antigo recusa o nome, em vez de dar a um convidado o QR do dono. */
  async convidar({ convidado: c }) {
    if (!idValido(c?.id)) throw new Error('Convidado desconhecido.');
    this.#d.desligados = this.#d.desligados.filter((x) => x !== c.id); this.#guardar(); // convidado de novo: o desligamento velho não vale mais
    return this.parear({ id: c.id, nome: texto(c.nome, 40), projeto: texto(c.projeto, 60), cor: /^#[0-9a-f]{6}$/i.test(c.cor ?? '') ? c.cor : null });
  }
  async parear(convidado = null) {
    if (!this.endereco) throw new Error(SEM_PONTO);
    const codigo = acaso(), segredo = acaso(16), vale = convidado ? VALE_CONVITE : VALE, dado = await resumo(codigo); clearTimeout(this.#parear?.fim); this.#soltarPendentes();
    this.#parear = { codigo: dado, segredo, ate: Date.now() + vale, falhas: 0, convidado }; const p = this.#parear; p.fim = setTimeout(() => { if (this.#parear === p) this.cancelarParear(); }, vale); p.fim.unref?.();
    this.#ajeitar(); this.#ordenar({ parear: { codigo: p.codigo, ate: p.ate } }); this.#mudou();
    return { endereco: `${this.endereco}/#parear=${this.#pub}.${codigo}.${segredo}.${await resumo(this.#d.codigo)}`, ate: p.ate };
  }
  /** Quem apertou a mão por um QR que deixou de valer não espera pelo próximo: entraria com o acesso de outra pessoa (vistoria de 24/12/2026). */
  #soltarPendentes() { for (const [n, s] of this.#sessoes) if (s.convite && !s.pronto) { this.#recusar(n, 'desconhecido'); this.#largar(n); } }
  /** Quais códigos valem, e quais são do dono: só estes apresentam um computador novo ao ponto. */
  #codigos() { const a = this.#d.aparelhos; return { valem: a.map((x) => x.codigo), donos: a.filter((x) => !x.convidado).map((x) => x.codigo) }; }
  cancelarParear() { if (!this.#parear) return; clearTimeout(this.#parear.fim); this.#parear = null; this.#soltarPendentes(); this.#ordenar({ parear: null }); this.#ajeitar(); this.#mudou(); }
  esquecer(id) {
    const dele = this.#d.aparelhos.find((a) => a.id === id)?.convidado?.id;
    this.#d.aparelhos = this.#d.aparelhos.filter((a) => a.id !== id); this.#guardar();
    for (const [n, s] of this.#sessoes) if (s.aparelho?.id === id) this.#largar(n);
    // O que ele deixou aberto fecha junto, e a conta dele sai. Fica anotado até o núcleo confirmar: ele pode estar religando agora.
    if (dele && !this.#d.aparelhos.some((a) => a.convidado?.id === dele)) { this.#d.desligados = [...new Set([...this.#d.desligados, dele])]; this.#guardar(); this.#encerrarDesligados(); }
    this.#ordenar(this.#codigos()); this.#ajeitar(); this.#mudou();
  }
  async #encerrarDesligados() {
    for (const id of [...this.#d.desligados]) try { await this.#pedir('encerrarConvidado', { convidado: id }); this.#d.desligados = this.#d.desligados.filter((x) => x !== id); this.#guardar(); } catch (e) { aviso('fechar o convidado:', e.message); }
  }
  ajustar({ avisar, minutos, nomes, regras }) {
    if (AVISAR.includes(avisar)) this.#d.avisar = avisar;
    if (Number.isFinite(minutos)) this.#d.minutos = Math.min(120, Math.max(1, Math.round(minutos)));
    if (typeof nomes === 'boolean') this.#d.nomes = nomes;
    if (regras && typeof regras === 'object') this.#d.regras = regrasDeAviso({ ...this.#d.regras, ...regras });
    this.#guardar(); this.#vigiar(); this.#mudou(); return this.publico();
  }
  /** Ninguém pareado nem pareando: abrir as Preferências não deixa um processo para trás. */
  get ocioso() { return !this.#d.aparelhos.length && !this.#parear; }
  encerrar() { this.#vez++; clearTimeout(this.#relogio); clearInterval(this.#pulso); this.#ausencia?.kill(); this.#demo?.parar(); this.#ws?.close(); this.#nucleo?.fechar(); }

  // ---------- o fio até o ponto de encontro ----------
  /** Sem celular pareado nem QR na tela, não há por que estar na rede. */
  #ajeitar() {
    const deve = !!this.endereco && (this.#d.aparelhos.length > 0 || !!this.#parear);
    this.#vigiar(); if (deve) this.#entrarNoNucleo();
    if (deve && !this.#ws) { this.#tentativas = 0; clearTimeout(this.#relogio); this.#conectar(++this.#vez); }
    if (!deve) { this.#vez++; clearTimeout(this.#relogio); this.#soltarFio(); this.#por('desligado'); }
  }
  #soltarFio() { clearInterval(this.#pulso); const w = this.#ws; this.#ws = null; for (const n of [...this.#sessoes.keys()]) this.#largar(n); try { w?.close(); } catch { /* ainda abrindo */ } }
  async #conectar(vez) {
    this.#por('conectando');
    // O primeiro computador se matricula com o segredo do ponto; os outros, pelo celular que lê o QR.
    let chave = ''; try { chave = readFileSync(MATRICULA, 'utf8').trim(); } catch { /* este entra pelo celular */ }
    if (chave) await fetch(this.endereco + '/api/matricular', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000), headers: { authorization: 'Bearer ' + chave, 'content-type': 'application/json' }, body: JSON.stringify({ computador: this.#id, resumo: await resumo(this.#d.codigo) }) })
      .then((r) => { if (r.ok) rmSync(MATRICULA, { force: true }); }, () => {});
    if (vez !== this.#vez) return;
    const w = (this.#ws = new WebSocket(this.endereco.replace(/^http/, 'ws') + '/ws/pc/' + this.#id, ['fay', 't.' + this.#d.codigo]));
    w.binaryType = 'arraybuffer';
    w.onopen = () => {
      if (this.#ws !== w) return w.close();
      this.#tentativas = 0; this.#respondeu = Date.now(); this.#por('conectado');
      this.#ordenar({ ...this.#codigos(), parear: this.#parear ? { codigo: this.#parear.codigo, ate: this.#parear.ate } : null });
      clearInterval(this.#pulso);
      // Depois de o computador dormir, a conexão parece viva e não está: sem resposta ao pulso, refaz.
      this.#pulso = setInterval(() => { if (Date.now() - this.#respondeu > PULSO * 2.5) return this.#caiu(w, vez); try { w.send('pulso'); } catch { /* o close vem */ } }, PULSO);
    };
    w.onmessage = ({ data }) => { this.#respondeu = Date.now(); if (data !== 'pulso' && this.#ws === w) this.#chegou(data).catch((e) => aviso('mensagem', e.message)); };
    w.onerror = () => this.#caiu(w, vez); w.onclose = () => this.#caiu(w, vez);
  }
  #caiu(w, vez) {
    if (this.#ws !== w) return;
    this.#soltarFio(); if (vez !== this.#vez) return;
    this.#por('sem-rede');
    // Com o QR na tela, insiste: é o celular que vai liberar este computador, a qualquer momento.
    const ms = this.#parear ? 2500 : Math.min(300000, 2000 * 2 ** this.#tentativas++) * (0.8 + Math.random() * 0.4);
    clearTimeout(this.#relogio); this.#relogio = setTimeout(() => this.#conectar(vez), ms); this.#relogio.unref?.();
  }
  #ordenar(o) { if (this.#ws?.readyState === 1) this.#ws.send(JSON.stringify(o)); }
  #largar(n) { this.#sessoes.delete(n); for (const [k, c] of this.#conversas) if (c.sessao === n) this.#conversas.delete(k); this.#contarOlhos(); }
  #mandarQuadro(n, q) { if (this.#ws?.readyState !== 1) return; const c = new Uint8Array(4); new DataView(c.buffer).setUint32(0, n); this.#ws.send(juntar(c, q)); }
  #mandar(n, m) { const s = this.#sessoes.get(n); if (s?.canal) s.canal.enviar(m, (q) => this.#mandarQuadro(n, q)).catch((e) => aviso('envio', e.message)); }
  #aTodos(m) { for (const [n, s] of this.#sessoes) if (s.pronto && !s.aparelho.convidado) this.#mandar(n, m); }
  #aoConvidado(id, m) { if (id) for (const [n, s] of this.#sessoes) if (s.pronto && s.aparelho.convidado?.id === id) this.#mandar(n, m); }
  #aTodosMesmo(m) { for (const [n, s] of this.#sessoes) if (s.pronto) this.#mandar(n, m); }

  #fila = Promise.resolve();
  /** Em ordem: o aperto de mão é assíncrono, e a mensagem seguinte não pode passar na frente dele. */
  #chegou(data) { return (this.#fila = this.#fila.catch(() => {}).then(() => this.#tratar(data))); }
  async #tratar(data) {
    if (typeof data === 'string') {
      const m = JSON.parse(data);
      if (m.saiu) { this.#largar(m.saiu); this.#mudou(); }
      if (m.aviso) { const a = this.#avisos.get(m.aviso); this.#avisos.delete(m.aviso); if (m.r !== 'ok') aviso('aviso:', m.r); if (m.r === 'morto' && a) { delete a.push; this.#guardar(); this.#mudou(); } }
      return;
    }
    const n = new DataView(data).getUint32(0), q = new Uint8Array(data).slice(4);
    if (q[0] === APERTO) return this.#apertar(n, q);
    const s = this.#sessoes.get(n); if (q[0] !== DADO || !s?.canal) return this.#recusar(n, 'refazer');
    let m; try { m = await s.canal.receber(q); } catch {
      this.#largar(n);
      if (s.convite) { if (this.#parear === s.convite && ++this.#parear.falhas >= TENTATIVAS) this.cancelarParear(); }
      return this.#recusar(n, 'refazer');
    }
    if (m === undefined) return;
    if (!s.pronto) return this.#primeira(n, s, m);
    this.#pedido(n, s, m);
  }
  #recusar(n, motivo) { this.#mandarQuadro(n, juntar(new Uint8Array([RECUSA]), new TextEncoder().encode(JSON.stringify({ motivo })))); }
  async #apertar(n, q) {
    let oi; try { oi = lerSaudacao(q); } catch { return; }
    if (typeof oi?.eph !== 'string' || typeof oi?.est !== 'string') return;
    const aparelho = this.#d.aparelhos.find((a) => a.id === oi.est), convite = oi.par ? this.#parear : null;
    if (!aparelho && !convite) return this.#recusar(n, 'desconhecido');
    const r = await atenderChamada(this.#par, oi, oi.par ? convite?.segredo ?? acaso(16) : null).catch(() => null); if (!r) return;
    if (convite && this.#parear !== convite) return this.#recusar(n, 'desconhecido'); // trocado enquanto a conta se fazia
    this.#sessoes.set(n, { canal: r.canal, est: oi.est, aparelho: convite ? null : aparelho, convite, pronto: false, visivel: true });
    this.#mandarQuadro(n, r.quadro);
  }
  /** A primeira mensagem que abre prova que o outro lado tem a chave (e, no pareamento, que leu o QR). */
  async #primeira(n, s, m) {
    if (s.convite) {
      // O acesso é o do QR com que ele apertou a mão, e não o do que está na tela agora.
      const { convidado } = s.convite;
      if (this.#parear !== s.convite) { this.#largar(n); return this.#recusar(n, 'desconhecido'); }
      clearTimeout(this.#parear.fim); this.#parear = null; // antes de qualquer espera: um QR não serve a dois
      const codigo = acaso(), nome = texto(m.nome, 60) || 'Celular';
      s.aparelho = { id: s.est, nome, codigo: await resumo(codigo), criado: Date.now(), visto: Date.now(), ...(convidado && { convidado }) };
      // Um celular por convidado. E ligação velha do mesmo aparelho cai: ela ainda valeria com o acesso de antes.
      const sai = (a) => a.id === s.est || (convidado && a.convidado?.id === convidado.id);
      for (const [k, x] of this.#sessoes) if (k !== n && x.aparelho && sai(x.aparelho)) { this.#recusar(k, 'desconhecido'); this.#largar(k); }
      this.#d.aparelhos = [...this.#d.aparelhos.filter((a) => !sai(a)), s.aparelho]; this.#guardar();
      this.#ordenar(this.#codigos());
      s.pronto = true; this.#mandar(n, { ev: 'pareado', codigo, computador: COMPUTADOR }); aviso('pareado:', nome);
      // Ele religa com o código definitivo; o do QR morre logo depois.
      setTimeout(() => { if (!this.#parear) this.#ordenar({ parear: null }); }, 4000).unref?.();
    } else { s.pronto = true; s.aparelho.visto = Date.now(); this.#guardar(); }
    s.visivel = m.visivel !== false; this.#contarOlhos(); this.#mudou();
    this.#mandar(n, { ev: 'oi', computador: COMPUTADOR, nucleo: !!this.#nucleo });
  }

  // ---------- o núcleo ----------
  #entrarNoNucleo() {
    if (this.#nucleo || this.#ligandoNucleo) return;
    this.#ligandoNucleo = (async () => {
      const c = await conectar({ subir: false, aoEvento: (m) => this.#evento(m), aoCair: () => { this.#nucleo = null; this.#aTodosMesmo({ ev: 'nucleo', ligado: false }); this.#denovoNoNucleo(); } });
      this.#nucleo = c; this.#contarOlhos(); this.#encerrarDesligados();
      const e = await c.pedir('estado'); this.#estados = new Map(e.terminais.map((t) => [t.id, t.estado]));
      for (const t of e.terminais) if (t.convidado) this.#donos.set(t.id, t.convidado);
      this.#aTodosMesmo({ ev: 'nucleo', ligado: true });
    })().catch(() => this.#denovoNoNucleo()).finally(() => { this.#ligandoNucleo = null; });
  }
  #denovoNoNucleo() { setTimeout(() => { if (this.#d.aparelhos.length || this.#parear) this.#entrarNoNucleo(); }, 4000).unref?.(); }
  /** Núcleo de antes desta versão não conhece o pedido, e aí só gasta um pouco mais: não faz falta. */
  #contarOlhos() { this.#nucleo?.pedir('souCelular', { olhando: [...this.#sessoes.values()].some((s) => s.pronto && s.visivel && !s.aparelho.convidado) }).catch(() => {}); }
  #pedir(op, a) { if (!this.#nucleo) throw new Error('A FAY está fechada neste computador.'); return this.#nucleo.pedir(op, a); }
  #evento(m) {
    if (m.ev === 'conversa') { const c = this.#conversas.get(m.n); if (c) this.#mandar(c.sessao, { ev: 'conversa', n: c.n, frase: m.frase }); return; }
    if (m.ev === 'terminal') {
      const antes = this.#estados.get(m.t.id); this.#estados.set(m.t.id, m.t.estado);
      const que = mereceAviso(antes, m.t.estado), dele = m.t.convidado; if (que) this.#avisar(que, m.t);
      if (dele) { this.#donos.set(m.t.id, dele); this.#aoConvidado(dele, { ev: 'terminal', t: this.#dele(m.t) }); }
      return this.#aTodos({ ev: 'terminal', t: doTerminal(m.t) });
    }
    if (m.ev === 'sumiu') { this.#estados.delete(m.t); this.#aoConvidado(this.#donos.get(m.t), m); return this.#aTodos(m); }
    if (m.ev === 'cartaoSumiu') this.#aoConvidado(this.#donos.get('c' + m.id), m);
    if (m.ev === 'cartao') { if (m.c.convidado) { this.#donos.set('c' + m.c.id, m.c.convidado); this.#aoConvidado(m.c.convidado, { ev: 'cartao', c: this.#dele(doCartao(m.c)) }); } if (vaiAoCelular(m.c)) this.#aTodos({ ev: 'cartao', c: doCartao(m.c) }); else if (m.c.arquivado) this.#aTodos({ ev: 'cartaoSumiu', id: m.c.id }); return; }
    if (['cartaoSumiu', 'uso', 'fala', 'recado'].includes(m.ev)) this.#aTodos(m);
  }

  // ---------- aviso com o aplicativo fechado ----------
  /** Só com a regra "longe do computador" é preciso saber há quanto tempo ele não mexe aqui. */
  #vigiar() {
    const deve = this.#d.avisar === 'longe' && this.#d.aparelhos.some((a) => a.push && !a.convidado) && !process.env.FAY_DIR;
    if (!deve) { this.#ausencia?.kill(); this.#ausencia = null; this.#parado = null; return; }
    if (this.#ausencia) return;
    const p = (this.#ausencia = spawn('python3', ['-u', fileURLToPath(new URL('../tools/ausencia.py', import.meta.url)), '10'], { stdio: ['ignore', 'pipe', 'ignore'] }));
    p.stdout.on('data', (b) => { const l = String(b).trim().split('\n').at(-1); this.#parado = /^\d+ s/.test(l) ? parseInt(l) : null; });
    const fim = () => { if (this.#ausencia === p) { this.#ausencia = null; this.#parado = null; } }; p.on('exit', fim); p.on('error', fim);
  }
  async #avisar(que, t) {
    // O terminal do convidado chama o convidado, e as escolhas de aviso do dono não valem para ele.
    if (t.convidado) { const k = t.id + t.estado; if (Date.now() - (this.#avisados.get(k) ?? 0) < 20000) return; this.#avisados.set(k, Date.now()); for (const a of this.#d.aparelhos) if (a.convidado?.id === t.convidado && !this.#vendo(a)) this.#entregar(a, { titulo: que, corpo: a.convidado.projeto, t: t.id, pc: this.#id }, t.id, t.estado !== 'terminou'); return; }
    if (this.#d.avisar === 'nunca' || (this.#d.avisar === 'longe' && this.#parado !== null && this.#parado < this.#d.minutos * 60)) return;
    const h = new Date(); if (!deixaAvisar(this.#d.regras, { estado: t.estado, pasta: t.projeto.pasta }, `${String(h.getHours()).padStart(2, '0')}:${String(h.getMinutes()).padStart(2, '0')}`)) return;
    // Subagente e recado em série fazem o mesmo terminal terminar várias vezes seguidas.
    const chave = t.id + t.estado, agora = Date.now(); if (agora - (this.#avisados.get(chave) ?? 0) < 20000) return; this.#avisados.set(chave, agora);
    for (const a of this.#d.aparelhos) if (!a.convidado && !this.#vendo(a)) this.#entregar(a, { titulo: que, corpo: this.#d.nomes ? `${t.projeto.nome}, no ${COMPUTADOR}` : `No ${COMPUTADOR}`, t: t.id, pc: this.#id }, t.id, t.estado !== 'terminou');
  }
  #vendo(a) { return [...this.#sessoes.values()].some((s) => s.pronto && s.visivel && s.aparelho.id === a.id); }
  async #entregar(a, o, assunto, urgente) {
    if (!a.push) return;
    try { const id = randomUUID(); this.#avisos.set(id, a); this.#ordenar({ aviso: { id, endereco: a.push.endpoint, corpo: b64(await cifrarAviso(a.push, o)), assunto, urgente } }); } catch (e) { aviso('aviso', e.message); }
  }

  // ---------- o que o celular pode pedir ----------
  async #pedido(n, s, m) {
    if (!m || typeof m.op !== 'string') return;
    try {
      const pode = s.aparelho.convidado ? this.PODE_CONVIDADO : this.PODE;
      if (!Object.hasOwn(pode, m.op)) throw new Error(s.aparelho.convidado ? 'Isso não faz parte do seu convite.' : 'Isso não se faz pelo celular.');
      this.#mandar(n, { id: m.id, r: (await pode[m.op](m.a ?? {}, s, n)) ?? null });
    } catch (e) { this.#mandar(n, { id: m.id, erro: e.message }); }
  }
  async #cartao(id) { const c = (await this.#pedir('estado')).cartoes.find((x) => x.id === id); if (!c) throw new Error('Esse cartão não existe mais.'); return c; }
  async #terminal(id) { const t = (await this.#pedir('estado')).terminais.find((x) => x.id === id); if (!t) throw new Error('Esse terminal não existe mais.'); return t; }
  /** Sem a pasta daqui, e com o nome do projeto como ele o conhece. */
  #dele(x) { const g = this.#d.aparelhos.find((a) => a.convidado?.id === (x.convidado ?? this.#donos.get('c' + x.id)))?.convidado; const { convidado: _c, ...r } = x.estado ? doTerminal(x) : x; return { ...r, projeto: { pasta: g?.projeto ?? '', nome: g?.projeto ?? '', cor: g?.cor ?? null } }; }
  /** O terminal é deste convidado? A mesma frase para o que não existe e para o que é de outro: nem o número dos outros se descobre. */
  async #doConvidado(s, id) { const t = (await this.#pedir('estado')).terminais.find((x) => x.id === id && x.convidado === s.aparelho.convidado.id); if (!t) throw new Error('Esse terminal não existe mais.'); return t; }
  /** Tudo o que um convidado pode pedir. Cada linha confere de quem é; op nova entra aqui de propósito (celular-regras.test.mjs trava a lista). */
  PODE_CONVIDADO = {
    estado: async (_a, s) => {
      const c = s.aparelho.convidado, [e, g] = await Promise.all([this.#pedir('estado'), this.#pedir('convidado', { convidado: c.id })]), meus = e.cartoes.filter((x) => x.convidado === c.id);
      for (const x of meus) this.#donos.set('c' + x.id, c.id);
      return { convidado: { nome: c.nome, projeto: c.projeto, entrou: g.entrou }, terminais: e.terminais.filter((t) => t.convidado === c.id).map((t) => this.#dele(t)), cartoes: meus.sort((a, b) => b.criado - a.criado).slice(0, 60).map((x) => this.#dele(doCartao(x))), numera: e.numera === true, uso: [], projetos: [{ pasta: c.projeto, nome: c.projeto, cor: c.cor }], agentes: [{ id: 'convidado', nome: 'Claude' }], permite: true };
    },
    entrar: (_a, s) => this.#pedir('entrarConvidado', { convidado: s.aparelho.convidado.id }),
    codigo: ({ codigo }, s) => this.#pedir('codigoConvidado', { convidado: s.aparelho.convidado.id, codigo: texto(codigo, 2000) }),
    abrir: async ({ pedido = '', anexos }, s) => this.#dele(await this.#pedir('abrirConvidado', { convidado: s.aparelho.convidado.id, pedido: comAnexos(texto(pedido, 20000), anexos, daCaixa) })),
    falas: async ({ t }, s) => lerFalas(await this.#doConvidado(s, t)),
    recado: async ({ t, texto: x, anexos, n }, s) => { await this.#doConvidado(s, t); return this.#pedir('recado', { t, texto: comAnexos(texto(x, 20000), anexos, daCaixa), n }); },
    recadosAgora: async ({ t }, s) => { await this.#doConvidado(s, t); return this.#pedir('recadosAgora', { t }); },
    recadosTirar: async ({ t }, s) => { await this.#doConvidado(s, t); return this.#pedir('recadosTirar', { t }); },
    visto: async ({ t }, s) => { await this.#doConvidado(s, t); return this.#pedir('visto', { t }); },
    acordar: async ({ t }, s) => { await this.#doConvidado(s, t); return this.#dele(await this.#pedir('acordar', { t })); },
    renomear: async ({ t, titulo }, s) => { await this.#doConvidado(s, t); return this.#pedir('renomear', { t, titulo: texto(titulo, 120) }); },
    fechar: async ({ t }, s) => { await this.#doConvidado(s, t); await this.#pedir('fechar', { t, prazo: 10000 }); },
    desfazerFechar: async ({ t }, s) => { if (this.#donos.get(t) !== s.aparelho.convidado.id) throw new Error('Esse terminal não existe mais.'); return this.#pedir('desfazerFechar', { t }); },
    permissao: async ({ t, id, permitir, respostas }, s) => { await this.#doConvidado(s, t); return this.#pedir('responderPermissao', { t, id, permitir: permitir === true, respostas }); },
    midia: async ({ id, outro, mini }, s) => { const c = await this.#cartao(id); if (c.convidado !== s.aparelho.convidado.id) throw new Error('Esse cartão não existe mais.'); return midiaDe(c, outro === true, mini === true); },
    anexar: (a, s) => receber(recebidosDe(s.aparelho.convidado.id), a, 500e6),
    visivel: (a, s) => this.PODE.visivel(a, s),
    inscrever: (a, s) => this.PODE.inscrever(a, s),
    desinscrever: (a, s) => this.PODE.desinscrever(a, s),
    provarAviso: (a, s) => this.PODE.provarAviso(a, s),
  };
  PODE = {
    estado: async () => {
      const [e, projetos, agentes] = await Promise.all([this.#pedir('estado'), this.#pedir('projetos'), this.#pedir('agentes').catch(() => [])]);
      return { terminais: e.terminais.map(doTerminal), cartoes: e.cartoes.filter(vaiAoCelular).sort((a, b) => b.criado - a.criado).slice(0, 60).map(doCartao), numera: e.numera === true, uso: e.uso, projetos: projetos.map(({ pasta, nome, cor }) => ({ pasta, nome, cor })), agentes: agentes.filter((a) => abreDeLonge(a.id)), permite: e.terminais.some((t) => Array.isArray(t.permissoes)) };
    },
    falas: async ({ t }) => lerFalas(await this.#terminal(t)),
    recado: ({ t, texto: x, anexos, falado, n }) => this.#pedir('recado', { t, texto: comAnexos(texto(x, 20000), anexos), falado: falado === true, n }),
    recadosAgora: ({ t }) => this.#pedir('recadosAgora', { t }),
    recadosTirar: ({ t }) => this.#pedir('recadosTirar', { t }),
    visto: ({ t }) => this.#pedir('visto', { t }),
    acordar: async ({ t }) => doTerminal(await this.#pedir('acordar', { t })),
    renomear: ({ t, titulo }) => this.#pedir('renomear', { t, titulo: texto(titulo, 120) }),
    /** Fecha com prazo para desfazer. A conversa continua guardada, e volta por `conversas`. */
    fechar: async ({ t }) => { await this.#terminal(t); await this.#pedir('fechar', { t, prazo: 10000 }); },
    desfazerFechar: ({ t }) => this.#pedir('desfazerFechar', { t }),
    conversas: async () => (await this.#pedir('conversas')).filter((c) => !c.aberta).slice(0, 60).map(({ id, titulo, mexido, projeto, cwd }) => ({ id, titulo, quando: mexido, projeto: path.basename(projeto ?? cwd) })),
    retomar: async ({ id }) => {
      const c = (await this.#pedir('conversas')).find((x) => x.id === id); if (!c) throw new Error('Não achei essa conversa.');
      return doTerminal(await this.#pedir('abrir', { pasta: c.cwd, conversa: id }));
    },
    parceria: ({ t }) => this.#pedir('prepararParceria', { t, modo: 'revisar' }),
    revisar: async ({ t, tipo, texto: x }) => doTerminal(await this.#pedir('abrirParceria', { t, modo: 'revisar', tipo, texto: texto(x, 60000) })),
    devolverParecer: ({ t }) => this.#pedir('devolverParecer', { t }),
    /** Um arquivo do aparelho. Volta só o nome dele aqui; o caminho entra no recado, deste lado. */
    anexar: (a) => receber(RECEBIDOS, a),
    porNoQuadro: async ({ anexo: id, endereco, texto: x, titulo, nota = '', t }) => {
      const c = { titulo: texto(titulo, 120) || 'Do celular', nota: texto(nota, 2000), t: t || undefined };
      if (id) { const m = await this.#pedir('guardarMidia', { caminho: anexo(id) }); if (!m.arquivo) throw new Error('Esse tipo de arquivo não entra no quadro pelo celular.'); Object.assign(c, m); }
      else if (endereco) Object.assign(c, { tipo: 'link', endereco: String(endereco) }); else Object.assign(c, { tipo: 'texto', texto: texto(x, 8000) });
      return { id: (await this.#pedir('publicarCartao', c)).id };
    },
    abrir: async ({ pasta, tipo = 'claude', pedido = '', anexos }) => {
      // Pasta que ele nunca usou pede "confia nesta pasta?", e isso se responde no computador.
      if (!(await this.#pedir('projetos')).some((p) => p.pasta === pasta)) throw new Error('Escolha um projeto da lista.');
      if (!abreDeLonge(tipo) || !(await this.#pedir('agentes')).some((a) => a.id === tipo)) throw new Error('Esse agente não abre pelo celular.');
      return doTerminal(await this.#pedir('abrir', { pasta, tipo, pedido: comAnexos(texto(pedido, 20000), anexos) }));
    },
    permissao: ({ t, id, permitir, respostas }) => this.#pedir('responderPermissao', { t, id, permitir: permitir === true, respostas }),
    midia: async ({ id, outro, mini }) => midiaDe(await this.#cartao(id), outro === true, mini === true),
    responderCartao: ({ id, veredito = null, comentario = '', risco = null }) => this.#pedir('responderCartao', { id, veredito, comentario: texto(comentario, 4000), risco: typeof risco === 'string' ? risco : null }),
    ouvir: async ({ som, nomes = [], antes = '' }) => {
      const b = Buffer.from(String(som), 'base64'); if (!b.length || b.length > 8e6) throw new Error('Som inválido.');
      const arquivo = path.join(PASTA_VIVA, 'som-' + randomUUID() + '.webm'); await writeFile(arquivo, b, { mode: 0o600 });
      try { return await this.#pedir('ouvir', { arquivo, nomes: Array.isArray(nomes) ? nomes.map(String).slice(0, 60) : [], antes: String(antes) }); } finally { rmSync(arquivo, { force: true }); }
    },
    prepararVoz: () => this.#pedir('prepararVoz'),
    dizer: async ({ texto: x, voz = 'fay', velocidade = 1 }) => { const { som } = await this.#pedir('dizer', { texto: texto(x, 600), voz: voz === 'fay' || /^[a-z]{2,3}_[a-z]{2,12}$/.test(voz) ? voz : 'pf_dora', velocidade: Math.min(1.5, Math.max(0.7, +velocidade || 1)) }); return encolherSom(Buffer.from(som, 'base64')); },
    conversar: async ({ texto: x, n: vez }, _s, n) => { const k = ++this.#n + 1e6; this.#conversas.set(k, { sessao: n, n: vez }); try { await this.#pedir('conversar', { texto: texto(x, 4000), n: k }); } finally { this.#conversas.delete(k); } },
    pausarConversa: () => this.#pedir('pausarConversa'),
    novaConversa: () => this.#pedir('novaConversa'),
    pedidoDaConversa: () => this.#pedir('pedidoDaConversa'),
    /** Para mostrar a outras pessoas: sem ferramenta, sem memória e sem saber dos projetos de verdade. */
    demonstrar: async ({ texto: x, n: vez, nova }, _s, n) => {
      this.#demo ??= new Conversa(() => ({ programa: process.env.FAY_CLAUDE || 'claude', env: ambienteLimpo(process.env), cwd: CASA, guardar: false, mcp: null, sistema: DEMONSTRACAO }));
      if (nova) this.#demo.esquecer(); if (!texto(x, 1)) return;
      clearTimeout(this.fimDaDemo); this.fimDaDemo = setTimeout(() => { this.#demo?.esquecer(); }, 10 * 60000); this.fimDaDemo.unref?.();
      await this.#demo.falar(texto(x, 1000), (frase) => this.#mandar(n, { ev: 'conversa', n: vez, frase }));
    },
    maquina: () => this.#pedir('maquina'),
    lerUso: () => this.#pedir('lerUso'),
    consumo: async () => { const c = await this.#pedir('consumo'); return c.tokens; },
    agentes: () => this.#pedir('arvoreDeAgentes'),
    memoria: async () => { const { objetivos, gosto, trechos } = await this.#pedir('memoria'); return { objetivos, gosto: gosto.slice(0, 60), trechos }; },
    buscar: ({ q }) => this.#pedir('buscarPassado', { q: texto(q, 200) }),
    /** O juízo das frases da base da voz: ler, ouvir uma e marcar. Quem confere o nome do arquivo e as marcas é o `juizo.mjs`; daqui não se apaga som nem se mexe no treino. */
    frases: async () => { const { base, meta, frases, opcoes } = await this.#pedir('vozBase'); return { base, meta, frases, opcoes }; },
    ouvirFrase: async ({ arquivo }) => encolherSom(Buffer.from((await this.#pedir('vozFrase', { arquivo: String(arquivo) })).som, 'base64')),
    julgarFrase: ({ arquivo, nota = null, motivos, gostos, palavra, comentario }) => this.#pedir('vozJulgar', { arquivo: String(arquivo), nota, motivos, gostos, palavra: texto(palavra, 60), comentario: texto(comentario, 200) }),
    visivel: ({ sim }, s) => { s.visivel = sim !== false; this.#contarOlhos(); },
    inscrever: ({ sub }, s) => {
      const { endpoint, keys } = sub ?? {}; if (!/^https:\/\//.test(endpoint ?? '') || endpoint.length > 1000 || !/^[\w-]{87}$/.test(keys?.p256dh ?? '') || !/^[\w-]{22}$/.test(keys?.auth ?? '')) throw new Error('Inscrição inválida.');
      s.aparelho.push = { endpoint, p256dh: keys.p256dh, auth: keys.auth }; this.#guardar(); this.#vigiar(); this.#mudou();
    },
    desinscrever: (_a, s) => { delete s.aparelho.push; this.#guardar(); this.#vigiar(); this.#mudou(); },
    provarAviso: (_a, s) => this.#entregar(s.aparelho, { titulo: 'Os avisos chegam aqui', corpo: `Do ${COMPUTADOR}`, pc: this.#id }, 'prova', true),
    avisos: () => { const { avisar, minutos, nomes, regras } = this.#d; return { avisar, minutos, nomes, regras }; },
    ajustarAvisos: (a) => { this.ajustar(a); return this.PODE.avisos(); },
  };
}

// ---------- o processo ----------
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.on('uncaughtException', (e) => aviso('ERRO', e.stack)); process.on('unhandledRejection', (e) => aviso('ERRO', e?.stack || e));
  criarPastas();
  const ja = await new Promise((ok) => { const s = net.connect(SOQUETE_CELULAR); s.on('connect', () => { s.destroy(); ok(true); }); s.on('error', () => ok(false)); });
  if (ja) process.exit(0);
  rmSync(SOQUETE_CELULAR, { force: true });
  const janelas = new Set(), celular = new Celular({ aoMudar: (c) => { for (const j of janelas) enviarLinha(j, { ev: 'celular', c }); } });
  await celular.iniciar();
  const sair = () => { celular.encerrar(); rmSync(SOQUETE_CELULAR, { force: true }); setTimeout(() => process.exit(0), 200); };
  const acoes = { situacao: () => celular.publico(), parear: () => celular.parear(), convidar: (a) => celular.convidar(a), cancelarParear: () => celular.cancelarParear(), esquecer: ({ id }) => celular.esquecer(id), ajustar: (a) => celular.ajustar(a), encerrar: () => sair() };
  const servidor = net.createServer((c) => {
    janelas.add(c); c.on('close', () => { janelas.delete(c); if (!janelas.size) setTimeout(() => { if (!janelas.size && celular.ocioso) sair(); }, 300); }); c.on('error', () => janelas.delete(c));
    lerLinhas(c, async (m) => { try { if (!Object.hasOwn(acoes, m.op)) throw new Error('Pedido desconhecido.'); enviarLinha(c, { id: m.id, r: (await acoes[m.op](m.a ?? {})) ?? null }); } catch (e) { enviarLinha(c, { id: m.id, erro: e.message }); } });
  });
  await new Promise((ok) => servidor.listen(SOQUETE_CELULAR, ok)); chmodSync(SOQUETE_CELULAR, 0o600);
  process.on('SIGTERM', sair); process.on('SIGINT', sair);
  aviso('pronto, pid', process.pid);
}
