import { useEffect, useState } from 'react'
import { Icone } from './icones'
import { Janela } from './Janelas'
import { haQuanto, nomeDe, pedir, type Agente, type Cota, type TerminalDados } from './nucleo'
import { Consumo } from './Consumo'
import { Abas, Acao, Barra, Esqueleto, nivel } from './Pecas'
import { quando, relogio, ritmo, tempo, viva } from './relogio'

const mil = (n: number) => n.toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })

/** A hora de agora, de meio em meio minuto: o relógio anda sem o núcleo mandar nada. */
export function useAgora() {
  const [agora, setAgora] = useState(Date.now)
  useEffect(() => { const r = setInterval(() => setAgora(Date.now()), 30000); return () => clearInterval(r) }, [])
  return agora
}
const daCota = (c: Cota) => (c.usado === null ? 'renovou, sem leitura nova' : c.usado + '% usado')
const semHora = (c: Cota) => (c.usado === null ? 'O tempo volta a contar na próxima leitura.' : c.usado ? 'Ele não informou quando renova.' : 'Sem uso agora, e sem hora de renovar informada.')

/** O tempo da janela, uma casa por hora ou por dia, embaixo do gasto: gasto na frente do tempo é cota que acaba antes. */
export function Tempo({ c, agora, curto }: { c: Cota; agora: number; curto?: boolean }) {
  const r = relogio(c, agora)
  if (!r) return curto ? null : <p className="dica">{semHora(c)}</p>
  return (
    <div className="tempo">
      <div className="casas" aria-hidden="true">{Array.from({ length: r.partes }, (_, i) => <span key={i}><i style={{ width: Math.min(1, Math.max(0, r.fracao * r.partes - i)) * 100 + '%' }} /></span>)}</div>
      {curto ? <><span>passou {tempo(r.passou, true)}</span><span>falta {tempo(r.falta, true)}</span></>
        : <><span>Passou {tempo(r.passou)} de {tempo(r.total)}</span><span>Renova em <b>{tempo(r.falta)}</b>, {quando(c.volta!, agora)}</span></>}
    </div>
  )
}
function Painel({ a, c, agora }: { a: Agente; c: Cota; agora: number }) {
  const v = viva(c, agora), r = ritmo(v, a.lido, agora)
  return <div className="cota"><Barra agente={a.id} nome={c.nome} valor={v.usado} diz={daCota(v)} /><Tempo c={v} agora={agora} />{r && <p className={'ritmo' + (r.aperta ? ' aperta' : '')}>{r.diz}</p>}</div>
}

/** No pé da lateral: o essencial de relance, cada janela com o seu relógio. Família sem uso fica só na janela completa. */
export function ResumoDeUso({ agentes, aoAbrir, aoVerAgentes, dobrado, aoDobrar }: { agentes: Agente[]; aoAbrir: () => void; aoVerAgentes: () => void; dobrado: boolean; aoDobrar: () => void }) {
  const agora = useAgora()
  const linhas = agentes.filter((a) => !a.semCota).flatMap((a): { id: string; nome: string; c: Cota | null; lendo?: boolean }[] => {
    const cotas = a.cotas.map((c) => viva(c, agora)), emUso = a.id === 'claude' ? cotas : cotas.filter((c) => cotas.some((x) => x.grupo === c.grupo && x.usado !== 0))
    // "Claude e GPT" é cota do Antigravity: sem o nome dele se confundiria com a do Claude.
    const de = (c: Cota) => (c.grupo === 'Gemini' ? c.grupo : c.grupo ? `${a.nome}, ${c.grupo}` : a.nome)
    return emUso.length ? emUso.map((c) => ({ id: a.id, nome: `${de(c)}, ${c.nome.toLowerCase()}`, c })) : [{ id: a.id, nome: a.nome, c: cotas[0] ?? null, lendo: a.id !== 'claude' && !a.erro }]
  })
  // Dobrado, a cota no aperto ainda aparece: é ela que muda o que ele faz.
  const pior = Math.max(0, ...linhas.map((l) => l.c?.usado ?? 0))
  return (
    <div className="pe-uso">
    <button className="resumo-uso" aria-label="Uso" onClick={aoAbrir} title="Abrir o uso de cada agente e modelo (Ctrl+Shift+U)">
      <span className={'situacao ' + nivel(pior)}><Icone n="uso" /><span>Uso</span>{dobrado && pior >= 70 && <b className="medidor-valor">{pior}%</b>}</span>
      {!dobrado && linhas.map((l) => <div key={l.nome} className="cota"><Barra agente={l.id} nome={l.nome} valor={l.c?.usado ?? null} diz={!l.c && l.lendo ? 'lendo' : undefined} dica={l.c ? l.nome + ': ' + daCota(l.c) + (l.c.volta && l.c.usado !== null ? ', renova ' + quando(l.c.volta, agora) : '') : undefined} />{l.c && <Tempo c={l.c} agora={agora} curto />}</div>)}
    </button>
    <button className="botao-icone ver-agentes" aria-label="Agentes" title="Agentes: o que cada terminal e cada subagente faz e gasta (Ctrl+Shift+A)" onClick={aoVerAgentes}><Icone n="agentes" /></button>
    <button className="botao-icone dobra" aria-label={dobrado ? 'Mostrar as barras de uso' : 'Recolher as barras de uso'} title={dobrado ? 'Mostrar' : 'Recolher'} aria-expanded={!dobrado} onClick={aoDobrar}><Icone n="dobrar" /></button>
    </div>
  )
}

