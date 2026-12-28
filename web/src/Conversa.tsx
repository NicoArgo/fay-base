import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { anelEmCena } from './anel'
import { AnelVivo } from './AnelVivo'
import type { ModoDoDesenho } from './desenho-anel'
import { viajar } from './movimento'
import { CERTEZA_DO_SIM, comandoDaConversa, ehDora, pareceEco } from './comando'
import { Segurar } from './Pecas'
import { Icone, type NomeDeIcone } from './icones'
import { pedir } from './nucleo'
import type { Preferencias } from './preferencias'
import { calar, darVez, dizer, type Controle } from './Voz'

/** O que chega aqui: do microfone (Voz.tsx) e do núcleo (cada frase dela). */
export type NaConversa = { q: 'ouviu'; texto: string; certeza: number } | { q: 'parcial'; texto: string } | { q: 'abriu'; dela: boolean } | { q: 'interrompeu' } | { q: 'parou' } | { q: 'frase'; n: number; frase: string }
type Estado = 'ouvindo' | 'pensando' | 'falando' | 'pausa' | 'montando'
const DIZ: Record<Estado, [string, NomeDeIcone]> = { ouvindo: ['Ouvindo', 'microfone'], pensando: ['Pensando', 'trabalhando'], falando: ['Falando', 'som'], pausa: ['Em pausa', 'pausar'], montando: ['Montando o pedido', 'trabalhando'] }
const DESENHO: Record<Estado, ModoDoDesenho> = { ouvindo: 'ouve', pensando: 'pensa', falando: 'fala', pausa: 'pausa', montando: 'pensa' }
/** Escutas seguidas sem fala antes de largar o microfone: uns 2 minutos. */
const CALADAS = 10

