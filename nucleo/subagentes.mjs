// O painel de agentes: o que cada terminal do Claude e cada subagente dele faz e quanto gastou.
// Só leitura, do que o Claude já grava: a conversa do terminal e, ao lado dela, `subagents/agent-*.jsonl` com a ficha `.meta.json`.
import { closeSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { arquivoDaConversa } from './conversas.mjs';
import { nomeDoModelo, pesoDe, respostaDaLinha } from './consumo.mjs';

// Há conversa de 80 MB, e este processo segura os terminais: cada arquivo avança no máximo um pedaço por volta.
const PEDACO = 8 * 1024 * 1024, HORA = 3600e3;
/** Sem linha nova há este tempo e sem ter terminado: foi interrompido, e a ficha não diz. */
export const MUDO = 10 * 60000;
/** Subagente parado há mais que isto nem é lido: uma sessão longa junta dezenas deles. */
export const VELHO = 6 * HORA;
const FAMILIAS = ['fable', 'opus', 'sonnet', 'haiku'];
export const familia = (modelo) => FAMILIAS.find((f) => modelo?.includes(f)) ?? 'outro';
const curto = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

const VERBOS = { Read: 'lendo', Grep: 'buscando', Glob: 'buscando', Edit: 'escrevendo', Write: 'escrevendo', NotebookEdit: 'escrevendo', Bash: 'rodando', WebFetch: 'pesquisando', WebSearch: 'pesquisando', Agent: 'delegando', Task: 'delegando' };
/** A ferramenta em palavra de gente, e em quê. */
export function atividade(nome, entrada) {
  const e = entrada ?? {}, alvo = e.file_path ? path.basename(e.file_path) : e.pattern ?? e.description ?? e.query ?? e.url ?? '';
  return { fazendo: VERBOS[nome] ?? 'usando ' + (nome.startsWith('mcp__') ? nome.split('__')[1] : nome), alvo: curto(alvo, 60) };
}

export const novaLeitura = () => ({ lido: 0, resto: Buffer.alloc(0), respostas: new Map(), fazendo: '', alvo: '', inicio: 0, ultimo: 0, tarefa: '' });
const textoDe = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((x) => x.type === 'text').map((x) => x.text).join(' ') : '');

/** Uma linha da conversa entra na leitura. `principal`: é a conversa do terminal, e subagente gravado nela (formato antigo) não conta duas vezes. */
export function somarLinha(l, linha, principal = false) {
  if (!linha) return;
  let d; try { d = JSON.parse(linha); } catch { return; }
  if (principal && d.isSidechain) return;
  const q = Date.parse(d.timestamp); if (q) { l.inicio ||= q; l.ultimo = Math.max(l.ultimo, q); }
  const m = d.message; if (!m) return;
  if (d.type === 'user' && !l.tarefa) l.tarefa = curto(textoDe(m.content), 120);
  if (d.type !== 'assistant') return;
  // A mesma resposta sai em várias linhas: o código dela é a chave, e a última linha vale.
  const r = respostaDaLinha(linha); if (r) l.respostas.set(r[0], r[1]);
  const blocos = Array.isArray(m.content) ? m.content : [], f = blocos.findLast((c) => c.type === 'tool_use');
  if (f) Object.assign(l, atividade(f.name, f.input));
  else if (blocos.some((c) => c.type === 'text' && c.text?.trim())) Object.assign(l, { fazendo: 'respondendo', alvo: '' });
}

/** Lê o que o arquivo cresceu, até um pedaço. Devolve se alcançou o fim. */
export function crescer(l, arquivo, principal = false) {
  let tamanho; try { tamanho = statSync(arquivo).size; } catch { return false; }
  if (tamanho < l.lido) Object.assign(l, novaLeitura());
  if (tamanho === l.lido) return true;
  const n = Math.min(PEDACO, tamanho - l.lido), b = Buffer.alloc(n), fd = openSync(arquivo, 'r');
  try { readSync(fd, b, 0, n, l.lido); } finally { closeSync(fd); }
  l.lido += n;
  // O corte pode cair no meio de uma letra acentuada: o resto fica em bytes até a linha fechar.
  const tudo = Buffer.concat([l.resto, b]), fim = tudo.lastIndexOf(10);
  if (fim < 0) { l.resto = tudo; return l.lido === tamanho; }
  l.resto = Buffer.from(tudo.subarray(fim + 1));
  for (const linha of tudo.toString('utf8', 0, fim).split('\n')) somarLinha(l, linha, principal);
  return l.lido === tamanho;
}

/** O que se mostra de uma leitura. `hora`: o peso da última hora por família, para a faixa do topo. */
export function resumo(l, agora, hora = new Map()) {
  let tokens = 0, peso = 0, modelo = '';
  for (const r of l.respostas.values()) {
    const p = pesoDe(r), x = p.guardar + p.reler + p.escrever;
    tokens += r[2] + r[3] + r[4]; peso += x; modelo = r[1];
    if (agora - r[0] <= HORA) hora.set(familia(r[1]), (hora.get(familia(r[1])) ?? 0) + x);
  }
  return { tokens, peso, modelo: modelo ? nomeDoModelo(modelo) : null, familia: familia(modelo), fazendo: l.fazendo, alvo: l.alvo, inicio: l.inicio, ultimo: l.ultimo };
}

