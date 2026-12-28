import { criarAnel, type Cores } from './desenho-anel'
type Estado = { modo: 'fala' | 'ouve' | 'pensa' | 'treina'; quem: string; texto: string; dono?: string; prazo?: number; progresso?: number; ativo?: boolean; cores: Cores }
declare global { interface Window { anel: { aoEstado(f: (m: Estado | null) => void): void; aoNivel(f: (n: number[]) => void): void } } }

const caixa = document.getElementById('anel')!, legenda = document.getElementById('legenda')!, tela = document.querySelector('canvas')!, c = tela.getContext('2d')!
const pintar = criarAnel(tela)
let e: Estado | null = null, faixas: number[] = [], andando = false, some = 0, quadro = 0

window.anel.aoNivel((n) => { faixas = n })
window.anel.aoEstado((m) => {
  if (!m) { caixa.classList.remove('visivel'); some = performance.now() + 320; faixas = []; return }
  if (e?.modo !== m.modo) faixas = []
  e = m; some = 0
  const cor = m.modo === 'fala' ? m.cores.accent : m.cores.lilas
  for (const [n, v] of [['--cor', cor], ['--ink', m.cores.ink], ['--ground', m.cores.ground]]) legenda.style.setProperty(n, v)
  // A cor do projeto marca borda e ponto, nunca o texto: pode não ter contraste.
  legenda.style.setProperty('--dono', m.dono ?? cor); legenda.classList.toggle('com-dono', !!m.dono)
  const barra = legenda.querySelector('i')!; barra.getAnimations().forEach((a) => a.cancel())
  // No treino a barra de cima é o quanto já foi, parada.
  barra.style.transform = m.modo === 'treina' ? `scaleX(${Math.max(0, Math.min(1, m.progresso ?? 0))})` : ''
  if (m.prazo) barra.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: m.prazo, fill: 'both' })
  legenda.querySelector('b')!.textContent = m.quem; legenda.querySelector('span')!.textContent = m.texto
  caixa.classList.add('visivel')
  if (!andando) { andando = true; requestAnimationFrame(desenhar) }
})

function desenhar(ms: number) {
  if (!e || (some && ms > some)) { c.clearRect(0, 0, tela.width, tela.height); andando = false; return }
  // O treino dura horas e a placa é dele: um quadro em cada cinco (12 por segundo) basta para uma onda lenta.
  if (e.modo !== 'treina' || quadro++ % 5 === 0) document.documentElement.dataset.nivel = pintar(ms, e.modo, faixas, e.cores, { progresso: e.progresso ?? 0, ativo: !!e.ativo }).toFixed(3)
  requestAnimationFrame(desenhar)
}
