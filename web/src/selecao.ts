// Quem fica escolhido na lista de terminais, e quem fecha. Puro, para o teste cobrir.
import type { TerminalDados } from './nucleo'

/** Clique com Ctrl soma ou tira um. Com Shift vai da âncora até ele, na ordem da tela; com os dois, soma o intervalo ao que já havia. */
export function escolher(antes: string[], ordem: string[], id: string, ancora: string | null, { ctrl, shift }: { ctrl: boolean; shift: boolean }): string[] {
  if (!shift) return antes.includes(id) ? antes.filter((x) => x !== id) : [...antes, id]
  const a = ancora ? ordem.indexOf(ancora) : -1, b = ordem.indexOf(id)
  // Âncora num projeto recolhido, ou já fechada: não há intervalo que se veja.
  const trecho = a < 0 || b < 0 ? [id] : ordem.slice(Math.min(a, b), Math.max(a, b) + 1)
  return ctrl ? [...new Set([...antes, ...trecho])] : trecho
}

/** Parado: dá para fechar sem cortar nada. Terminal comum fica de fora mesmo "pronto": a FAY não sabe se há um servidor rodando nele. */
export const parado = (t: Pick<TerminalDados, 'estado' | 'avisa'>) => t.estado === 'dormindo' || (!!t.avisa && (t.estado === 'pronto' || t.estado === 'terminou'))

/** Fechar que pede segurar: mais de um de uma vez, ou um no meio de uma resposta. O resto é um clique, com Desfazer. */
export const pedeSegurar = (xs: Pick<TerminalDados, 'estado'>[]) => xs.length > 1 || xs.some((x) => x.estado === 'trabalhando')

/** Para onde a tela vai quando o atual fecha: o acordado seguinte que ficou, ou o anterior. */
export function sobra(acordados: string[], atual: string | null, saem: Set<string>): string | null {
  if (!atual || !saem.has(atual)) return atual
  const i = acordados.indexOf(atual)
  return acordados.slice(i + 1).find((x) => !saem.has(x)) ?? acordados.slice(0, Math.max(0, i)).reverse().find((x) => !saem.has(x)) ?? null
}
