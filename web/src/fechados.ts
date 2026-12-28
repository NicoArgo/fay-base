// Os últimos terminais fechados, para reabrir depois que o Desfazer passou. Guarda só o endereço da conversa, que continua no agente.
import type { TerminalDados } from './nucleo'

export type Fechado = { conversa: string; pasta: string; nome: string; titulo?: string; emCasa?: boolean; tipo: string; puro?: boolean; /** antes disto ele ainda está encerrando: vale o Desfazer do aviso */ desde: number }
const CHAVE = 'fay.fechados', MAXIMO = 10, FOLGA = 6000
const ler = (): Fechado[] => { try { const l = JSON.parse(localStorage.getItem(CHAVE) ?? '[]'); return Array.isArray(l) ? l : [] } catch { return [] } }
const gravar = (l: Fechado[]) => localStorage.setItem(CHAVE, JSON.stringify(l.slice(0, MAXIMO)))

/** Só quem tem conversa gravada para retomar. O Claude ganha o número antes do primeiro pedido (os outros, só depois), e por isso precisa de mais: já recebeu um pedido, ou foi retomado e trouxe o título dela. Título dado pelo dono não prova nada. */
export function lembrarFechados(xs: TerminalDados[], nomeDe: (x: TerminalDados) => string, prazo: number, agora = Date.now()): string[] {
  const l = xs.filter((x) => x.conversa && (x.tipo !== 'claude' || x.pedido || (x.titulo && !x.nomeado)) && !x.convidado).map((x) => ({ conversa: x.conversa!, pasta: x.projeto.pasta, nome: `${x.projeto.nome}: ${nomeDe(x)}`.slice(0, 48), titulo: x.titulo, emCasa: x.cwd !== x.projeto.pasta, tipo: x.tipo, puro: x.puro, desde: agora + prazo + FOLGA })), ids = l.map((x) => x.conversa)
  if (l.length) gravar([...l, ...ler().filter((x) => !ids.includes(x.conversa))])
  return ids
}
export const esquecerFechados = (ids: string[]) => gravar(ler().filter((x) => !ids.includes(x.conversa)))
export const ultimoFechado = (abertas: (string | null)[], agora = Date.now()) => ler().find((x) => x.desde <= agora && !abertas.includes(x.conversa)) ?? null
