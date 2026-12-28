// O anel no canto da tela (app/main.cjs, web/anel.html). A janela da FAY mede o som e manda só números e a legenda.
import { pedir } from './nucleo'

export type ModoDoAnel = 'fala' | 'ouve' | 'pensa' | 'treina'
let ligado = true, relogio: ReturnType<typeof setInterval> | null = null
export const usarAnel = (sim: boolean) => { ligado = sim; if (!sim) mandar() }
export const anelLigado = () => ligado
const token = (n: string, reserva: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || reserva

export const coresDoAnel = () => { const accent = token('--accent', '#ff4fb8'); return { accent, lilas: token('--lilas', accent), ground: token('--ground', '#08040f'), ink: token('--ink', '#ffffff'), dora: document.documentElement.dataset.quem === 'dora' } }

type Pedido = { modo: ModoDoAnel; quem: string; texto?: string; dono?: string; prazo?: number; progresso?: number; ativo?: boolean }
let ultimo: Pedido | null = null, fonte: AnalyserNode | null = null, emCena = false, fundo: Pedido | null = null
/** 36 faixas de uns 150 a 2.700 Hz: é onde a voz mora. */
const faixasDe = (an: AnalyserNode) => { const f = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(f); return Array.from({ length: 36 }, (_, i) => f[6 + i * 3] / 255) }
/** O som de agora, dela ou do microfone; vazio quando ninguém fala nem ouve. */
export const faixasDeAgora = () => (fonte ? faixasDe(fonte) : [])
/** Com o anel no centro da conversa, o do canto só aparece quando a FAY está atrás de outra janela: dois iguais sobram. */
export function anelEmCena(sim: boolean) { emCena = sim; if (ultimo ? !ultimo.prazo : fundo) mandar() }
for (const q of ['focus', 'blur']) window.addEventListener(q, () => { if (emCena && ultimo && !ultimo.prazo) mandar() })

/** O que o anel mostra quando ninguém fala nem ouve: o treino da voz. A fala passa por cima e, calada, devolve o lugar. */
export function anelDeFundo(m: Pedido | null) { if (JSON.stringify(m) === JSON.stringify(fundo)) return; fundo = m; if (!ultimo) mandar() }
/** Mostra, troca ou (com null) tira o anel. */
export function anel(m: Pedido | null, an?: AnalyserNode | null) { ultimo = m; fonte = (m && an) || null; mandar() }
/** Por intervalo, e não por quadro: com a FAY escondida não há quadros. */
function mandar() {
  const m = ultimo ?? fundo, an = ultimo ? fonte : null
  if (relogio) clearInterval(relogio)
  relogio = null
  if (!m || (m === ultimo ? !ligado || (emCena && document.hasFocus()) : false)) return void pedir('anel', null).catch(() => {})
  const cores = coresDoAnel()
  // A cor do projeto pode vir como var(): o anel é outra janela e não conhece os tokens desta.
  const dono = m.dono?.replace(/^var\((--[\w-]+)\)$/, (_, n) => token(n, cores.accent))
  pedir('anel', { ...m, quem: cores.dora ? m.quem.replace(/^Fay\b/, 'Dora') : m.quem, dono, texto: m.texto ?? '', cores }).catch(() => {})
  if (an) relogio = setInterval(() => { pedir('anelNivel', faixasDe(an)).catch(() => {}) }, 33)
}