const ID = /^agent-[\w-]+$/;
const pastaDe = (conversa) => conversa.replace(/\.jsonl$/, '') + path.sep + 'subagents';
const fichaDe = (arquivo) => { try { return JSON.parse(readFileSync(arquivo.replace(/\.jsonl$/, '.meta.json'), 'utf8')); } catch { return {}; } };

export class Agentes {
  #conversas = new Map(); #leituras = new Map(); #fichas = new Map();
  #leitura(arquivo) { let l = this.#leituras.get(arquivo); if (!l) this.#leituras.set(arquivo, l = novaLeitura()); return l; }
  #arquivo(conversa) {
    // Achar o arquivo varre todas as pastas de conversa: guarda-se o que achou, e conversa recém-aberta ainda pode não ter arquivo.
    let a = this.#conversas.get(conversa); if (!a && (a = arquivoDaConversa(conversa))) this.#conversas.set(conversa, a); return a;
  }
  /** `terminais`: [{ id, conversa }], só os do Claude. Devolve um tronco por terminal e a faixa da última hora. */
  ler(terminais, agora = Date.now()) {
    const hora = new Map(), usados = new Set(), saida = [];
    for (const t of terminais) {
      const arquivo = t.conversa && this.#arquivo(t.conversa); if (!arquivo) continue;
      usados.add(arquivo);
      const l = this.#leitura(arquivo), inteiro = crescer(l, arquivo, true), subagentes = [];
      let nomes = []; try { nomes = readdirSync(pastaDe(arquivo)); } catch { /* ainda não abriu nenhum */ }
      for (const n of nomes) {
        if (!n.endsWith('.jsonl') || !ID.test(n.slice(0, -6))) continue;
        const a = path.join(pastaDe(arquivo), n);
        let mexido = 0; try { mexido = statSync(a).mtimeMs; } catch { continue; }
        if (agora - mexido > VELHO && !this.#leituras.has(a)) continue;
        usados.add(a);
        const s = this.#leitura(a); crescer(s, a);
        // A ficha de quem terminou não muda mais.
        let f = this.#fichas.get(a); if (!f?.finished) this.#fichas.set(a, f = fichaDe(a));
        const r = resumo(s, agora, hora), ultimo = r.ultimo || mexido;
        if (agora - ultimo > VELHO) continue;
        subagentes.push({ ...r, ultimo, inicio: r.inicio || mexido, id: n.slice(0, -6), tarefa: curto(f.description, 120) || s.tarefa, tipo: f.agentType ?? '', terminou: !!f.finished, mudo: !f.finished && agora - ultimo > MUDO,
          ...(!r.modelo && f.model && { modelo: nomeDoModelo(f.model), familia: familia(f.model) }) });
      }
      const r = resumo(l, agora, hora);
      saida.push({ id: t.id, tokens: r.tokens, peso: r.peso, fazendo: r.fazendo, alvo: r.alvo, contando: !inteiro, subagentes: subagentes.sort((x, y) => x.inicio - y.inicio) });
    }
    for (const a of this.#leituras.keys()) if (!usados.has(a)) { this.#leituras.delete(a); this.#fichas.delete(a); }
    return { terminais: saida, hora: [...hora].map(([f, peso]) => ({ familia: f, peso })).sort((a, b) => b.peso - a.peso) };
  }
  /** As últimas falas de um subagente, para ler: o pedido que ele recebeu, o que disse e as ferramentas que usou. */
  falas(conversa, id, quantas = 40) {
    const arquivo = conversa && this.#arquivo(conversa); if (!arquivo || !ID.test(id)) return [];
    const a = path.join(pastaDe(arquivo), id + '.jsonl'), l = novaLeitura(), saida = [];
    let tamanho; try { tamanho = statSync(a).size; } catch { return []; }
    const ler = (de, n) => { const b = Buffer.alloc(n), fd = openSync(a, 'r'); try { return b.toString('utf8', 0, readSync(fd, b, 0, n, de)); } finally { closeSync(fd); } };
    for (const linha of ler(0, Math.min(tamanho, 256 * 1024)).split('\n')) { somarLinha(l, linha); if (l.tarefa) break; }
    for (const linha of ler(Math.max(0, tamanho - 1024 * 1024), Math.min(tamanho, 1024 * 1024)).split('\n')) {
      let d; try { d = JSON.parse(linha); } catch { continue; }
      if (d.type !== 'assistant' || !Array.isArray(d.message?.content)) continue;
      for (const c of d.message.content) {
        if (c.type === 'text' && c.text?.trim()) saida.push({ quem: 'agente', texto: curto(c.text, 1200) });
        else if (c.type === 'tool_use') { const v = atividade(c.name, c.input); saida.push({ quem: 'ferramenta', texto: v.fazendo + (v.alvo ? ' ' + v.alvo : '') }); }
      }
    }
    return [...(l.tarefa ? [{ quem: 'pedido', texto: l.tarefa }] : []), ...saida.slice(-quantas)];
  }
}
