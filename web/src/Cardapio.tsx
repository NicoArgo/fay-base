import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { BASE, emGrupos, escolher, fonteDe, NOMES, pedidoDe, RECURSOS, vestir, type Prateleira, type Recurso } from './cardapio/indice'
import { Icone, type NomeDeIcone } from './icones'
import { nomeDe, pedir, type TerminalDados } from './nucleo'
import { Acao } from './Pecas'

type Escolha = Prateleira | 'todos' | 'recusados'
const ICONES: Record<Prateleira, NomeDeIcone> = { botoes: 'continuar', espera: 'iniciando', menus: 'todos', abas: 'dividido', campos: 'editar', toques: 'gosto', gestos: 'trocar', rolagem: 'expandir', layouts: 'mosaico', principios: 'aprendizado', jogo: 'jogo' }
const PRATELEIRAS: [Escolha, string, NomeDeIcone][] = [['todos', 'Todos', 'cardapio'], ...(Object.keys(NOMES) as Prateleira[]).map((p): [Escolha, string, NomeDeIcone] => [p, NOMES[p], ICONES[p]]), ['recusados', 'Recusados', 'rejeitar']]
const folhaBase = new CSSStyleSheet(); folhaBase.replaceSync(BASE)

/**
 * A demonstração, isolada: as classes e os movimentos dela não tocam a janela. Só se monta ao chegar perto da vista, e só anda à vista:
 * são mais de cem, e fora dela seria processador gasto à toa.
 */
function Vitrine({ r, lento = false }: { r: Recurso; lento?: boolean }) {
  const caixa = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const c = caixa.current!, raiz = c.shadowRoot ?? c.attachShadow({ mode: 'open' }), rolo = c.closest('.prateleira-aberta'); let pronta = false
    const montar = () => { if (pronta) return; pronta = true; const f = new CSSStyleSheet(); f.replaceSync(r.css); raiz.adoptedStyleSheets = [folhaBase, f]; raiz.innerHTML = vestir(r) }
    if (!rolo) { montar(); c.dataset.vista = ''; return }
    const perto = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { montar(); perto.disconnect() } }, { root: rolo, rootMargin: '400px' })
    const vista = new IntersectionObserver((e) => { c.toggleAttribute('data-vista', e[e.length - 1].isIntersecting) }, { root: rolo })
    perto.observe(c); vista.observe(c)
    return () => { perto.disconnect(); vista.disconnect() }
  }, [r])
  useEffect(() => { for (const a of caixa.current?.shadowRoot?.getAnimations() ?? []) a.updatePlaybackRate(lento ? 0.25 : 1) }, [lento, r])
  return <div className="vitrine" ref={caixa} aria-hidden="true" style={{ '--q': -r.quadro + 's' } as object} />
}

