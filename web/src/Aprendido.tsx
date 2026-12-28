import { useEffect, useState } from 'react'
import { Esquecida, useEsquecer } from './Esquecer'
import { Icone } from './icones'
import { Acao, Esqueleto, Falha } from './Pecas'
import { haQuanto, pedir, type Aprendizado, type Licao } from './nucleo'

const TIPO: Record<Licao['tipo'], string> = { jeito: 'Como falar com você', humor: 'Humor', preferencia: 'Preferência' }

/** O que ela aprendeu das conversas, com a frase dele que prova. Ele corrige, manda esquecer ou desliga tudo. */
export function Aprendido() {
  const [a, setA] = useState<Aprendizado | null>(null), [erro, setErro] = useState(''), [disse, setDisse] = useState('')
  const [editando, setEditando] = useState<{ id: string; texto: string } | null>(null)
  const falhou = (e: Error) => setErro(e.message)
  useEffect(() => { pedir<Aprendizado>('aprendizado').then(setA).catch(falhou); return window.fay.aoEvento((m) => { if (m.ev === 'aprendizado') setA(m.a) }) }, [])
  const mexer = async (qual: string, p: object = {}) => { setErro(''); setA(await pedir<Aprendizado>(qual, p)) }
  const agora = async () => {
    setErro(''); setDisse('')
    const r = await pedir<Aprendizado & { falas: number; novas: number; repetidas: number }>('aprenderAgora')
    setA(r); setDisse(`Li ${r.falas} ${r.falas === 1 ? 'fala' : 'falas'}: ${r.novas} ${r.novas === 1 ? 'lição nova' : 'lições novas'}, ${r.repetidas} já ${r.repetidas === 1 ? 'conhecida' : 'conhecidas'}.`)
  }
  const esq = useEsquecer((id) => mexer('apagarLicao', { id }), falhou)
  const guardar = async () => { await mexer('corrigirLicao', { id: editando!.id, licao: editando!.texto }); setEditando(null) }
  const grupo = (titulo: string, itens: Licao[]) => itens.length > 0 && <section className="achados"><h3>{titulo}</h3>{itens.map((i) => esq.indo(i.id) ? <Esquecida key={i.id} nome={i.licao} aoDesfazer={() => esq.desfazer(i.id)} /> : <article key={i.id} className="achado">
    <small>{[TIPO[i.tipo], i.fixo ? 'corrigida por você' : i.dias === 1 ? 'apareceu em 1 dia' : i.dias ? `apareceu em ${i.dias} dias` : 'você disse o contrário', haQuanto(i.mudou)].join(' · ')}</small>
    {editando?.id === i.id
      ? <form className="corrigir" onSubmit={(e) => { e.preventDefault(); guardar().catch(falhou) }}><input className="campo" autoFocus maxLength={160} aria-label="Corrigir a lição" value={editando.texto} onChange={(e) => setEditando({ id: i.id, texto: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setEditando(null) } }} />
        <Acao icone="aprovar" type="button" aoErro={falhou} aoClicar={guardar}>Guardar</Acao></form>
      : <><p><b>{i.licao}</b></p>
        {i.provas.map((p, n) => <p key={n} className="prova">Você{p.onde ? `, em ${p.onde}` : ''}: "{p.trecho}"</p>)}
        <div className="acoes"><Acao icone="nota" aoErro={falhou} aoClicar={() => { setEditando({ id: i.id, texto: i.licao }) }}>Corrigir</Acao>
          <Acao icone="descartar" aoClicar={() => esq.esquecer(i.id)}>Esquecer</Acao></div></>}
  </article>)}</section>
  return (
    <>
      {a && <div className="par aprender"><label className="chave"><input type="checkbox" checked={a.ligado} onChange={(e) => { mexer('ligarAprendizado', { ligado: e.target.checked }).catch(falhou) }} /> Aprender com as nossas conversas</label>
        <Acao icone="aprendizado" disabled={!a.ligado || a.ocupado} title="Uma vez por dia ela faz sozinha. Gasta a cota da sua assinatura." aoErro={falhou} aoClicar={agora}>{a.ocupado ? 'Lendo' : 'Aprender agora'}</Acao></div>}
      {erro && <Falha>{erro}</Falha>}
      {!erro && a?.erro && <p className="erro">Na última vez não deu: {a.erro} Tento de novo sozinha.</p>}
      {disse && <p className="dica" role="status">{disse}</p>}
      <div className="lista achados">
        {!a && !erro && <Esqueleto linhas={4} dizer="Lendo" />}
        {a && !a.ligado && <p className="vazio"><Icone n="pausar" /> Desligado: ela não lê nada novo e não usa o que está aqui.</p>}
        {a && grupo('Em uso', a.itens.filter((i) => i.vale))}
        {a && grupo('Em observação: só vale quando aparecer em outro dia', a.itens.filter((i) => !i.vale))}
        {a?.ligado && a.itens.length === 0 && <p className="vazio">Ainda nada. Uma vez por dia ela lê o que você disse nos terminais, no modo conversa e no Covil, e anota aqui com a frase de onde tirou.</p>}
      </div>
    </>
  )
}
