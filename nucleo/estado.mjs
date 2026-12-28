// O estado de um terminal, a partir dos ganchos do Claude Code. Função pura: o teste cobre sem abrir processo.
//
// iniciando   abriu, o Claude ainda não respondeu
// pronto      parado, sem nada novo
// trabalhando no meio de uma resposta
// espera      parou por sua causa: permissão ou pergunta
// terminou    acabou a resposta e você ainda não viu
// erro        a resposta morreu (limite, rede)
// dormindo    o processo acabou, mas a conversa pode ser retomada
import { falasDa, semFala } from './fala.mjs';
import { semFalado } from './marcas.mjs';

const curto = (s, n = 140) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

export function resumoDaFerramenta(nome, entrada = {}) {
  if (nome === 'AskUserQuestion') return curto(entrada.questions?.[0]?.question || 'Tem uma pergunta para você');
  const alvo = entrada.command ?? entrada.file_path ?? entrada.url ?? entrada.description ?? '';
  return curto(alvo ? `${nome}: ${alvo}` : nome);
}

/** Devolve só o que muda no terminal. `agora` entra por fora para o teste ser exato. */
export function aplicarGancho(t, ev, agora = Date.now()) {
  const muda = (estado, motivo = '', extra = {}) => ({ estado, motivo, desde: estado === t.estado ? t.desde : agora, ultimoGancho: agora, espera: null, ...extra });
  const nada = { ultimoGancho: agora };
  switch (ev.hook_event_name) {
    case 'SessionStart': return muda('pronto', '', ev.session_id ? { conversa: ev.session_id } : {});
    case 'UserPromptSubmit': return muda('trabalhando', '', { pedido: curto(semFalado(ev.prompt)), conversa: ev.session_id ?? t.conversa });
    case 'PreToolUse':
      if (ev.tool_name === 'AskUserQuestion') return muda('espera', resumoDaFerramenta(ev.tool_name, ev.tool_input), { espera: ev.tool_name });
      // Ferramentas em paralelo: outra começando não quer dizer que a permissão pendente foi respondida.
      if (t.estado === 'espera') return nada;
      return muda('trabalhando');
    case 'PermissionRequest': return muda('espera', resumoDaFerramenta(ev.tool_name, ev.tool_input), { espera: ev.tool_name });
    case 'PostToolUse':
    case 'PostToolUseFailure':
      if (t.estado === 'espera' && t.espera && t.espera !== ev.tool_name) return nada;
      return muda('trabalhando');
    case 'Stop': return muda('terminou', curto(semFala(ev.last_assistant_message)), falasDa(ev.last_assistant_message));
    case 'StopFailure': return muda('erro', curto(ev.error_details || ev.error || 'A resposta foi interrompida por um erro'));
    default: return nada;
  }
}

/** Claude puro não tem ganchos da FAY: o estado sai do `claude agents --json`, com até 4 s de atraso. */
export function estadoPuro(t, status, agora = Date.now()) {
  const novo = status === 'busy' ? 'trabalhando' : status === 'waiting' ? 'espera' : status === 'idle' ? (t.estado === 'trabalhando' ? 'terminou' : t.estado === 'terminou' ? 'terminou' : 'pronto') : t.estado;
  return novo === t.estado ? null : { estado: novo, motivo: novo === 'espera' ? 'Espera uma resposta sua na tela' : '', desde: agora };
}

/**
 * Interromper com Esc não dispara gancho, e o terminal ficaria "trabalhando" para sempre. O `claude agents --json`
 * diz se está parado; a folga de 6 s evita brigar com um gancho que acabou de chegar.
 */
export function conferirParado(t, status, agora = Date.now()) {
  if (status !== 'idle' || agora - (t.ultimoGancho || 0) < 6000) return null;
  if (t.estado !== 'trabalhando' && t.estado !== 'espera') return null;
  return { estado: 'pronto', motivo: '', espera: null, desde: agora };
}
