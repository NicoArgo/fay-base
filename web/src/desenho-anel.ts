import { TROCA } from './descanso'
import { COVIL, GATO } from './gato'
import { ESPADA, PAUS } from './icones'

/** O desenho do anel, um só para o canto da tela (anel-tela.ts) e para o centro da conversa (AnelVivo.tsx). */
export type ModoDoDesenho = 'fala' | 'ouve' | 'pensa' | 'pausa' | 'treina'
/** No treino: quanto já foi (0 a 1) enche as barras no sentido do relógio e a espada de baixo para cima; `ativo` é a placa trabalhando. */
export type Andamento = { progresso: number; ativo: boolean }
export type Cores = { accent: string; lilas: string; ground: string; ink: string; /** o naipe do meio é o dela, e não a espada */ dora?: boolean }
const LADO = 336, N = 72

const rgb = (cor: string) => { const h = /^#([\da-f]{6})$/i.exec(cor)?.[1]; return h ? [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) : null }
/** De uma cor à outra. Cor que não vem em #rrggbb troca de uma vez, no meio do caminho. */
export function misturar(de: string, para: string, q: number) {
  const x = rgb(de), y = rgb(para)
  return q <= 0 ? de : q >= 1 ? para : x && y ? `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * q)).join(',')})` : q < 0.5 ? de : para
}

/** Devolve quem desenha um quadro e diz o nível de som que ficou à vista. `respira`: em silêncio ela pulsa devagar, para se ver que está ali. */
export function criarAnel(tela: HTMLCanvasElement, respira = false) {
  const c = tela.getContext('2d')!, espada = new Path2D(ESPADA), paus = new Path2D(PAUS), gato = new Path2D(GATO), calmo = matchMedia('(prefers-reduced-motion: reduce)')
  let nivel = 0, vez = -1, antes = 0 // vez: 0 é ela, com a espada; 1 é o dono, com o gato do Covil
  return (ms: number, modo: ModoDoDesenho, faixas: number[], cores: Cores, andamento: Andamento = { progresso: 0, ativo: false }) => {
    const mexe = calmo.matches ? 0 : 1, k = tela.width / LADO, media = faixas.length ? faixas.reduce((a, b) => a + b, 0) / faixas.length : 0
    // O microfone capta mais baixo que a voz pronta: sobe o ganho para o anel responder igual.
    const treina = modo === 'treina', feito = Math.max(0, Math.min(1, andamento.progresso)), vivo = treina && andamento.ativo ? mexe : 0
    const alvo = modo === 'pausa' || modo === 'pensa' || treina ? 0 : Math.min(1, modo === 'ouve' ? media * 1.7 : media)
    nivel += (alvo - nivel) * 0.35
    const visto = Math.max(nivel, (respira || vivo) && modo !== 'pausa' ? 0.12 * (0.5 + 0.5 * Math.sin(ms / 700)) * mexe : 0)
    const rumo = modo === 'ouve' ? 1 : 0, passo = (ms - antes) / TROCA; antes = ms
    vez = vez < 0 || !mexe ? rumo : rumo ? Math.min(1, vez + passo) : Math.max(0, vez - passo)
    const [a, b] = (modo === 'fala' ? [cores.accent, cores.lilas] : [cores.lilas, cores.accent]).map((cor, i) => misturar(cor, i ? COVIL.clara : COVIL.cor, vez))
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, LADO, LADO)
    c.save(); c.translate(LADO / 2, LADO / 2); const cheio = modo === 'pausa' || (treina && !andamento.ativo) ? 0.45 : 1
    c.globalAlpha = 0.86; c.fillStyle = cores.ground; c.beginPath(); c.arc(0, 0, 96, 0, 7); c.fill(); c.globalAlpha = cheio
    // A sombra do canvas não segue a escala. Um traçado por cor, e não por barra: a sombra é o que custa.
    c.shadowColor = a; c.shadowBlur = (6 + visto * 26) * k
    for (const [par, cor] of [[0, a], [1, b]] as const) {
      c.fillStyle = cor; c.beginPath()
      for (let i = par; i < N; i += 2) {
        const f = i < N / 2 ? i : N - 1 - i
        // Barra já treinada fica alta e a onda passa devagar por todas: de longe se lê quanto falta.
        const v = treina ? (i / N < feito ? 0.42 : 0.04) + 0.16 * (0.5 + 0.5 * Math.sin(i * 0.35 - ms / 420)) * vivo : modo === 'pausa' ? 0 : modo === 'pensa' ? (0.5 + 0.5 * Math.sin(i * 0.35 - ms / 160)) * 0.35 * mexe : (faixas[f] ?? 0) * mexe * (modo === 'ouve' ? 1.4 : 1)
        c.save(); c.rotate((i + 0.5) / N * 2 * Math.PI - Math.PI / 2); c.rect(97, -2, 4 + Math.min(1, v) * 46, 4); c.restore()
      }
      c.fill()
    }
    c.strokeStyle = a; c.lineWidth = 2.5 + visto * 5 * mexe; c.shadowBlur = (14 + visto * 40) * k
    c.beginPath(); c.arc(0, 0, 88, 0, 7); c.stroke()
    const pulso = 1 + visto * 0.16 * mexe
    if (vez < 1) {
      const s = 1.45 * pulso * (1 - vez * 0.2), forca = cheio * (1 - vez)
      c.save(); c.scale(s, s); c.translate(-32, -32); c.shadowBlur = (10 + visto * 30) * k; c.fillStyle = cores.ink; c.globalAlpha = forca
      const naipe = cores.dora ? paus : espada
      if (treina) { c.globalAlpha = forca * 0.28; c.fill(naipe); c.globalAlpha = forca; c.beginPath(); c.rect(0, 64 * (1 - feito), 64, 64); c.clip() }
      c.fill(naipe); c.restore()
    }
    if (vez > 0) {
      c.globalAlpha = cheio * vez; c.shadowBlur = 0
      c.fillStyle = COVIL.cor; c.beginPath(); c.arc(0, 0, 88, 0, 7); c.fill()
      const s = 88 / COVIL.raio * pulso * (0.8 + vez * 0.2)
      c.scale(s, s); c.translate(COVIL.x - COVIL.raio, COVIL.y - COVIL.raio); c.fillStyle = COVIL.traco; c.fill(gato)
    }
    c.restore()
    return nivel
  }
}
