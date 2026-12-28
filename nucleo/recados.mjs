// Quando é seguro digitar pelo dono num terminal. Errar aqui aprova uma permissão com um Enter fora de hora.
export const LIVRE = new Set(['pronto', 'terminou']);
/** `semFerramenta`: o Claude trabalha, mas nenhuma ferramenta está em curso. Ele lê o que chega no meio na próxima pausa. */
export const podeEntregar = (d, { rascunho, forcar, semFerramenta = false }) => (LIVRE.has(d.estado) || (d.estado === 'trabalhando' && semFerramenta)) && (!rascunho || !!forcar);

/**
 * As ferramentas em curso, pelos ganchos. O Claude espera o gancho de "vou usar" terminar antes de abrir a permissão: com
 * a lista vazia não há permissão na tela, nem dá para uma abrir sem a FAY saber antes. Ferramenta negada ou interrompida
 * não avisa que acabou e fica na lista até a vez acabar: na dúvida, o recado espera.
 */
export function emCurso(antes, ev) {
  // Subagente em segundo plano atravessa as vezes: a ferramenta dele só sai da lista quando ele mesmo avisa.
  const s = new Set(antes), id = (ev.agent_id ? 'sub:' : '') + (ev.tool_use_id ?? ev.tool_name);
  if (['SessionStart', 'UserPromptSubmit', 'Stop', 'StopFailure'].includes(ev.hook_event_name)) for (const x of s) if (!x.startsWith('sub:')) s.delete(x);
  if (ev.hook_event_name === 'PreToolUse') s.add(id);
  if (ev.hook_event_name === 'PostToolUse' || ev.hook_event_name === 'PostToolUseFailure') s.delete(id);
  return s;
}

/** Texto do dono como um colar só: sem caractere de controle, que o terminal leria como tecla. */
export const limparTexto = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '').trim().slice(0, 20000);
export const comoColar = (texto, emBloco) => (emBloco ? `\x1b[200~${texto}\x1b[201~` : texto.replaceAll('\n', ' '));

/**
 * O recado ainda está escrito no campo do Claude? Recém-aberto, ele engole o Enter que chega colado num texto de duas
 * linhas, e o recado se perdia calado (22/12/2026). Só vale com o começo do recado depois do "❯": uma permissão também
 * tem "❯", e ali um Enter a mais responderia por ele.
 */
export function ficouNoCampo(linhas, texto) {
  const junto = (s) => s.replace(/\s+/g, ''), campo = linhas.findLast((l) => /^\s*❯/.test(l)), dito = junto(campo ?? '').slice(1), tudo = junto(texto), n = Math.min(24, dito.length, tudo.length);
  // Recado de uma ou duas letras só vale igual: "1" não pode casar com "❯ 1. Yes". A linha pode quebrar antes dos 24.
  return dito.startsWith('[Pastedtext') || (dito.length > 0 && dito === tudo) || (n >= 4 && dito.slice(0, n) === tudo.slice(0, n));
}

/**
 * O que ele fez com um recado já escrito no campo, que esperava a hora do Enter: `enviou` (ou apagou), e o que vier depois é outro
 * texto dele; `escreveu` atrás dele, e a hora do Enter passa a ser dele. Sem isto, o Enter atrasado mandava o rascunho pela metade
 * (vistoria de 25/12/2026). Resposta do próprio terminal (posição, cor, foco, mouse) começa com ESC e não é tecla.
 */
export function mexeuNoCampo(antes, d) {
  if (antes === 'enviou') return antes;
  if (/^\x1b(?!\[200~|(\[|O)[AB]$)/.test(d)) return antes;
  return /[\r\x03\x15]$/.test(d) ? 'enviou' : 'escreveu';
}

/** Os números dos recados já recebidos. Sem resposta, o celular manda de novo, e o mesmo pedido entrava duas vezes. */
export function criarVistos(guardados = [], teto = 400) {
  const s = new Set(guardados);
  return { tem: (n) => s.has(n), por(n) { s.add(n); for (const x of s) { if (s.size <= teto) break; s.delete(x); } return [...s]; } };
}

/** Há texto por enviar no campo do Claude? Pelas teclas, porque a tela não diz. Na dúvida, sim. */
export function haRascunho(antes, d) {
  if (d.startsWith('\x1b[200~')) return true;
  if (/^\x1b(\[|O)[AB]$/.test(d)) return true; // seta para cima traz um pedido antigo
  if (d.startsWith('\x1b')) return antes;
  if (/[\r\x03\x15]$/.test(d)) return false;
  return /[^\x00-\x1f\x7f]/.test(d) || antes;
}
