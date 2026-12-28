import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Icone } from './icones'
import { pedir, type PromptDeImagem } from './nucleo'
import { abrirEspaco, mover, type Faixa } from './ordem'

type Mao = { id: string; de: number; para: number; dy: number; desloca: number[]; y0: number; faixas: Faixa[] }

/** A fila de imagens na ordem em que vai sair. Pela alça se arrasta; nela, as setas também mudam (dono, 27/12/2026). */
export function OrdemDaFila({ itens, abrir, aoErro }: { itens: PromptDeImagem[]; abrir: (id: string) => void; aoErro: (e: Error) => void }) {
  const real = itens.filter((i) => i.estado === 'fila').sort((a, b) => (a.pediu ?? 0) - (b.pediu ?? 0)), chave = real.map((i) => i.id).join()
  // A ordem nova vale na tela na hora; a do núcleo, quando chega, manda.
  const [minha, setMinha] = useState<string[] | null>(null), [mao, setMao] = useState<Mao | null>(null), lista = useRef<HTMLOListElement>(null)
  useEffect(() => { setMinha(null); setMao(null) }, [chave])
  const fila = minha ? [...real].sort((a, b) => minha.indexOf(a.id) - minha.indexOf(b.id)) : real
  const por = (de: number, para: number) => {
    if (de === para || para < 0 || para >= fila.length) return
    const ids = mover(fila, de, para).map((i) => i.id)
    setMinha(ids); pedir('imagensOrdem', { ids }).catch((e) => { setMinha(null); aoErro(e) })
  }
  const pegar = (e: PointerEvent<HTMLButtonElement>, de: number) => {
    if (e.button) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const faixas = [...lista.current!.children].map((x) => ({ topo: (x as HTMLElement).offsetTop, altura: (x as HTMLElement).offsetHeight }))
    setMao({ id: fila[de]!.id, de, para: de, dy: 0, desloca: faixas.map(() => 0), y0: e.clientY, faixas })
  }
  const levar = (e: PointerEvent) => {
    if (!mao) return
    const eu = mao.faixas[mao.de]!, fim = mao.faixas.at(-1)!, dy = Math.max(-eu.topo + mao.faixas[0]!.topo, Math.min(fim.topo - eu.topo, e.clientY - mao.y0))
    setMao({ ...mao, dy, ...abrirEspaco(mao.faixas, mao.de, eu.topo + dy) })
  }
  const soltar = () => { if (mao) { setMao(null); por(mao.de, mao.para) } }
  const tecla = (e: KeyboardEvent, de: number) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); por(de, de + d) } }
  return <ol className={'ordem-da-fila' + (mao ? '' : ' soltou')} aria-label="Ordem da fila" ref={lista}>{fila.map((i, n) => (
    <li key={i.id} className={mao?.id === i.id ? 'na-mao' : undefined} style={mao ? { transform: `translateY(${n === mao.de ? mao.dy : mao.desloca[n]}px)` } : undefined}>
      <button className="botao-icone pega" aria-label={`Mudar a ordem de ${i.titulo}, ${n + 1} de ${fila.length}`} title="Arraste, ou use as setas" onPointerDown={(e) => pegar(e, n)} onPointerMove={levar} onPointerUp={soltar} onPointerCancel={() => setMao(null)} onKeyDown={(e) => tecla(e, n)}><Icone n="todos" /></button>
      <button className="limpa nome" onClick={() => abrir(i.id)}>{i.titulo}</button><small>{i.pagar ? 'paga, ' : ''}{n + 1}ª</small>
    </li>))}</ol>
}
