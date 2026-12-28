// O relógio de cada cota: quanto da janela já passou, quanto falta e onde o ritmo de agora vai dar. Puro, para testar sem tela.
import type { Cota } from './nucleo'

const MIN = 60e3, HORA = 60 * MIN, DIA = 24 * HORA
/** O agente só informa quando a janela renova; o começo sai da duração dela. Janela de nome desconhecido fica sem relógio. */
const JANELAS: Record<string, { total: number; partes: number }> = { '5 horas': { total: 5 * HORA, partes: 5 }, Semana: { total: 7 * DIA, partes: 7 } }
export type Relogio = { total: number; partes: number; passou: number; falta: number; fracao: number }

/** Passou da hora de renovar com a tela aberta: o número velho já não vale, mesmo antes de o núcleo ler de novo. */
export const viva = (c: Cota, agora: number): Cota => (c.volta && c.volta <= agora ? { ...c, usado: null } : c)
export function relogio(c: Cota, agora: number): Relogio | null {
  const j = JANELAS[c.nome]
  if (!j || !c.volta || c.volta <= agora) return null
  // Minuto cheio para cima: sem isto a tela dizia passou 2h59 e falta 2h00, e a soma não dava 5.
  const falta = Math.min(j.total, Math.ceil((c.volta - agora) / MIN) * MIN), passou = j.total - falta
  return { ...j, passou, falta, fracao: passou / j.total }
}
/** "3 h 10 min", "2 dias e 4 h"; curto, para a lateral: "3h10", "2d 4h". */
export function tempo(ms: number, curto = false) {
  const m = Math.floor(ms / MIN), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), r = m % 60
  if (d) return curto ? `${d}d ${h}h` : `${d} ${d === 1 ? 'dia' : 'dias'}${h ? ` e ${h} h` : ''}`
  if (h) return curto ? `${h}h${String(r).padStart(2, '0')}` : `${h} h${r ? ` ${r} min` : ''}`
  return m ? `${m}${curto ? '' : ' '}min` : curto ? '<1min' : 'menos de 1 min'
}
export function quando(ms: number, agora = Date.now()) {
  const d = new Date(ms), hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return d.toDateString() === new Date(agora).toDateString() ? 'às ' + hora : d.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric' }).replace('.', '') + ', ' + hora
}
/** Uma conta reta sobre a média da janela. No primeiro décimo dela qualquer pedido parece disparada, e aí não se arrisca. */
export function ritmo(c: Cota, lido: number | null, agora: number): { aperta: boolean; diz: string } | null {
  const j = JANELAS[c.nome]
  if (!j || !c.volta || c.volta <= agora || !c.usado) return null
  if (c.usado >= 100) return { aperta: true, diz: 'A cota acabou.' }
  // O gasto é o da última leitura: dividir pelo tempo de agora faria o ritmo parecer menor com a FAY parada.
  const comeco = c.volta - j.total, passou = Math.min(lido ?? agora, agora) - comeco
  if (passou < j.total / 10) return null
  const fim = comeco + (passou * 100) / c.usado
  if (fim >= c.volta) return { aperta: false, diz: `Nesse ritmo, renova com uns ${Math.min(99, Math.round((c.usado * j.total) / passou))}% usados.` }
  return { aperta: true, diz: fim <= agora ? 'Nesse ritmo, já pode ter acabado.' : `Nesse ritmo, acaba ${quando(fim, agora)}, ${tempo(c.volta - fim)} antes de renovar.` }
}
