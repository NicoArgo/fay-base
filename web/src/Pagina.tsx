import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { pedir, type Cartao } from './nucleo'

export const daPagina = (c: Cartao) => c.endereco ?? `fay-pagina://${c.id}/${encodeURIComponent(c.pagina!.split('/').pop()!)}?v=${c.versao}`
const LARGURA = 1280
/** Atravessar o quadro com o mouse não acorda as páginas do caminho. */
const DEMORA = 250
/** Preferências, "Páginas do quadro sempre vivas". */
export const SempreVivas = createContext(false)

/** A página no cartão: inteira e reduzida. Parada, é uma foto; com o mouse em cima, a de verdade. Cada página viva é um processo, e uma animada
    gasta até um núcleo inteiro (27/12/2026, `tools/medir-paginas.mjs`). Sem allow-same-origin. */
export function PaginaNoQuadro({ c, largura, altura }: { c: Cartao; largura: number; altura: number }) {
  const sempre = useContext(SempreVivas), caixa = useRef<HTMLDivElement>(null)
  const [perto, setPerto] = useState(false), [foto, setFoto] = useState(''), [falhou, setFalhou] = useState(false), [emCima, setEmCima] = useState(false), [chegou, setChegou] = useState(false)
  const relogio = useRef(0), viva = sempre || falhou || emCima, h = Math.round((LARGURA * altura) / largura / 20) * 20
  useEffect(() => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) setPerto(true) }); o.observe(caixa.current!); return () => { o.disconnect(); clearTimeout(relogio.current) } }, [])
  useEffect(() => { if (!viva) setChegou(false) }, [viva])
  // Mudando de tamanho, espera parar: cada proporção é outra foto.
  useEffect(() => {
    if (!perto || sempre) return
    let vale = true; const r = setTimeout(() => pedir<string>('fotoParada', { id: c.id, altura: h }).then((b) => { if (vale) { setFoto('data:image/jpeg;base64,' + b); setFalhou(false) } }, () => { if (vale) setFalhou(true) }), 400)
    return () => { vale = false; clearTimeout(r) }
  }, [perto, sempre, c.id, c.versao, c.pagina, h])
  const passar = (sim: boolean) => { clearTimeout(relogio.current); if (sim) relogio.current = window.setTimeout(() => setEmCima(true), DEMORA); else setEmCima(false) }
  return (
    <div className="previa" ref={caixa} onPointerEnter={() => passar(true)} onPointerLeave={() => passar(false)}>
      {foto ? <img src={foto} alt={c.titulo} draggable={false} /> : !viva && <p className="dica" role="status">Tirando a foto da página</p>}
      {viva && <iframe className={chegou ? 'chegou' : ''} title={c.titulo} src={daPagina(c)} sandbox="allow-scripts allow-forms" tabIndex={-1} onLoad={() => setChegou(true)}
        style={{ width: LARGURA, height: `calc((100% + 1px) * ${LARGURA / largura})`, transform: `scale(${largura / LARGURA})` }} />}
      <div className="tampa" />
    </div>
  )
}
