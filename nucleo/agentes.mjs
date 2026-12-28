// Uma ficha por agente de terminal: como abrir, como retomar e como saber em que pé ele está. Agente novo é ficha nova.
//   avisa    ele conta quando termina ou espera; sem isso a FAY escreve e não aperta Enter
//   retoma   a conversa pode ser reaberta pelo número, e por isso o terminal dorme em vez de sumir
//   ultimas  o fim da conversa, [{ quem, texto }], para outro agente revisar ou continuar
//   ler      traduz o que ele manda (rota /<id>/agente) no que muda no terminal; pura
// O Claude tem os ganchos dele (estado.mjs) e a linha de comando montada no núcleo.
// O dono acrescenta outros sem código em ~/.config/fay/meus-agentes.json: [{ "id": "x", "nome": "X", "comando": "x", "args": [], "soNoComputador": true }]
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASA, PASTA_CONFIG, lerJson } from './caminhos.mjs';
import { fimDaConversa } from './conversas.mjs';
import { falasDa, semFala } from './fala.mjs';
import { falaDaLinha } from './indice.mjs';
import { TIPO as CONVIDADO, argumentosDoClaude, comTeto } from './convidado.mjs';
import { FALADO } from './marcas.mjs';

// Aberta pelo menu, a FAY não herda o PATH do terminal, e estes se instalam fora do comum.
const achar = (nome, ...onde) => onde.map((p) => path.join(CASA, p, nome)).find(existsSync) || nome;
const aspas = (s) => "'" + s.replaceAll("'", "'\\''") + "'";
const curto = (s, n = 140) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const PLUGIN = fileURLToPath(new URL('./plugin_opencode.mjs', import.meta.url));

/** O estado novo, sem mexer em quem já está nele: "terminou" não pode voltar a "pronto" sozinho antes de o dono ver. */
export function mudarPara(t, estado, motivo = '', agora = Date.now()) {
  return estado === t.estado && motivo === t.motivo ? {} : { estado, motivo, desde: estado === t.estado ? t.desde : agora, espera: estado === 'espera' ? 'agente' : null };
}
const terminou = (t, texto, agora) => (t.estado === 'trabalhando' || t.estado === 'espera' ? { ...mudarPara(t, 'terminou', curto(semFala(texto)), agora), ...falasDa(texto) } : t.estado === 'iniciando' || t.estado === 'erro' ? mudarPara(t, 'pronto', '', agora) : {});

/** O que se disse no Antigravity, do registro que ele mesmo escreve. O pedido vem embrulhado, com data e afins em volta. */
export function falasDoAgy(conversa) {
  if (!/^[0-9a-f-]{36}$/.test(conversa ?? '')) return [];
  try {
    return readFileSync(path.join(process.env.FAY_PASTA_AGY || path.join(CASA, '.gemini/antigravity-cli'), 'brain', conversa, '.system_generated/logs/transcript.jsonl'), 'utf8').trimEnd().split('\n').flatMap((x) => {
      let d; try { d = JSON.parse(x); } catch { return []; }
      if (d.type === 'USER_INPUT') return [{ quem: 'dono', texto: String(d.content ?? '').match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/)?.[1] ?? String(d.content ?? '') }];
      return d.source === 'MODEL' && d.type === 'PLANNER_RESPONSE' && d.content ? [{ quem: 'agente', texto: d.content }] : [];
    });
  } catch { return []; } // sem o registro, avisa que terminou e não diz o quê
}
const ultimaDoAgy = (conversa) => { const u = falasDoAgy(conversa).at(-1); return u?.quem === 'agente' ? u.texto : ''; };

