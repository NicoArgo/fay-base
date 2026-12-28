// O modo Imagens: a lista de prompts por projeto e a fila que os gera no Nano Banana, pelo Antigravity já logado aqui.
// Só o clique do dono gera: terminal põe prompt na lista e não gasta a cota dele (dono, 25/12/2026).
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, copyFileSync, rmSync, writeFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, statSync, constants } from 'node:fs';
import path from 'node:path';
import { CASA, PASTA_CONFIG, gravarJson, lerJson, semHeranca } from './caminhos.mjs';
import { Recusa, endereco, pedirImagem } from './banana_api.mjs';
import { Gasto, TAMANHOS, custoReal, dolar, estimar } from './gasto.mjs';
import { tipoDaImagem } from './quadro.mjs';

export const PASTA_IMAGENS = path.join(PASTA_CONFIG, 'imagens');
const LISTA = path.join(PASTA_CONFIG, 'imagens.json');
/** A chave mora sozinha, e nem ela nem o gasto entram na cópia diária: chave não se copia, e conta antiga de volta faria o teto valer duas vezes. */
const CHAVE = path.join(PASTA_CONFIG, 'banana-chave.json'), GASTO = path.join(PASTA_CONFIG, 'gasto.json');
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }, ACABOU = 'A cota de imagens acabou.', FALHOU = 'Duas imagens seguidas falharam, então parei a fila.';
/** O Google às vezes diz "tente em 2 s" e recusa de novo: a volta sozinha espera ao menos isto, dobrando a cada recusa seguida. */
const PISO = 60e3;
export const FORMATOS = ['1:1', '3:2', '2:3', '4:3', '3:4', '16:9', '9:16'];
/** O limite é da ferramenta de imagem do Antigravity 1.6.4. */
export const MAX_REFS = 3;
const MAX_PROMPT = 12000, MAX_ARQUIVO = 25 * 1024 * 1024, POR_VEZ = 60, PRAZO = 6 * 60e3;
const texto = (s, n) => String(s ?? '').replace(/\r/g, '').trim().slice(0, n);
const junto = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const formato = (f) => (FORMATOS.includes(f) ? f : null);
export const nomeDeArquivo = (s) => texto(s, 80).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'imagem';
/** O que faz a imagem sair diferente. Título e nota não contam. */
const igual = (a, b) => a.prompt === b.prompt && a.formato === b.formato && a.refs.join() === b.refs.join();
const extDe = (arquivo) => { const fd = openSync(arquivo, 'r'), b = Buffer.alloc(64); try { return tipoDaImagem(b.subarray(0, readSync(fd, b, 0, 64, 0))); } finally { closeSync(fd); } };

/** O pedido ao agente que chama o Banana. Sem estas ordens ele reescreve o prompt e tenta até três vezes, cada uma gastando cota. */
export function montarPedido(i, refs, marca) {
  return `Call the generate_image tool exactly once.
- Prompt: the text between the two marker lines below, verbatim. Do not rewrite, translate, summarize or add anything.
${i.formato ? `- AspectRatio: ${i.formato}\n` : ''}${refs.length ? `- ImagePaths: ${JSON.stringify(refs)}\n` : ''}Use no other tool. Never retry, even if the result is imperfect. If the tool fails, reply with its exact error message. If it works, reply only with the path of the saved image.
Request ${marca}
-----PROMPT-----
${i.prompt}
-----PROMPT-----`;
}
/** Quando a cota volta, se ele disser: "resets in 3h12m", "reset after 45m" ou uma data. Sem isso, null: não se chuta. */
export function voltaDaCota(t, agora = Date.now()) {
  const d = /(?:reset|resets|again|retry|available)[^\n]{0,24}?\b(?:in|after)\s+((?:\d+(?:\.\d+)?\s*(?:d|h|m|s)[a-z]*\s*)+)/i.exec(t);
  if (d) { let ms = 0; for (const [, n, u] of d[1].matchAll(/(\d+(?:\.\d+)?)\s*([dhms])/gi)) ms += n * { d: 864e5, h: 36e5, m: 6e4, s: 1e3 }[u.toLowerCase()]; if (ms) return agora + ms; }
  const iso = Date.parse(/\d{4}-\d\d-\d\dT[\d:.]+(?:Z|[+-]\d\d:?\d\d)/.exec(t)?.[0] ?? '');
  return iso > agora ? iso : null;
}
/** A cota de imagem é à parte: em 26/12/2026 o Google recusou depois de 13 imagens, com o "agy usage" dizendo 99% livre, e marcou a
    volta para 5 h depois da primeira. Ninguém informa quanto resta, então a FAY conta, e cada recusa acerta a hora e o limite. */