/** No centro ela ocupa a área toda, com o anel grande e o texto em segundo plano (dono, 22/12/2026); ao lado, vira um painel. */
export function Conversa({ calada, aoUsar, prefs, controle, ouvido, aoLado, mudarLado, aoPedido, aoFechar }: {
  /** Tela inicial: abre de microfone fechado, e só começa quando ele chama (dono, 23/12/2026). */
  calada: boolean; aoUsar: () => void
  aoLado: boolean; mudarLado: (lado: boolean) => void
  prefs: Preferencias; controle: { current: Controle | null }; ouvido: { current: ((m: NaConversa) => void) | null }
  aoPedido: (p: { pedido: string; pasta: string | null }) => void; aoFechar: () => void
}) {
  const [linhas, setLinhas] = useState<{ quem: 'ele' | 'ela'; texto: string }[]>([])
  const [estado, setEstado] = useState<Estado>(calada ? 'pausa' : 'ouvindo')
  const [parcial, setParcial] = useState('')
  const [erro, setErro] = useState('')
  const vez = useRef(0), falas = useRef<Promise<unknown>[]>([]), dela = useRef(''), caladas = useRef(0), fim = useRef<HTMLDivElement>(null)

  const ouvir = useCallback(() => { setErro(''); setEstado('ouvindo'); controle.current?.conversar() }, [controle])
  const pausar = useCallback((motivo = '') => { vez.current++; darVez(false); calar(); controle.current?.largar(); setParcial(''); setErro(motivo); setEstado('pausa'); pedir('pausarConversa').catch(() => {}) }, [controle])
  const responder = useCallback((texto: string) => {
    const n = ++vez.current
    setLinhas((l) => [...l, { quem: 'ele', texto }]); setErro(''); setEstado('pensando')
    dela.current = ''; falas.current = []
    darVez(true); controle.current?.conversar() // de microfone aberto: ele pode completar a ideia ou cortar a resposta
    pedir('conversar', { texto, n }).then(async () => {
      await new Promise((ok) => setTimeout(ok, 60)); await Promise.allSettled(falas.current)
      if (n === vez.current) { darVez(false); setEstado('ouvindo') }
    }).catch((e) => { if (n === vez.current) pausar((e as Error).message) })
  }, [controle, pausar])
  const virarPedido = useCallback(async () => {
    vez.current++; darVez(false); calar(); controle.current?.largar(); setParcial(''); setErro(''); setEstado('montando')
    try { aoPedido(await pedir<{ pedido: string; pasta: string | null }>('pedidoDaConversa')) } catch (e) { setErro((e as Error).message) }
    setEstado('pausa')
  }, [aoPedido, controle])

  ouvido.current = (m) => {
    if (m.q === 'abriu') { if (!m.dela) { setErro(''); setEstado('ouvindo') } return }
    if (m.q === 'parcial') return setParcial(m.texto)
    if (m.q === 'parou') return setEstado((e) => (e === 'montando' ? e : 'pausa'))
    if (m.q === 'interrompeu') { vez.current++; return setEstado('ouvindo') }
    if (m.q === 'frase') {
      if (m.n !== vez.current) return
      dela.current += ' ' + m.frase; setEstado('falando')
      setLinhas((l) => (l.at(-1)?.quem === 'ela' ? [...l.slice(0, -1), { quem: 'ela', texto: l.at(-1)!.texto + ' ' + m.frase }] : [...l, { quem: 'ela', texto: m.frase }]))
      falas.current.push(dizer(m.frase, { ...prefs, voz: prefs.vozConversa }).catch((e) => setErro('Não consegui falar: ' + (e as Error).message)))
      return
    }
    setParcial('')
    // Ruído, palavra solta duvidosa ou a própria voz voltando pela caixa: ouve de novo, sem responder a ninguém.
    if (!m.texto || pareceEco(m.texto, dela.current) || (m.certeza < CERTEZA_DO_SIM && m.texto.split(/\s+/).length <= 4)) return ++caladas.current >= CALADAS ? pausar('Você ficou quieto, e eu larguei o microfone.') : ouvir()
    caladas.current = 0
    const c = comandoDaConversa(m.texto)
    if (c === 'encerrar') return aoFechar()
    if (c === 'pedido') return void virarPedido()
    responder(m.texto)
  }
  const nasceu = useRef(calada), usar = useRef(aoUsar)
  usar.current = aoUsar
  useEffect(() => { if (estado !== 'pausa') { nasceu.current = false; usar.current() } }, [estado])
  // Fechada sem uso, não larga nada: o microfone aberto nessa hora é de um terminal ou de uma nota.
  useEffect(() => { if (!nasceu.current) ouvir(); return () => { ouvido.current = null; if (nasceu.current) return; vez.current++; darVez(false); calar(); controle.current?.largar(); pedir('pausarConversa').catch(() => {}) } }, [ouvir, controle, ouvido])
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }) }, [linhas, parcial])

  useEffect(() => { anelEmCena(true); return () => anelEmCena(false) }, [])
  const painel = useRef<HTMLElement>(null), antes = useRef<DOMRect | null>(null)
  const oAnel = () => painel.current!.querySelector('.anel-vivo')!
  // Mede antes de o React mexer na página: na limpeza do efeito ela já mudou.
  const lado = useRef(aoLado)
  if (lado.current !== aoLado) { lado.current = aoLado; antes.current = painel.current && oAnel().getBoundingClientRect() }
  useLayoutEffect(() => { if (antes.current) viajar(oAnel(), antes.current) }, [aoLado])
  const [diz, icone] = DIZ[estado]
  return (
    <aside ref={painel} className={'conversa' + (aoLado ? '' : ' no-centro')} aria-label="Conversa com a Fay">
      <header><h2>Conversa</h2>
        <button className="botao-icone" aria-label={aoLado ? 'Conversa no centro' : 'Conversa ao lado'} title={aoLado ? 'Pôr a conversa no centro' : 'Pôr a conversa ao lado, para ver os terminais e o quadro'} onClick={() => mudarLado(!aoLado)}><Icone n={aoLado ? 'foco' : 'dividido'} /></button>
        <button className="botao-icone" aria-label="Encerrar conversa" title="Encerrar conversa" onClick={aoFechar}><Icone n="fechar" /></button></header>
      <AnelVivo modo={DESENHO[estado]} />
      <span className={'situacao ' + (estado === 'pensando' || estado === 'montando' ? 'trabalhando' : estado)} role="status"><Icone n={icone} />{diz}</span>
      <div className="conversa-linhas">
        {!linhas.length && !parcial && <p className="dica">{calada && 'O microfone está fechado: toque em Falar, use o Ctrl da direita ou escreva. '}Fale à vontade: quando você faz uma pausa, eu respondo. Para me cortar, é só falar por cima. Aqui eu não mexo em nada; quando a ideia estiver pronta, diga "vira pedido".</p>}
        {linhas.map((l, i) => <p key={i} className={'dita ' + l.quem}><b>{l.quem === 'ele' ? 'Você' : ehDora(prefs.vozConversa) ? 'Dora' : 'Fay'}</b>{l.texto}</p>)}
        {parcial && <p className="dita ele parcial"><b>Você</b>{parcial}</p>}
        <div ref={fim} />
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <form onSubmit={(e) => { e.preventDefault(); const c = e.currentTarget.elements.namedItem('texto') as HTMLInputElement, s = c.value.trim(); if (!s || estado === 'montando') return; c.value = ''; calar(); responder(s) }}>
        <input className="campo" name="texto" aria-label="Escrever em vez de falar" placeholder="Ou escreva aqui" maxLength={2000} autoComplete="off" />
      </form>
      <footer>
        {estado === 'pausa' ? <button className="botao" onClick={() => { caladas.current = 0; ouvir() }}><Icone n="microfone" />{linhas.length ? 'Continuar' : 'Falar'}</button> : <button className="botao" disabled={estado === 'montando'} onClick={() => pausar()}><Icone n="pausar" />Pausar</button>}
        <button className="botao principal" disabled={!linhas.length || estado === 'montando'} onClick={virarPedido}><Icone n="documento" />Vira pedido</button>
        <Segurar icone="mais" className="botao" title="Segure para esquecer esta conversa e começar outra" disabled={!linhas.length || estado === 'montando'} aoFazer={async () => { pausar(); await pedir('novaConversa').catch(() => {}); setLinhas([]); dela.current = ''; ouvir() }}>Nova</Segurar>
      </footer>
    </aside>
  )
}