const agy = {
  id: 'agy', nome: 'Antigravity', avisa: true, retoma: true, dica: '',
  ultimas: (t) => falasDoAgy(t.dados.conversa).slice(-30),
  programa: () => process.env.FAY_AGY || achar('agy', '.local/bin'),
  // A linha de estado vai por --settings, só nesta sessão: ~/.gemini não é tocado.
  args: ({ id, soquete, conversa, pedido }) => ['--settings', JSON.stringify({ statusLine: { type: 'command', command: `curl -s -m 2 -o /dev/null --unix-socket ${aspas(soquete)} -H 'content-type: application/json' --data-binary @- http://fay/${id}/agente || true` } }),
    ...(conversa ? ['--conversation', conversa] : []), ...(pedido ? ['-i', pedido] : [])],
  /** Com "confia nesta pasta?" aberta ele fica em "initializing" e nunca diz "idle" (medido em 22/12/2026): nada é digitado ali. */
  ler: (t, d, agora = Date.now(), ultima = ultimaDoAgy) => {
    const cheio = d.context_window?.used_percentage;
    const base = { ...(d.conversation_id && { conversa: d.conversation_id }), ...(d.conversation_title && !t.nomeado && { titulo: curto(d.conversation_title, 120) }), modelo: d.model?.display_name ?? null, cheio: Number.isFinite(cheio) ? Math.round(cheio) : null };
    if (d.tool_confirmation_pending) return { ...base, ...mudarPara(t, 'espera', 'Permissão: responda na tela', agora) };
    if (d.agent_state === 'idle') return { ...base, ...terminou(t, t.estado === 'trabalhando' || t.estado === 'espera' ? ultima(d.conversation_id) : '', agora) };
    if (d.agent_state === 'error') return { ...base, ...mudarPara(t, 'erro', 'O Antigravity parou com erro', agora) };
    if (['working', 'tool_use', 'reviewing'].includes(d.agent_state)) return { ...base, ...mudarPara(t, 'trabalhando', '', agora) };
    return base;
  },
};

const opencode = {
  id: 'opencode', nome: 'opencode', avisa: true, retoma: true, dica: 'Os modelos grátis podem guardar e treinar com o que você envia. Projeto particular pede modelo local ou pago.',
  // O plugin manda junto com o "terminou"; fica só na memória do núcleo.
  ultimas: (t) => t.ultimas ?? [],
  programa: () => process.env.FAY_OPENCODE || achar('opencode', '.opencode/bin', '.local/bin'),
  args: ({ conversa, pedido }) => [...(conversa ? ['--session', conversa] : []), ...(pedido ? ['--prompt', pedido] : [])],
  // O plugin entra por variável, só neste processo; soma com os do dono em vez de trocar.
  env: ({ id, soquete }, env) => {
    let c = {}; try { c = JSON.parse(env.OPENCODE_CONFIG_CONTENT || '{}'); } catch { /* a do dono está quebrada: o opencode é que reclama */ }
    return { OPENCODE_CONFIG_CONTENT: JSON.stringify({ ...c, plugin: [...(c.plugin ?? []), 'file://' + PLUGIN] }), FAY_GANCHO: soquete, FAY_TERMINAL: id };
  },
  ler: (t, d, agora = Date.now()) => {
    const base = d.conversa ? { conversa: d.conversa } : {};
    switch (d.que) {
      case 'abriu': return t.estado === 'iniciando' ? mudarPara(t, 'pronto', '', agora) : {};
      case 'trabalhando': return { ...base, ...(t.estado === 'espera' ? {} : mudarPara(t, 'trabalhando', '', agora)) };
      case 'espera': return { ...base, ...mudarPara(t, 'espera', curto(d.texto) || 'Espera uma resposta sua na tela', agora) };
      case 'respondida': return { ...base, ...mudarPara(t, 'trabalhando', '', agora) };
      case 'terminou': return { ...base, ...(d.titulo && !t.nomeado && { titulo: curto(d.titulo, 120) }), ...(d.modelo && { modelo: d.modelo }), ...(t.estado === 'erro' ? {} : terminou(t, d.texto, agora)) };
      case 'erro': return { ...base, ...mudarPara(t, 'erro', curto(d.texto) || 'O opencode parou com erro', agora) };
      default: return base;
    }
  },
};