export const JANELA = 5 * 3600e3, LIMITE_VISTO = 13;
export function contaDaCota({ feitas = [], volta = null, limites = [] } = {}, agora = Date.now()) {
  // A hora dada pelo Google manda; sem ela, a janela abre na primeira imagem depois da anterior fechar.
  let fim = volta, n = volta ? feitas.filter((t) => t >= volta - JANELA - 60e3 && t < volta).length : 0;
  for (const t of [...feitas].sort((a, b) => a - b)) if (!fim || t >= fim) { fim = t + JANELA; n = 1; } else if (!volta || fim > volta) n++;
  const limite = limites.length ? Math.max(...limites) : LIMITE_VISTO;
  return fim > agora ? { usadas: n, limite, volta: fim, acabou: fim === volta } : { usadas: 0, limite, volta: null, acabou: false };
}
export const semCota = (t) => /RESOURCE_EXHAUSTED|RATE_LIMIT|\b429\b|quota|rate.?limit|out of ai credits/i.test(t);

export class Imagens {
  #vez = null; #fim = false; #relogio = null; #tirados = new Map(); #trocados = new Map(); #falhas = 0; #recusas = 0;
  constructor({ avisar = () => {}, env = () => process.env, projetos = () => [], aviso = () => {}, segurada = () => false, brain } = {}) {
    Object.assign(this, { avisar, env, projetos, aviso, segurada });
    this.brain = brain ?? path.join(process.env.FAY_PASTA_AGY || path.join(CASA, '.gemini/antigravity-cli'), 'brain');
    mkdirSync(PASTA_IMAGENS, { recursive: true, mode: 0o700 });
    const d = lerJson(LISTA, {}); this.itens = Array.isArray(d.itens) ? d.itens : []; this.sozinha = d.sozinha !== false; this.pausa = d.pausa ?? null;
    // Lista de antes do medidor: o que já saiu diz quando foi pedido.
    this.cota = d.cota ?? { feitas: this.itens.flatMap((i) => i.versoes.filter((v) => v.quando).map((v) => v.quando - (v.ms ?? 0))), volta: null, limites: [] };
    // Caiu no meio: a fila espera um clique, para nada gastar cota sozinho ao abrir.
    const presos = this.itens.filter((i) => i.estado === 'gerando' || i.estado === 'fila');
    this.gasto = new Gasto(GASTO); const c = lerJson(CHAVE, {})?.chave; this.chave = typeof c === 'string' ? c : '';
    // Pago nunca recomeça sozinho: volta a ser fila comum, e pagar pede outro clique.
    for (const i of presos) { i.estado = 'fila'; delete i.pagar; }
    if (presos.length && !this.pausa) this.pausa = { motivo: 'A FAY reiniciou com imagens na fila.', ate: null };
    this.#agendar();
  }
  /** Em teste (FAY_DIR) só o de mentira: prova nenhuma gasta a cota do dono. */
  get programa() { return process.env.FAY_AGY || (process.env.FAY_DIR ? null : [path.join(CASA, '.local/bin/agy')].find(existsSync) ?? null); }
  publico() {
    const ps = new Map(this.projetos().map((p) => [p.pasta, p]));
    const temChave = !!this.chave;
    return { paga: { temChave, ...this.gasto.publico(), pode: temChave && !!endereco() && this.semCota }, itens: this.itens.map(({ veio: _, ...i }) => ({ ...i, tamanho: i.tamanho ?? '1K', ...(temChave && { preco: estimar({ ...i, tamanho: i.tamanho ?? '1K' }) }), projeto: { pasta: i.pasta, nome: ps.get(i.pasta)?.nome ?? path.basename(i.pasta), cor: ps.get(i.pasta)?.cor ?? null } })), pausa: this.pausa, sozinha: this.sozinha, pronto: !!this.programa, cota: contaDaCota(this.cota) };
  }
  get semCota() { return this.pausa?.motivo === ACABOU; }
  #mudou() { gravarJson(LISTA, { itens: this.itens, sozinha: this.sozinha, pausa: this.pausa, cota: this.cota }); this.avisar(this.publico()); }
  achar(id) { const i = this.itens.find((x) => x.id === id); if (!i) throw new Error('Esse prompt não está mais na lista.'); return i; }

