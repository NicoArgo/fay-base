import { useRef } from 'react'
import { Icone, type NomeDeIcone } from './icones'
import { correrRealce } from './movimento'

export type Modo = 'terminais' | 'dividido' | 'quadro' | 'imagens' | 'vozes' | 'cardapio'
export const MODOS: [Modo, string, NomeDeIcone][] = [['terminais', 'Terminais', 'terminal'], ['dividido', 'Dividido', 'dividido'], ['quadro', 'Quadro', 'quadro'], ['imagens', 'Imagens', 'imagens'], ['vozes', 'Vozes', 'vozes'], ['cardapio', 'Cardápio', 'cardapio']]
/** Sem terminal à vista: quem leva a um terminal sai daqui antes. */
export const semTerminal = (m: Modo) => m === 'quadro' || m === 'imagens' || m === 'vozes' || m === 'cardapio'
/** aberta; tira só com os ícones; escondida, que se espia encostando na beira. */
export type Lateral = 'aberta' | 'tira' | 'oculta'
export const LATERAIS: Lateral[] = ['aberta', 'tira', 'oculta']

/** Os ícones ficam sempre à vista e na mesma ordem; o nome desce de quem está sob o mouse ou o teclado (dono, 25/12/2026; antes
    era um ícone só, que abria). Cai por baixo da fileira: nada empurra os vizinhos nem cobre o ícone ao lado. */
export function Seletor({ modo, mudar, semResposta }: { modo: Modo; mudar: (m: Modo) => void; semResposta: number }) {
  const caixa = useRef<HTMLDivElement>(null)
  const escolher = (m: Modo) => {
    const acha = (q: Modo) => caixa.current!.querySelector(`[data-modo="${q}"]`)!.getBoundingClientRect()
    if (m !== modo) correrRealce(caixa.current!, acha(modo), acha(m))
    mudar(m)
  }
  return (
    <div className="seletor" role="radiogroup" aria-label="O que mostrar" ref={caixa}>
      {MODOS.map(([m, n, i]) => <button key={m} role="radio" data-modo={m} aria-checked={modo === m} onClick={() => escolher(m)}><Icone n={i} /><span className="nome-do-modo">{n}</span>
        {m === 'quadro' && semResposta > 0 && <span className="conta selo" key={semResposta} title="Cartões do quadro sem resposta">{semResposta}</span>}</button>)}
    </div>
  )
}