/**
 * Um modelo por tipo de subagente, e o teto é o Opus: sem model ele herdava o da sessão, e sessão em Fable (o dobro do
 * Opus, 40 vezes o Haiku) pagava Fable em tudo. Fable só com o sim do dono (22/12/2026). É instrução, e não a variável
 * CLAUDE_CODE_SUBAGENT_MODEL, porque ela trocaria todos. Prova: tools/provar-subagentes.mjs.
 */
export const SUBAGENTES = `Subagentes, por economia: todo subagente leva model, nunca fica sem. "haiku" quando é só listar, contar ou copiar, sem interpretar nada. "sonnet" quando se busca ou se lê e se traz o dado, sem julgar: achar arquivo ou uso no código, ler página. "opus" em todo o resto: revisão, diagnóstico de defeito, plano, segurança e escrita de código, mesmo que você rode em Fable. Na dúvida, "opus". "fable" custa o dobro do Opus e nunca vai às cegas: só depois de o dono dizer sim, e a pergunta diz qual é a tarefa e por que o Opus não basta. Vale igual antes de sugerir que ele troque o modelo desta sessão para Fable. Se ele mesmo pediu Fable, isso já é o sim. Pedido do dono sobre modelo vale mais que isto.`;
const claude = { id: 'claude', nome: 'Claude', avisa: true, retoma: true, dica: '', programa: () => process.env.FAY_CLAUDE || 'claude',
  ultimas: (t) => fimDaConversa(t.dados.conversa).map(falaDaLinha).filter(Boolean).slice(-30).map((f) => ({ quem: f.quem === 'dono' ? 'dono' : 'agente', texto: semFala(f.texto) + (f.falado ? ' ' + FALADO : '') })) }; // outro agente que continue a tarefa precisa saber que aquele "pode" foi falado
const shell = { id: 'shell', nome: 'Terminal comum', avisa: false, retoma: false, dica: '', programa: () => process.env.SHELL || '/bin/bash', args: () => [] };

function doDono() {
  const l = lerJson(path.join(PASTA_CONFIG, 'meus-agentes.json'), []);
  return (Array.isArray(l) ? l : []).filter((a) => /^[a-z0-9-]{1,30}$/.test(a?.id) && typeof a.comando === 'string' && a.comando && !['claude', 'agy', 'opencode', 'shell', 'puro', CONVIDADO].includes(a.id)).map((a) => ({
    id: a.id, nome: curto(a.nome || a.id, 40), avisa: false, retoma: false, soNoComputador: a.soNoComputador === true, dica: 'A FAY abre, mostra e escreve o que você fala, mas não sabe quando ele termina.',
    programa: () => (a.comando.startsWith('~/') ? path.join(CASA, a.comando.slice(2)) : a.comando), args: () => (Array.isArray(a.args) ? a.args.map(String) : []),
  }));
}
export const fichas = () => [claude, agy, opencode, ...doDono(), shell];
/** O Claude de outra pessoa, dentro da caixa (convidado.mjs). Fora de `fichas()`: não se escolhe numa lista, só se abre por `abrirConvidado`.
 *  Tipo próprio, e não uma marca no `claude`: código que não o conhece o ignora, em vez de abri-lo solto. */
const convidado = { id: CONVIDADO, nome: 'Claude do convidado', avisa: true, retoma: true, soNoComputador: true, dica: '', programa: () => comTeto()[0], env: () => (comTeto().length > 1 ? { XDG_RUNTIME_DIR: comTeto.pasta } : {}),
  args: ({ dados, viva, pedido }) => [...comTeto().slice(1), ...argumentosDoClaude(dados, viva, process.env.FAY_CLAUDE || 'claude', pedido)] };
export const ficha = (id) => (id === CONVIDADO ? convidado : fichas().find((f) => f.id === id));
/** Shell não abre de longe, nem o que o dono marcou com "soNoComputador": o Termux por SSH é um shell com outro nome. */
export const abreDeLonge = (id) => { const f = ficha(id); return !!f && f.id !== 'shell' && !f.soNoComputador; };