/** O cardápio visual (dono, 27/12/2026): ver o recurso funcionando, saber quando serve, e pedir para um projeto. */
export function Cardapio({ ts, atual, avisar, aoErro }: { ts: TerminalDados[]; atual: string | null; avisar: (texto: string, tipo: 'info' | 'falha' | 'feito') => void; aoErro: (e: Error) => void }) {
  const guardado = (k: string) => localStorage.getItem('fay.cardapio.' + k), guardar = (k: string, v: string) => localStorage.setItem('fay.cardapio.' + k, v)
  const [prateleira, setPrateleira] = useState<Escolha>(() => PRATELEIRAS.find(([p]) => p === guardado('prateleira'))?.[0] ?? 'todos')
  const [parado, setParado] = useState(() => guardado('parado') === '1'), [reto, setReto] = useState(() => guardado('reto') === '1'), [lento, setLento] = useState(false)
  const [busca, setBusca] = useState(''), [qual, setQual] = useState<string | null>(null), [nota, setNota] = useState(''), [destino, setDestino] = useState('')
  const l = useMemo(() => escolher(RECURSOS, prateleira, busca), [prateleira, busca]), r = l.find((x) => x.id === qual) ?? null, fonte = r && fonteDe(r), rolo = useRef<HTMLDivElement>(null)
  const grupos: { p: Prateleira | 'recusados'; d: Recurso[] }[] = !busca && prateleira === 'recusados' ? [{ p: 'recusados', d: l }] : emGrupos(l)
  const agentes = ts.filter((t) => t.avisa && !t.convidado), para = agentes.find((t) => t.id === destino) ?? agentes.find((t) => t.id === atual) ?? agentes[0]
  useEffect(() => { guardar('prateleira', prateleira); rolo.current?.scrollTo(0, 0) }, [prateleira])
  useEffect(() => { guardar('parado', parado ? '1' : ''); guardar('reto', reto ? '1' : '') }, [parado, reto])
  useEffect(() => { setNota(''); setLento(false) }, [qual])
  const mandar = async () => {
    if (!r || !para) return
    if (para.estado === 'dormindo') await pedir('acordar', { t: para.id })
    const x = await pedir<{ como: string }>('recado', { t: para.id, texto: pedidoDe(r, nota) })
    setNota('')
    if (x?.como === 'preso') avisar(`Há um texto por enviar em ${para.projeto.nome}. O pedido entra depois dele.`, 'info')
    else avisar(x?.como === 'escrito' ? `Escrevi em ${para.projeto.nome}. Confira e aperte Enter.` : `Pedido enviado para ${para.projeto.nome}.`, 'feito')
  }
  const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && (qual || busca)) { e.stopPropagation(); if (qual) setQual(null); else setBusca('') } }
  return (
    <section className={'cardapio' + (parado ? ' parado' : '')} style={{ '--forma': reto ? 0 : 1 } as object} aria-label="Cardápio visual" onKeyDown={tecla}>
      <header>
        <div className="prateleiras" role="group" aria-label="Prateleiras">{PRATELEIRAS.map(([p, n, i]) => <button key={p} className="filtro" aria-pressed={!busca && prateleira === p} onClick={() => { setPrateleira(p); setBusca('') }}><Icone n={i} />{n}</button>)}</div>
        <button className="botao-icone" aria-pressed={reto} aria-label="Canto reto" title="Ver com canto reto, como na Fay" onClick={() => setReto(!reto)}><Icone n="enquadrar" /></button>
        <button className="botao-icone" aria-pressed={parado} aria-label={parado ? 'Pôr tudo para andar' : 'Parar tudo'} title={parado ? 'Pôr tudo para andar' : 'Parar tudo: só anda o que estiver sob o mouse'} onClick={() => setParado(!parado)}><Icone n={parado ? 'continuar' : 'pausar'} /></button>
        <label className="procura"><Icone n="buscar" /><input className="campo" type="search" aria-label="Buscar no cardápio" placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
      </header>
      <div className="mesa">
        <div className="prateleira-aberta" ref={rolo} key={busca ? 'busca' : prateleira}>
          {grupos.map(({ p, d }) => <section key={p}>
            <h2><Icone n={p === 'recusados' ? 'rejeitar' : ICONES[p]} />{p === 'recusados' ? 'Já recusados' : NOMES[p]}<small>{d.length}</small></h2>
            <ul>{d.map((x) => <li key={x.id}><button className="prato" data-recurso={x.id} aria-pressed={qual === x.id} title={x.resumo} onClick={() => setQual(qual === x.id ? null : x.id)}>
              <Vitrine r={x} /><b>{x.nome}</b>{x.situacao !== 'opção' && <small data-s={x.situacao}>{x.situacao[0].toUpperCase() + x.situacao.slice(1)}</small>}
            </button></li>)}</ul>
          </section>)}
          {!l.length && <p className="vazio" role="status">Nada com esse nome no cardápio.</p>}
        </div>
        {r && <aside className="receita" aria-label={r.nome} key={r.id}>
          <header><h2>{r.nome}</h2><button className="botao-icone" aria-label="Fechar a ficha" onClick={() => setQual(null)}><Icone n="fechar" /></button></header>
          <Vitrine r={r} lento={lento} />
          <div className="cinema"><p>{r.resumo}</p><button className="filtro" aria-pressed={lento} onClick={() => setLento(!lento)}><Icone n="historico" />Devagar</button></div>
          <dl><dt><Icone n="aprovar" />Serve para</dt><dd>{r.serve}</dd><dt><Icone n="rejeitar" />Evite</dt><dd>{r.evite}</dd></dl>
          {r.situacao === 'recusado' ? null : para ? <form onSubmit={(e) => e.preventDefault()}>
            <label className="rotulo">Quero isto em<select className="campo" value={para.id} onChange={(e) => setDestino(e.target.value)}>{agentes.map((t) => <option key={t.id} value={t.id}>{t.projeto.nome}: {nomeDe(t)}</option>)}</select></label>
            <label className="rotulo">Recado, se quiser<textarea className="campo" rows={2} maxLength={600} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
            <Acao className="botao principal" icone="enviar" aoErro={aoErro} aoClicar={mandar}>Enviar o pedido</Acao>
          </form> : <p className="dica">Abra um terminal do projeto para enviar o pedido.</p>}
          {(r.onde.length > 0 || fonte) && <dl>{r.onde.length > 0 && <><dt><Icone n="pasta" />Onde já existe</dt><dd>{r.onde.join(', ')}</dd></>}
            {fonte && <><dt><Icone n="imagens" />De onde veio</dt><dd><button className="endereco" onClick={() => { pedir('abrirLink', fonte.endereco).catch(aoErro) }}>{fonte.nome}, no Instagram</button></dd></>}</dl>}
        </aside>}
      </div>
    </section>
  )
}
