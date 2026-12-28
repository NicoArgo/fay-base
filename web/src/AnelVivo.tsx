import { useEffect, useRef } from 'react'
import { coresDoAnel, faixasDeAgora } from './anel'
import { descansoDoAnel } from './descanso'
import { criarAnel, type ModoDoDesenho } from './desenho-anel'

/** A Fay dentro da janela: o mesmo anel do canto, do tamanho que couber, seguindo o som de agora.
    Só redesenha enquanto há o que mover: em pausa, a 60 quadros por segundo, ele levava 50% de um núcleo para mostrar uma imagem parada (24/12/2026). */
export function AnelVivo({ modo }: { modo: ModoDoDesenho }) {
  const caixa = useRef<HTMLDivElement>(null), tela = useRef<HTMLCanvasElement>(null), agora = useRef(modo), acordar = useRef(() => {})
  agora.current = modo
  useEffect(() => {
    const t = tela.current!, desenhar = criarAnel(t, true)
    let q = 0, espera: ReturnType<typeof setTimeout> | undefined, n = 0, desde = 0, cores = coresDoAnel()
    const quadro = (ms: number) => {
      if (n++ % 60 === 0) cores = coresDoAnel()
      const nivel = desenhar(ms, agora.current, faixasDeAgora(), cores), folga = descansoDoAnel(agora.current, nivel, ms - desde, document.hasFocus())
      t.dataset.nivel = nivel.toFixed(3); q = 0
      if (folga === 0) q = requestAnimationFrame(quadro)
      else if (folga < Infinity) espera = setTimeout(() => { q = requestAnimationFrame(quadro) }, folga)
    }
    const ja = () => { clearTimeout(espera); cancelAnimationFrame(q); n = 0; desde = performance.now(); q = requestAnimationFrame(quadro) }
    // Mudar o tamanho apaga a tela, e trocar o tema muda as cores: dormindo, ele precisa redesenhar.
    const o = new ResizeObserver(([e]) => { const l = Math.floor(Math.min(e.contentRect.width, e.contentRect.height, 520)); t.style.width = t.style.height = l + 'px'; t.width = t.height = Math.max(1, Math.round(l * Math.min(devicePixelRatio, 2))); ja() })
    const tema = new MutationObserver(ja), calmo = matchMedia('(prefers-reduced-motion: reduce)')
    o.observe(caixa.current!); tema.observe(document.documentElement, { attributes: true }); calmo.addEventListener('change', ja); window.addEventListener('focus', ja)
    acordar.current = ja; ja()
    return () => { acordar.current = () => {}; clearTimeout(espera); cancelAnimationFrame(q); o.disconnect(); tema.disconnect(); calmo.removeEventListener('change', ja); window.removeEventListener('focus', ja) }
  }, [])
  useEffect(() => { acordar.current() }, [modo])
  return <div className="anel-vivo" ref={caixa}><canvas ref={tela} data-modo={modo} aria-hidden="true" /></div>
}
