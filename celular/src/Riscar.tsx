import { useRef, useState } from 'react'
import { Acao, Topo } from './Pecas'

const MAIOR = 1800
/** Riscar com o dedo por cima da imagem. O que sai é a imagem com o risco, como no quadro do computador. */
export function Riscar({ url, titulo, aoPronto, aoDesistir }: { url: string; titulo: string; aoPronto: (dados: string) => void; aoDesistir: () => void }) {
  const tela = useRef<HTMLCanvasElement>(null), img = useRef<HTMLImageElement>(null), tracos = useRef<[number, number][][]>([]), [n, setN] = useState(0)
  const medir = () => { const i = img.current!, t = tela.current!, w = i.naturalWidth || 900, h = i.naturalHeight || 1200, k = Math.min(1, MAIOR / Math.max(w, h)); t.width = Math.round(w * k); t.height = Math.round(h * k); pintar() }
  const pintar = () => {
    const t = tela.current!, g = t.getContext('2d')!; g.clearRect(0, 0, t.width, t.height); g.strokeStyle = '#ff2d55'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = Math.max(5, t.width / 120)
    for (const l of tracos.current) { g.beginPath(); g.moveTo(l[0][0] * t.width, l[0][1] * t.height); for (const [x, y] of l) g.lineTo(x * t.width + 0.01, y * t.height); g.stroke() }
  }
  const onde = (e: React.PointerEvent): [number, number] => { const r = tela.current!.getBoundingClientRect(); return [(e.clientX - r.x) / r.width, (e.clientY - r.y) / r.height] }
  const pronto = () => { const t = tela.current!, f = document.createElement('canvas'), g = f.getContext('2d')!; f.width = t.width; f.height = t.height; g.fillStyle = '#ffffff'; g.fillRect(0, 0, f.width, f.height); g.drawImage(img.current!, 0, 0, f.width, f.height); g.drawImage(t, 0, 0); aoPronto(f.toDataURL('image/jpeg', 0.9).split(',')[1]) }
  return <><Topo titulo="Riscar" sobre={titulo} />
    <main className="riscar"><div><img ref={img} src={url} alt={titulo} onLoad={medir} draggable={false} /><canvas ref={tela} aria-label="Risque com o dedo por cima da imagem"
      onPointerDown={(e) => { if (!e.isPrimary) return; e.currentTarget.setPointerCapture(e.pointerId); tracos.current.push([onde(e)]); pintar(); setN(tracos.current.length) }}
      onPointerMove={(e) => { if (!e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId)) return; tracos.current.at(-1)!.push(onde(e)); pintar() }} /></div></main>
    <div className="pe tres"><Acao icone="fechar" aoTocar={aoDesistir}>Desistir</Acao><Acao icone="desfazer" disabled={!n} aoTocar={() => { tracos.current.pop(); pintar(); setN(tracos.current.length) }}>Desfazer</Acao><Acao icone="aprovar" forte disabled={!n} aoTocar={pronto}>Pronto</Acao></div></>
}
