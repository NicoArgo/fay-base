import { useEffect, useState } from 'react'
import { Esquecida, useEsquecer } from './Esquecer'
import { Icone } from './icones'
import { Acao, Esqueleto, Falha } from './Pecas'
import { haQuanto, pedir } from './nucleo'

type Ficha = { id: string; quando: number; mudou: number; nome: string; de: string; oque: string; graca: string; cabe: string; fonte: string; estado: 'fila' | 'vale' }
export type CulturaDados = { itens: Ficha[]; quantas: number; daVez: string[] }

/** As referências brasileiras que ela pode usar. Quem propõe só alcança a fila: vale o que ele aprovar, corrigir ou escrever. */
export function Cultura({ aoMudar }: { aoMudar?: (c: CulturaDados) => void }) {
  const [c, setC] = useState<CulturaDados | null>(null), [erro, setErro] = useState('')
  const [editando, setEditando] = useState<{ id: string; texto: string } | null>(null), [nova, setNova] = useState({ nome: '', de: '', oque: '' })
  const falhou = (e: Error) => setErro(e.message)
  const por = (r: CulturaDados) => { setC(r); aoMudar?.(r) }
  useEffect(() => { pedir<CulturaDados>('cultura').then(por).catch(falhou) }, [])
  const mexer = async (qual: string, p: object = {}) => { setErro(''); por(await pedir<CulturaDados>(qual, p)) }
  const esq = useEsquecer((id) => mexer('culturaApagar', { id }), falhou)
  const guardar = async () => { await mexer('culturaCorrigir', { id: editando!.id, oque: editando!.texto }); setEditando(null) }
  const acrescentar = async () => { await mexer('culturaAcrescentar', nova); setNova({ nome: '', de: '', oque: '' }) }
  const grupo = (titulo: string, itens: Ficha[], naFila: boolean) => itens.length > 0 && <section className="achados" data-grupo={naFila ? 'fila' : 'vale'}><h3>{titulo}</h3>{itens.map((i) => esq.indo(i.id) ? <Esquecida key={i.id} nome={i.nome} aoDesfazer={() => esq.desfazer(i.id)} /> : <article key={i.id} className="achado">
    <small>{[i.de, i.graca, !naFila && c!.daVez.includes(i.id) && 'nos terminais de hoje', haQuanto(i.mudou)].filter(Boolean).join(' · ')}</small>
    {editando?.id === i.id
      ? <form className="corrigir" onSubmit={(e) => { e.preventDefault(); guardar().catch(falhou) }}><input className="campo" autoFocus maxLength={220} aria-label="Corrigir o que é" value={editando.texto} onChange={(e) => setEditando({ id: i.id, texto: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setEditando(null) } }} />
        <Acao icone="aprovar" type="button" aoErro={falhou} aoClicar={guardar}>Guardar</Acao></form>
      : <><p><b>{i.nome}</b>: {i.oque}</p>
        {i.cabe && <p className="prova">Cabe: {i.cabe}</p>}
        <div className="acoes">{naFila && <Acao icone="aprovar" aoErro={falhou} aoClicar={() => mexer('culturaAprovar', { id: i.id })}>Aprovar</Acao>}
          <Acao icone="nota" aoErro={falhou} aoClicar={() => { setEditando({ id: i.id, texto: i.oque }) }}>Corrigir</Acao>
          <Acao icone="descartar" aoClicar={() => esq.esquecer(i.id)}>Esquecer</Acao></div></>}
  </article>)}</section>
  const fila = c?.itens.filter((i) => i.estado === 'fila') ?? [], valem = c?.itens.filter((i) => i.estado === 'vale') ?? []
  return (
    <>
      {erro && <Falha>{erro}</Falha>}
      {c && <label className="par aprender"><span>Quantas entram em cada terminal novo, em rodízio por dia</span>
        <input className="campo cultura-quantas" type="number" min={0} max={30} aria-label="Quantas referências entram em cada terminal" value={c.quantas} onChange={(e) => { mexer('culturaAjustar', { quantas: Number(e.target.value) }).catch(falhou) }} /></label>}
      {c && <form className="corrigir cultura-nova" onSubmit={(e) => { e.preventDefault(); acrescentar().catch(falhou) }}>
        <input className="campo" maxLength={80} aria-label="Nome da referência" placeholder="A referência" value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} />
        <input className="campo" maxLength={80} aria-label="De onde vem" placeholder="De onde vem" value={nova.de} onChange={(e) => setNova({ ...nova, de: e.target.value })} />
        <input className="campo" maxLength={220} aria-label="O que é" placeholder="O que é, em uma linha" value={nova.oque} onChange={(e) => setNova({ ...nova, oque: e.target.value })} />
        <Acao icone="mais" type="button" disabled={!nova.nome.trim() || !nova.oque.trim()} aoErro={falhou} aoClicar={acrescentar}>Acrescentar</Acao></form>}
      <div className="lista achados">
        {!c && !erro && <Esqueleto linhas={4} dizer="Lendo" />}
        {c && grupo('Na fila: só vale com o seu sim', fila, true)}
        {c && grupo('Em uso', valem, false)}
        {c && c.itens.length === 0 && <p className="vazio"><Icone n="cultura" /> Ainda nada. O que você acrescentar aqui, ou aprovar da fila, eu passo a conhecer nos próximos terminais.</p>}
      </div>
    </>
  )
}