export function UsoJanela({ agentes, ts, aoFechar, aoErro }: { agentes: Agente[]; ts: TerminalDados[]; aoFechar: () => void; aoErro: (e: Error) => void }) {
  const [aba, setAba] = useState(() => (localStorage.getItem('fay.usoAba') === 'consumo' ? 'consumo' : 'cota'))
  const ver = (a: string) => { setAba(a); localStorage.setItem('fay.usoAba', a) }
  const agora = useAgora()
  useEffect(() => { pedir('lerUso').catch(aoErro) }, [aoErro])
  const conversas = ts.filter((t) => t.cheio != null && t.estado !== 'dormindo')
  return (
    <Janela titulo="Uso" larga aoFechar={aoFechar}>
      <Abas className="abas" role="tablist">
        <button role="tab" aria-selected={aba === 'cota'} onClick={() => ver('cota')}><Icone n="uso" />Cota</button>
        <button role="tab" aria-selected={aba === 'consumo'} onClick={() => ver('consumo')}><Icone n="consumo" />Quem consome</button>
      </Abas>
      {aba === 'consumo' ? <Consumo /> : <div className="uso">
        {agentes.map((a) => {
          const maior = Math.max(1, ...(a.modelos ?? []).map((x) => x.escrito)), grupos = [...new Set(a.cotas.map((c) => c.grupo))]
          return (
            <section key={a.id} aria-label={a.nome}>
              <h3><Icone n={a.id === 'claude' ? 'claude' : a.id === 'agy' ? 'antigravity' : 'opencode'} />{a.nome}{a.lido && <small>lido {haQuanto(a.lido)}</small>}</h3>
              {a.erro && <p className="erro" role="alert">{a.erro}{a.lido ? ' Os números são da última leitura.' : ''}</p>}
              {!a.cotas.length && !a.erro && <p className="dica">{a.semCota ? 'Não tem cota para informar. Abaixo, o que ele já trabalhou.' : a.id === 'claude' ? 'A cota aparece depois da primeira resposta de um terminal do Claude aberto aqui.' : 'Lendo a cota.'}</p>}
              {grupos.map((g) => <div key={g} className="grupo-uso">{g && <p>{g}<small>{a.cotas.find((c) => c.grupo === g)?.sobre}</small></p>}<div className="cotas">{a.cotas.filter((c) => c.grupo === g).map((c) => <Painel key={c.nome} a={a} c={c} agora={agora} />)}</div></div>)}
              {a.id !== 'agy' && <>
                <p className="subtitulo">Por modelo, últimos 7 dias</p>
                {!a.modelos && a.semConta ? <p className="dica">Não consegui contar: não achei o registro dele neste computador.</p> : !a.modelos ? <Esqueleto linhas={2} dizer="Contando" /> : !a.modelos.length ? <p className="dica">Nenhuma resposta nesta semana.</p>
                  : a.modelos.map((x) => <div key={x.nome} className="medidor modelo" data-agente={a.id} title={`Leu ${mil(x.novo)} novos e releu ${mil(x.relido)}`}><span className="medidor-nome">{x.nome}</span><span className="medidor-valor">{x.respostas.toLocaleString('pt-BR')} {x.respostas === 1 ? 'resposta' : 'respostas'}, escreveu {mil(x.escrito)}</span><div className="trilho"><i style={{ width: (x.escrito / maior) * 100 + '%' }} /></div></div>)}
              </>}
              {a.id === 'claude' && !!a.modelos?.length && <p className="dica">O Claude informa a cota somada, sem separar por modelo. A barra compara quanto cada um escreveu, em tokens, neste computador.</p>}
            </section>
          )
        })}
        {conversas.length > 0 && <section aria-label="Conversas abertas"><h3><Icone n="comentar" />Quanto cada conversa encheu</h3>{conversas.map((t) => <Barra key={t.id} agente={t.tipo} nome={`${t.projeto.nome}: ${nomeDe(t)}`} valor={t.cheio!} diz={(t.modelo ? t.modelo + ', ' : '') + t.cheio + '%'} />)}<p className="dica">Cheia, a conversa é resumida pelo Claude e segue.</p></section>}
        <div className="acoes"><Acao icone="reiniciar" aoErro={aoErro} aoClicar={() => pedir('lerUso')}>Ler de novo</Acao></div>
      </div>}
    </Janela>
  )
}