  // ---------- a lista ----------
  #guardar(caminho, base = CASA) {
    const de = path.resolve(base, texto(caminho, 4000)); let st; try { st = statSync(de); } catch { throw new Error('Não achei a imagem: ' + de); }
    if (!st.isFile() || st.size > MAX_ARQUIVO) throw new Error('A imagem precisa ser um arquivo de até 25 MB.');
    const ext = extDe(de); if (!ext || ext === 'svg') throw new Error('Referência precisa ser PNG, JPG, GIF ou WebP: ' + path.basename(de));
    // O nome sai do conteúdo: cada reenvio copiava as mesmas referências, e 46 dos 102 arquivos eram repetidos (medido em 26/12/2026).
    const nome = createHash('sha256').update(readFileSync(de)).digest('hex').slice(0, 40) + '.' + ext, para = path.join(PASTA_IMAGENS, nome);
    if (!existsSync(para)) { copyFileSync(de, para + '.meio'); renameSync(para + '.meio', para); } return nome;
  }
  /** `origem`: o endereço do prompt no documento. O mesmo de novo atualiza o texto, e não repete nem perde o que já saiu.
      Se o dono mexeu, ou se já está na fila, o texto novo não passa por cima: fica como sugestão, e ele escolhe (vistoria de 26/12/2026, M2). */
  acrescentar({ pasta, lista, itens }, base = CASA) {
    if (typeof pasta !== 'string' || !path.isAbsolute(pasta)) throw new Error('Diga de que projeto é.');
    if (!Array.isArray(itens) || !itens.length || itens.length > POR_VEZ) throw new Error(`Mande de 1 a ${POR_VEZ} prompts por vez.`);
    // Tudo conferido antes de entrar: lista pela metade confunde mais que erro.
    const novos = itens.map((p) => {
      const titulo = texto(p.titulo, 120), prompt = texto(p.prompt, MAX_PROMPT);
      if (!titulo || !prompt) throw new Error('Cada item precisa de título e prompt.');
      if (p.formato && !formato(p.formato)) throw new Error('Formato: ' + FORMATOS.join(', ') + '.');
      const refs = p.referencias ?? []; if (!Array.isArray(refs) || refs.length > MAX_REFS) throw new Error(`Até ${MAX_REFS} referências por prompt.`);
      return { titulo, prompt, formato: formato(p.formato), nota: texto(p.nota, 600), opcional: p.opcional === true, origem: texto(p.origem, 300) || null, refs };
    }).map((p) => ({ ...p, refs: p.refs.map((r) => this.#guardar(r, base)) }));
    const ids = novos.map((p) => {
      const velho = p.origem && this.itens.find((i) => i.pasta === pasta && i.origem === p.origem);
      if (velho) { this.#atualizar(velho, { ...p, refs: p.refs.length ? p.refs : velho.veio?.refs ?? velho.refs }); return velho.id; }
      const i = { id: randomUUID().slice(0, 8), pasta, lista: texto(lista, 60) || 'Avulsos', ...p, estado: 'parado', erro: null, versoes: [], escolhida: null, criado: Date.now(), veio: { prompt: p.prompt, formato: p.formato, refs: p.refs } };
      this.itens.push(i); return i.id;
    });
    this.#mudou(); return ids;
  }
  /** `veio` é o último texto do terminal que valeu. Item de antes dele não diz se o dono mexeu, então vale a dúvida: vira sugestão. */
  #atualizar(i, p) {
    const { titulo, nota, opcional } = p, livre = i.estado !== 'fila' && i.estado !== 'gerando' && i.veio && igual(i, i.veio);
    if (igual(i, p) || livre) this.#valer(i, p);
    else if (i.veio && igual(i.veio, p)) Object.assign(i, { titulo, nota, opcional }); // nada de novo: o mesmo que ele já mudou
    else i.sugestao = { titulo, prompt: p.prompt, formato: p.formato, nota, opcional, refs: p.refs, quando: Date.now() };
  }
  #valer(i, { titulo, prompt, formato, nota, opcional, refs }) { Object.assign(i, { titulo, prompt, formato, nota, opcional, refs, veio: { prompt, formato, refs } }); delete i.sugestao; }
  /** `usar` troca pelo texto que chegou; sem ele, fica o do dono, e o mesmo texto não volta a perguntar. `desfazer` devolve o de antes. */
  sugestao(id, { usar = false, desfazer = false } = {}) {
    const i = this.achar(id), s = i.sugestao;
    if (i.estado === 'gerando') throw new Error('Está gerando com o texto de antes. Espere ou cancele.');
    if (desfazer) { const era = this.#trocados.get(id); if (!era) throw new Error('Isso não dá mais para desfazer.'); this.#trocados.delete(id); Object.assign(i, era); if (!era.veio) delete i.veio; this.#mudou(); return; }
    if (!s) throw new Error('Não há texto novo esperando.');
    if (usar && i.pagar) throw new Error('Esta já vai ser paga, com o texto de antes. Tire da fila para trocar.');
    this.#trocados.set(id, { titulo: i.titulo, prompt: i.prompt, formato: i.formato, nota: i.nota, opcional: i.opcional, refs: i.refs, veio: i.veio, sugestao: s });
    if (usar) this.#valer(i, s); else { i.veio = { prompt: s.prompt, formato: s.formato, refs: s.refs }; delete i.sugestao; }
    this.#mudou();
  }
  editar(id, p) {
    const i = this.achar(id);
    if (i.estado === 'gerando') throw new Error('Está gerando com o texto de antes. Espere ou cancele.');
    if (p.prompt !== undefined) { const t = texto(p.prompt, MAX_PROMPT); if (!t) throw new Error('O prompt está vazio.'); i.prompt = t; }
    if (p.titulo !== undefined) i.titulo = texto(p.titulo, 120) || i.titulo;
    if (p.formato !== undefined) i.formato = formato(p.formato);
    if (TAMANHOS.includes(p.tamanho)) i.tamanho = p.tamanho;
    this.#mudou();
  }
  /** `arquivo` é uma versão já gerada; `caminho`, uma imagem do computador; `tirar`, uma que já está. */
  referencia(id, { arquivo, caminho, tirar }) {
    const i = this.achar(id);
    if (tirar) i.refs = i.refs.filter((r) => r !== tirar);
    else {
      if (i.refs.length >= MAX_REFS) throw new Error(`O Banana aceita até ${MAX_REFS} referências. Tire uma antes.`);
      if (arquivo && !this.itens.some((x) => x.versoes.some((v) => v.arquivo === arquivo))) throw new Error('Não achei essa imagem.');
      const n = arquivo ?? this.#guardar(caminho); if (!i.refs.includes(n)) i.refs = [...i.refs, n];
    }
    this.#mudou();
  }
  tirar(id) {
    const n = this.itens.indexOf(this.achar(id)), i = this.itens[n];
    if (i.estado === 'gerando') throw new Error('Está gerando. Cancele antes de tirar da lista.');
    if (i.estado === 'fila') i.estado = 'parado';
    delete i.pagar;
    this.itens.splice(n, 1); this.#tirados.set(id, { i, n }); this.#mudou();
  }
  devolver(id) { const t = this.#tirados.get(id); if (!t) throw new Error('Isso não dá mais para desfazer.'); this.#tirados.delete(id); this.itens.splice(t.n, 0, t.i); this.#mudou(); }
  /** A escolhida vai para o projeto, com o nome do prompt. Nunca por cima de um arquivo que já exista. */
  aprovar(id, arquivo) {
    const i = this.achar(id);
    if (!arquivo) { i.escolhida = null; this.#mudou(); return { salvo: null }; }
    const v = i.versoes.find((x) => x.arquivo === arquivo); if (!v) throw new Error('Não achei essa imagem.');
    if (!v.salvo || !existsSync(v.salvo)) {
      if (!existsSync(i.pasta)) throw new Error('A pasta do projeto não está neste computador.');
      const dir = path.join(i.pasta, 'arte-gerada'), nome = nomeDeArquivo(i.titulo), ext = path.extname(arquivo); mkdirSync(dir, { recursive: true });
      for (let n = 1; ; n++) { const para = path.join(dir, nome + (n > 1 ? '-' + n : '') + ext); try { copyFileSync(path.join(PASTA_IMAGENS, arquivo), para, constants.COPYFILE_EXCL); v.salvo = para; break; } catch (e) { if (e.code !== 'EEXIST') throw e; } }
    }
    i.escolhida = arquivo; this.#mudou(); return { salvo: v.salvo };
  }

  // ---------- a fila ----------
  gerar(ids) {
    if (!this.programa) throw new Error('O Antigravity não está instalado neste computador.');
    const l = ids.map((id) => this.achar(id)).filter((i) => i.estado !== 'gerando' && i.estado !== 'fila');
    if (!this.#vez && !this.itens.some((i) => i.estado === 'fila')) this.#falhas = 0;
    for (const i of l) { i.estado = 'fila'; i.erro = null; i.pediu = Date.now(); }
    this.#mudou(); this.#andar(); return l.length;
  }
  /** A ordem em que a fila sai. Troca só as vagas entre as citadas: quem entrou na fila enquanto ele arrastava fica onde está. */
  ordenar(ids) {
    const l = [...new Set(ids)].map((id) => this.itens.find((i) => i.id === id)).filter((i) => i?.estado === 'fila'); if (l.length < 2) return;
    // Pedidas juntas têm a mesma hora: sem separá-las, trocar as vagas não trocaria nada.
    const fila = this.itens.filter((i) => i.estado === 'fila').sort((a, b) => a.pediu - b.pediu); let antes = 0; for (const i of fila) antes = i.pediu = Math.max(i.pediu ?? 0, antes + 1);
    const vagas = l.map((i) => i.pediu).sort((a, b) => a - b); l.forEach((i, n) => { i.pediu = vagas[n]; }); this.#mudou();
  }
  /** Só com a cota acabada, só o que já está na fila, e até o valor que a tela mostrou no botão: preço que subiu no meio pede outro clique. */
  pagar(ids, ate) {
    if (!this.chave) throw new Error('Cole primeiro a chave do Google, em Imagem paga.');
    if (!this.semCota) throw new Error('Ainda há cota do plano. Só se paga quando ela acaba.');
    const l = [...new Set(ids)].map((id) => this.achar(id)).filter((i) => i.estado === 'fila' && !i.pagar); if (!l.length) throw new Error('Nenhuma delas está esperando na fila.');
    const total = l.reduce((s, i) => s + estimar({ ...i, tamanho: i.tamanho ?? '1K' }), 0);
    if (!Number.isFinite(ate) || total > ate + 1e-5) throw new Error(`O valor mudou para ${dolar(total)}. Confira e clique de novo.`);
    // As que já esperam a vez ainda não entraram na conta: sem somá-las, dois cliques passariam do teto juntos.
    this.gasto.cabe(total + this.itens.reduce((s, i) => s + (i.pagar && i.estado === 'fila' ? i.pagar : 0), 0));
    for (const i of l) { i.pagar = estimar({ ...i, tamanho: i.tamanho ?? '1K' }); i.erro = null; }
    this.#mudou(); this.#andar(); return l.length;
  }
  /** A chave não volta para a tela nem vai para o registro. Vazia, tira. */
  ajustarPaga({ chave, teto }) {
    if (teto !== undefined) this.gasto.porTeto(teto);
    if (chave !== undefined) {
      const c = String(chave).trim(); if (c && !/^[\w.-]{20,400}$/.test(c)) throw new Error('Isso não parece uma chave do Google. Copie de novo, inteira.');
      if (c) gravarJson(CHAVE, { chave: c }); else { rmSync(CHAVE, { force: true }); this.#largarPagas(); }
      this.chave = c;
    }
    this.#mudou();
  }
  #largarPagas() { for (const i of this.itens) if (i.estado === 'fila') delete i.pagar; }
  cancelar(id) {
    const i = this.achar(id);
    if (i.estado === 'fila') { i.estado = 'parado'; delete i.pagar; if (!this.itens.some((x) => x.estado === 'fila')) this.#soltarPausa(); this.#mudou(); } else if (this.#vez?.id === id) { this.#vez.cancelado = true; this.#matar(); }
  }
  /** Depois de duas falhas, a volta é um ensaio: mais uma e para de novo, em vez de gastar outras duas. */
  continuar() { this.#falhas = this.pausa?.motivo === FALHOU ? 1 : 0; this.#soltarPausa(); this.#mudou(); this.#andar(); }
  ajustar({ sozinha }) { if (typeof sozinha === 'boolean') this.sozinha = sozinha; this.#agendar(); this.#mudou(); }
  #soltarPausa() { this.pausa = null; clearTimeout(this.#relogio); }
  #agendar() {
    clearTimeout(this.#relogio); if (!this.pausa?.ate || !this.sozinha) return;
    // O setTimeout não conta o tempo dormindo, e a semana passa do limite dele: confere de tempo em tempo.
    this.#relogio = setTimeout(() => { if (this.pausa?.ate <= Date.now()) this.continuar(); else this.#agendar(); }, Math.max(1000, Math.min(60e3, this.pausa.ate - Date.now()))); this.#relogio.unref?.();
  }
  #matar() { if (this.#vez.corta) return this.#vez.corta.abort(); try { process.kill(-this.#vez.p.pid, 'SIGKILL'); } catch { /* já saiu */ } }
  /** Encerrando: sem o `#fim`, a que morre aqui passava por falha e a fila abria outra, que gastava cota e se perdia (vistoria de 26/12/2026). */
  desligar() { this.#fim = true; clearTimeout(this.#relogio); if (this.#vez) this.#matar(); }
  /** O título da que está saindo agora, ou null. */
  get gerando() { return this.#vez ? this.itens.find((i) => i.id === this.#vez.id)?.titulo ?? 'uma imagem' : null; }
  /** `segurada`: a FAY vai reiniciar e só espera a imagem de agora. A fila fica, e anda de novo se desistirem. */
  andar() { this.#andar(); }
  async #andar() {
    if (this.#vez || this.#fim || this.segurada()) return;
    // Em pausa só anda a que ele mandou pagar, clique por clique.
    const i = this.itens.filter((x) => x.estado === 'fila' && (x.pagar || !this.pausa)).sort((a, b) => a.pediu - b.pediu)[0]; if (!i) return;
    const vez = this.#vez = { id: i.id, cancelado: false, p: null, corta: i.pagar ? new AbortController() : null }; i.estado = 'gerando'; i.desde = Date.now(); this.#mudou();
    if (vez.corta) { await this.#comprar(i, vez); this.#vez = null; this.#mudou(); this.#andar(); return; }
    const prompt = i.prompt;
    try {
      const r = await this.#rodar(i, vez);
      if (vez.cancelado) i.estado = 'parado';
      else if (r.arquivos.length) {
        for (const de of r.arquivos) { const n = randomUUID() + '.' + extDe(de); copyFileSync(de, path.join(PASTA_IMAGENS, n)); i.versoes.push({ arquivo: n, quando: Date.now(), ms: Date.now() - i.desde, prompt, formato: i.formato, mudou: r.usado !== null && junto(r.usado) !== junto(prompt) }); }
        i.estado = 'parado'; this.#falhas = this.#recusas = 0; this.#saiu(i.desde, r.arquivos.length);
      } else if (this.#fim) i.estado = 'fila'; else if (semCota(r.disse)) { const volta = voltaDaCota(r.disse); i.estado = 'fila'; this.#recusou(volta); this.pausa = { motivo: ACABOU, ate: volta && Math.max(volta, Date.now() + Math.min(JANELA, PISO * 2 ** this.#recusas++)) }; this.#agendar(); } else throw new Error(r.passou ? 'Passou de 6 minutos sem imagem, e parei.' : 'Não veio imagem. ' + (junto(r.disse).slice(-300) || 'O Antigravity não disse por quê.'));
    } catch (e) { if (this.#fim) i.estado = 'fila'; else { i.estado = 'falha'; i.erro = e.message; this.aviso('imagem:', e.message); if (++this.#falhas >= 2 && !this.pausa && this.itens.some((x) => x.estado === 'fila')) this.pausa = { motivo: FALHOU, ate: null }; } }
    this.#vez = null; this.#mudou(); this.#andar();
  }
  /** O valor entra na conta antes do pedido. O que o Google não garante que ficou de graça continua contado. */
  async #comprar(i, vez) {
    const prompt = i.prompt, formato = i.formato, tamanho = i.tamanho ?? '1K'; let reserva = null; delete i.pagar;
    try {
      const refs = i.refs.map((r) => ({ tipo: MIME[path.extname(r).slice(1)], dados: readFileSync(path.join(PASTA_IMAGENS, r)) }));
      const valor = estimar({ prompt, refs: i.refs, tamanho }); reserva = this.gasto.reservar(valor); this.#mudou();
      const r = await pedirImagem({ chave: this.chave, prompt, formato, tamanho, refs, sinal: vez.corta.signal }), custo = custoReal(r.uso, tamanho);
      if (custo !== null) this.gasto.acertar(reserva, custo);
      const ext = tipoDaImagem(r.dados.subarray(0, 64)); if (!ext || ext === 'svg') throw new Recusa('O Google mandou um arquivo que não é imagem. Conta como gasta.');
      const n = randomUUID() + '.' + ext; writeFileSync(path.join(PASTA_IMAGENS, n), r.dados, { mode: 0o600 });
      i.versoes.push({ arquivo: n, quando: Date.now(), ms: Date.now() - i.desde, prompt, formato, mudou: false, custo: custo ?? valor, certo: custo !== null }); i.estado = 'parado';
    } catch (e) {
      if (reserva && e instanceof Recusa) { const c = e.cobrado ? custoReal(e.uso) : 0; if (c !== null) this.gasto.acertar(reserva, c); }
      i.estado = this.#fim ? 'fila' : vez.cancelado ? 'parado' : 'falha'; i.erro = this.#fim ? null : e.message;
      if (!this.#fim && !vez.cancelado) this.aviso('imagem paga:', e.message);
      // Chave, saldo ou rede: a próxima daria no mesmo. Teto também. Voltam à fila comum, que não gasta.
      if (!(e instanceof Recusa) || e.para) this.#largarPagas();
    }
  }
  #saiu(desde, n) {
    const c = this.cota; if (c.volta > Date.now()) c.volta = null; // saiu imagem: a recusa de antes já não vale
    c.feitas = [...c.feitas.filter((t) => t > Date.now() - 2 * 864e5), ...Array(n).fill(desde)];
  }
  /** A mesma janela recusada de novo não ensina nada, e prazo maior que ela é de outro limite. */
  #recusou(ate) {
    const c = this.cota; if (!ate) return;
    if (ate <= Date.now() + JANELA && Math.abs(ate - (c.volta ?? 0)) > 5 * 60e3) { const n = c.feitas.filter((t) => t >= ate - JANELA - 60e3).length; if (n) c.limites = [...c.limites, n].slice(-5); }
    c.volta = ate;
  }
  #rodar(i, vez) {
    const marca = 'fay-' + randomUUID(), desde = Date.now(), refs = i.refs.map((r) => path.join(PASTA_IMAGENS, r));
    // useG1Credits desligado, e só nesta chamada: acabou a cota do plano, ele para em vez de gastar crédito comprado.
    const args = ['--settings', JSON.stringify({ useG1Credits: false }), '--output-format', 'json', '--print-timeout', '5m', '--print', montarPedido(i, refs, marca)];
    return new Promise((ok, nao) => {
      const p = vez.p = spawn(...semHeranca(this.programa, args), { cwd: PASTA_IMAGENS, env: this.env(), stdio: ['ignore', 'pipe', 'pipe'], detached: true });
      let disse = '', passou = false; for (const s of [p.stdout, p.stderr]) s.on('data', (b) => { if (disse.length < 2e6) disse += b; });
      const r = setTimeout(() => { passou = true; this.#matar(); }, PRAZO);
      p.on('error', (e) => { clearTimeout(r); nao(e); });
      p.on('close', () => { clearTimeout(r); try { ok({ ...this.#colher(marca, desde), disse: this.#oQueDisse(disse), passou }); } catch (e) { nao(e); } });
    });
  }
  #oQueDisse(s) { try { const j = JSON.parse(s); return [j.response, j.error?.message ?? j.error, j.status].filter((x) => typeof x === 'string').join(' ') || s; } catch { return s; } }
  /** Ele guarda a imagem na pasta da conversa. A marca diz qual é: outra sessão dele pode estar aberta. */
  #colher(marca, desde) {
    const listar = (d) => { try { return readdirSync(d, { withFileTypes: true }); } catch { return []; } };
    for (const c of listar(this.brain).filter((d) => d.isDirectory())) {
      const dir = path.join(this.brain, c.name); if (statSync(dir).mtimeMs < desde - 60e3) continue;
      const logs = path.join(dir, '.system_generated/logs'), ler = (n) => { try { return readFileSync(path.join(logs, n), 'utf8'); } catch { return ''; } }, l = ler('transcript_full.jsonl') || ler('transcript.jsonl');
      if (!l.includes(marca)) continue;
      let usado = null; for (const x of l.split('\n')) { let d; try { d = JSON.parse(x); } catch { continue; } for (const t of d.tool_calls ?? []) if (t.name === 'generate_image') usado = String(t.args?.Prompt ?? t.args?.prompt ?? '') || null; }
      const achar = (d, fundo = 0) => listar(d).flatMap((f) => { const q = path.join(d, f.name); return f.name.startsWith('.') ? [] : f.isDirectory() ? (fundo < 3 ? achar(q, fundo + 1) : []) : f.isFile() && /\.(png|jpe?g|webp)$/i.test(f.name) && statSync(q).mtimeMs >= desde - 2000 && extDe(q) ? [q] : []; });
      return { arquivos: achar(dir), usado };
    }
    return { arquivos: [], usado: null };
  }
}
