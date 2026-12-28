import { useEffect, useRef, useState } from 'react'
import { Icone } from './icones'
import { Janela } from './Janelas'
import { ListaViva } from './ListaViva'
import { NUCLEO_ANTIGO, PALAVRA, haQuanto, iconeDoTipo, nomeDe, pedir, type Agente, type TerminalDados } from './nucleo'
import { Esqueleto, Falha } from './Pecas'

type Galho = { id: string; tarefa: string; tipo: string; modelo: string | null; familia: string; tokens: number; peso: number; fazendo: string; alvo: string; inicio: number; ultimo: number; terminou: boolean; mudo: boolean }
type Tronco = { id: string; tokens: number; peso: number; fazendo: string; alvo: string; contando: boolean; subagentes: Galho[] }
type Arvore = { terminais: Tronco[]; hora: { familia: string; peso: number }[] }
type Fala = { quem: 'pedido' | 'agente' | 'ferramenta'; texto: string }

const FAMILIAS: Record<string, string> = { fable: 'Fable', opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', outro: 'Outro' }
const familiaDe = (modelo?: string | null) => Object.keys(FAMILIAS).find((f) => modelo?.toLowerCase().includes(f)) ?? 'outro'
const mil = (n: number) => n.toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
const durou = (ms: number) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 1 ? 'menos de 1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }
const parado = (g: Galho) => g.terminou || g.mudo

/** A árvore, de 2 em 2 s, só com a janela aberta e à vista: é o pedido que faz o núcleo ler as conversas. */
function useArvore(cada: number) {
  const [a, setA] = useState<Arvore | null>(null), [falhou, setFalhou] = useState('')
  useEffect(() => {
    let vale = true, falhas = 0
    const f = () => { if (!document.hidden) pedir<Arvore>('arvoreDeAgentes').then((x) => { falhas = 0; if (vale) { setA(x); setFalhou('') } }).catch((e: Error) => { if (vale && (e.message === NUCLEO_ANTIGO || ++falhas >= 3)) setFalhou(e.message) }) }
    f(); const r = setInterval(f, cada); document.addEventListener('visibilitychange', f)
    return () => { vale = false; clearInterval(r); document.removeEventListener('visibilitychange', f) }
  }, [cada])
  return { a, falhou }
}

function Falas({ t, g }: { t: string; g: Galho }) {
  const [falas, setFalas] = useState<Fala[] | null>(null)
  // Relê quando o subagente anda: `ultimo` muda a cada linha nova dele.
  useEffect(() => { let vale = true; pedir<Fala[]>('falasDoSubagente', { t, id: g.id }).then((f) => { if (vale) setFalas(f) }).catch(() => { if (vale) setFalas([]) }); return () => { vale = false } }, [t, g.id, g.ultimo])
  return (
    <section className="arvore-falas" aria-label={'Falas de ' + g.tarefa}>
      <h3><Icone n="comentar" />{g.tarefa || 'Subagente'}<small>{[g.tipo, g.modelo, durou(g.ultimo - g.inicio)].filter(Boolean).join(', ')}</small></h3>
      {!falas ? <Esqueleto linhas={3} dizer="Lendo" /> : !falas.length ? <p className="dica">Ele ainda não disse nada.</p>
        : falas.map((f, i) => <p key={i} className={'de-' + f.quem}>{f.quem === 'pedido' && <b>Pedido: </b>}{f.texto}</p>)}
    </section>
  )
}

/** `somem`: minutos que um subagente parado continua à vista; 0 deixa enquanto o núcleo ainda o lê (6 h). */
export function AgentesJanela({ ts, uso, somem, aoFechar }: { ts: TerminalDados[]; uso: Agente[]; somem: number; aoFechar: () => void }) {
  const { a, falhou } = useArvore(2000), caixa = useRef<HTMLDivElement>(null), agora = Date.now()
  const [aberto, setAberto] = useState<{ t: string; id: string } | null>(null)
  const troncos = new Map((a?.terminais ?? []).map((x) => [x.id, x]))
  const vivos = ts.filter((t) => t.estado !== 'dormindo' && t.tipo !== 'shell')
  const galhosDe = (t: TerminalDados) => (troncos.get(t.id)?.subagentes ?? []).filter((g) => !parado(g) || !somem || agora - g.ultimo <= somem * 60000)
  const todos = vivos.flatMap(galhosDe), ativos = todos.filter((g) => !parado(g)).length, maior = Math.max(1e-9, ...todos.map((g) => g.peso))
  const total = (a?.hora ?? []).reduce((s, h) => s + h.peso, 0), cotas = uso.find((x) => x.id === 'claude')?.cotas.filter((c) => c.usado !== null) ?? []
  const escolhido = aberto && galhosDe(vivos.find((t) => t.id === aberto.t) ?? ({ id: '' } as TerminalDados)).find((g) => g.id === aberto.id)
  return (
    <Janela titulo="Agentes" imensa aoFechar={aoFechar}>
      <div className="arvore" ref={caixa}>
        <div className="arvore-topo">
          <span><b>{vivos.length}</b> {vivos.length === 1 ? 'terminal' : 'terminais'}</span><span><b>{ativos}</b> {ativos === 1 ? 'subagente trabalhando' : 'subagentes trabalhando'}</span>
          {cotas.map((c) => <span key={c.grupo + c.nome} className="dica">{c.nome}: {c.usado}% da cota</span>)}
        </div>
        {falhou ? <Falha>{falhou}</Falha> : !a ? <Esqueleto linhas={3} dizer="Lendo as conversas" /> : <>
          {total > 0 ? <>
            <div className="partilha" role="img" aria-label={'Gasto da última hora: ' + a.hora.map((h) => `${FAMILIAS[h.familia]} ${Math.round((h.peso / total) * 100)}%`).join(', ')}>{a.hora.map((h) => <i key={h.familia} data-modelo={h.familia} style={{ flexGrow: h.peso }} />)}</div>
            <p className="arvore-legenda">{a.hora.map((h) => <span key={h.familia} className="de-modelo" data-modelo={h.familia}>{FAMILIAS[h.familia]} {Math.max(1, Math.round((h.peso / total) * 100))}%</span>)}<span className="dica">gasto da última hora nos terminais do Claude abertos aqui, pesado pelo preço de cada modelo</span></p>
          </> : <p className="dica">Nenhum gasto na última hora nos terminais do Claude abertos aqui.</p>}
          {!vivos.length && <p className="vazio">Nenhum terminal de agente aberto.</p>}
          <ListaViva alvo={caixa} ids={vivos.flatMap((t) => [t.id, ...galhosDe(t).map((g) => t.id + g.id)])}>
            {vivos.map((t) => {
              const tr = troncos.get(t.id), galhos = galhosDe(t), familia = familiaDe(t.modelo), trabalha = t.estado === 'trabalhando'
              return (
                <div key={t.id} className="ramo">
                  <div data-vivo={t.id} className={'tronco' + (t.estado === 'espera' || t.estado === 'erro' ? ' pede' : '')} style={{ '--cor': t.projeto.cor } as object}>
                    <strong><Icone n={iconeDoTipo(t)} />{nomeDe(t)}</strong>
                    <span className="do-projeto">{t.projeto.nome}</span>
                    {t.modelo && <span className="de-modelo" data-modelo={familia}>{t.modelo}</span>}
                    <span className="faz"><b className={trabalha ? 'vivo' : ''}>{trabalha && tr?.fazendo ? tr.fazendo : PALAVRA[t.estado]}</b>{trabalha && tr?.alvo ? ' ' + tr.alvo : !trabalha && t.estado === 'espera' && t.motivo ? ': ' + t.motivo : !trabalha ? ' ' + haQuanto(t.desde, agora) : ''}</span>
                    <span className="gasto" title="Tudo o que a conversa leu, releu e escreveu">{t.tipo !== 'claude' ? 'Gasto só no Claude' : !tr ? 'Sem conversa para ler' : tr.contando ? 'Contando' : mil(tr.tokens) + ' tokens'}{t.cheio != null && `, ${t.cheio}% cheia`}</span>
                  </div>
                  <div className="galhos">
                    {!galhos.length && <span className="dica">{t.tipo === 'claude' ? 'Nenhum subagente' : 'Subagentes só no Claude'}</span>}
                    {galhos.map((g) => (
                      <button key={g.id} data-vivo={t.id + g.id} data-modelo={g.familia} className={'galho' + (parado(g) ? ' fim' : '')} aria-pressed={aberto?.t === t.id && aberto.id === g.id} style={{ '--gasto': g.peso / maior } as object}
                        title={`${g.modelo ?? 'Modelo ainda não informado'}, ${durou(g.ultimo - g.inicio)}. Clique para ler as falas.`} onClick={() => setAberto(aberto?.t === t.id && aberto.id === g.id ? null : { t: t.id, id: g.id })}>
                        <span className="tarefa">{g.tarefa || g.tipo || 'Subagente'}</span>
                        <span className="faz">{g.terminou ? 'terminou ' + haQuanto(g.ultimo, agora) : g.mudo ? 'sem sinal ' + haQuanto(g.ultimo, agora) : <><b className="vivo">{g.fazendo || 'começando'}</b>{g.alvo ? ' ' + g.alvo : ''}</>}</span>
                        <span className="de-modelo" data-modelo={g.familia}>{FAMILIAS[g.familia]}</span>
                        <span className="gasto">{mil(g.tokens)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </ListaViva>
          {escolhido && aberto && <Falas t={aberto.t} g={escolhido} />}
        </>}
      </div>
    </Janela>
  )
}
