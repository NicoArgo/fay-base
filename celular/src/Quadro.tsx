import { useEffect, useRef, useState } from 'react'
import { Icone } from '../../web/src/icones'
import { haQuanto } from '../../web/src/nucleo'
import { dizerNaTela, pedir, souConvidado, useCentral, visiveis, type Cartao } from './central'
import { Acao, Topo, Vazio, vibrar } from './Pecas'
import { abrir, voltar } from './rota'
import { useDitado } from './Ditado'
import { Riscar } from './Riscar'

const guardadas = new Map<string, string>()
function useMidia(c: Cartao, sim: boolean, mini = false, outro = false) {
  const k = [c.pc, c.id, c.versao, mini, outro].join(), [r, setR] = useState<{ k?: string; url?: string; tipo?: string; erro?: string }>({})
  useEffect(() => {
    if (!sim || !(outro ? c.temOutro : c.temArquivo)) return
    const g = guardadas.get(k); if (g) { const [tipo, url] = g.split(' '); return setR({ k, tipo, url }) }
    let viva = true
    pedir<{ tipo: string; dados: string }>(c.pc, 'midia', { id: c.id, mini, outro }, 60000).then(({ tipo, dados }) => {
      const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(dados), (x) => x.charCodeAt(0))], { type: tipo })); guardadas.set(k, tipo + ' ' + url)
      // Imagem na memória do celular: as mais antigas saem.
      if (guardadas.size > 60) { const [v] = guardadas.keys(); URL.revokeObjectURL(guardadas.get(v)!.split(' ')[1]); guardadas.delete(v) }
      if (viva) setR({ k, tipo, url })
    }).catch((e) => { if (viva) setR({ k, erro: (e as Error).message }) })
    return () => { viva = false }
  }, [k, sim]) // eslint-disable-line react-hooks/exhaustive-deps
  return r.k === k ? r : {} // passou de cartão: a imagem do anterior não serve
}
const Imagem = ({ c, sim, mini, outro }: { c: Cartao; sim: boolean; mini?: boolean; outro?: boolean }) => {
  const m = useMidia(c, sim, mini, outro)
  if (m.erro) return <p className="fraco">{m.erro}</p>
  if (!m.url) return <Icone n="iniciando" />
  if (m.tipo!.startsWith('video/')) return <video src={m.url} controls={!mini} playsInline muted={mini} />
  if (m.tipo!.startsWith('audio/')) return mini ? <Icone n="som" /> : <audio src={m.url} controls />
  return <img src={m.url} alt={outro ? 'Depois' : c.titulo} />
}
function Corpo({ c, sim, mini = false }: { c: Cartao; sim: boolean; mini?: boolean }) {
  if (c.tipo === 'paleta') return <div className="paleta">{c.cores?.map((x) => <span key={x} style={{ background: x }}>{!mini && <code>{x}</code>}</span>)}</div>
  if (c.tipo === 'texto') return <p className="escrito">{c.texto}</p>
  if (c.tipo === 'link') return mini ? <Icone n="irPara" /> : /^https?:\/\//.test(c.endereco ?? '') ? <a className="bt" href={c.endereco} target="_blank" rel="noopener noreferrer"><Icone n="irPara" />Abrir o endereço</a> : <p>{c.endereco}</p>
  if (c.tipo === 'comparacao') return mini ? <Imagem c={c} sim={sim} mini outro /> : <div className="antes"><figure><figcaption>Antes</figcaption><Imagem c={c} sim={sim} /></figure><figure><figcaption>Depois</figcaption><Imagem c={c} sim={sim} outro /></figure></div>
  if (c.temArquivo) return <Imagem c={c} sim={sim} mini={mini} />
  return mini ? <Icone n="computador" /> : <Vazio icone="computador">É uma página viva: abre no quadro do computador. Dá para responder daqui.</Vazio>
}
function Miniatura({ c }: { c: Cartao }) {
  const el = useRef<HTMLButtonElement>(null), [vista, setVista] = useState(false)
  useEffect(() => { const o = new IntersectionObserver(([x]) => { if (x.isIntersecting) { setVista(true); o.disconnect() } }, { rootMargin: '200px' }); o.observe(el.current!); return () => o.disconnect() }, [])
  return <button type="button" ref={el} className="mini" style={{ ['--cor' as string]: c.projeto?.cor ?? 'var(--line)' }} onClick={() => abrir({ q: 'cartao', id: c.id })}>
    <span className="arte"><Corpo c={c} sim={vista} mini /></span><b>{c.titulo}</b><small>{c.veredito && <Icone n={c.veredito === 'aprovado' ? 'aprovar' : 'rejeitar'} />}{c.projeto?.nome ?? 'Seu'}, {haQuanto(c.criado)}</small></button>
}
const cartoesDe = (s: ReturnType<typeof useCentral>) => { const vistos = new Set<string>(); return visiveis(s).flatMap((c) => c.dados?.cartoes ?? []).filter((c) => !vistos.has(c.id) && vistos.add(c.id)).sort((a, b) => b.criado - a.criado) }
export function Quadro() {
  const s = useCentral(), l = cartoesDe(s)
  return <main>{!s.demo && !souConvidado() && <Acao icone="mais" aoTocar={() => abrir({ q: 'enviar' })}>Pôr foto, arquivo ou recado</Acao>}{l.length ? <div className="grade">{l.map((c) => <Miniatura key={c.pc + c.id} c={c} />)}</div> : <Vazio icone="quadro">O quadro está vazio. O que os terminais publicarem aparece aqui.</Vazio>}</main>
}

const VAZIO = { id: '', pc: '', versao: 0 } as Cartao
/** Um cartão por vez, tela cheia; o dedo passa ao próximo. */
export function UmCartao({ id, riscando = false }: { id: string; riscando?: boolean }) {
  const s = useCentral(), l = cartoesDe(s), rolo = useRef<HTMLElement>(null), [i, setI] = useState(() => Math.max(0, l.findIndex((c) => c.id === id))), c = l[Math.min(i, l.length - 1)]
  const [texto, setTexto] = useState<string | null>(null), [risco, setRisco] = useState<string | null>(null), [feito, setFeito] = useState<{ k: string; v: string } | null>(null)
  const { ouvindo, falar, cancelar } = useDitado(c?.pc ?? null, c ? [c.titulo] : [], setTexto), k = c ? `${c.id} ${c.versao}` : '', imagem = useMidia(c ?? VAZIO, c?.tipo === 'imagem')
  useEffect(() => { const r = rolo.current; if (r) r.scrollLeft = i * r.clientWidth }, [riscando]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!c) return <><Topo titulo="Quadro" /><main><Vazio icone="quadro">Esse cartão saiu do quadro.</Vazio></main></>
  // A resposta já dada fica marcada. Tocar de novo sem nada novo não manda outra (22/12/2026: chegou em dobro, com 3 s de diferença).
  const dado = feito?.k === k ? feito.v : c.veredito
  const responder = async (veredito: 'aprovado' | 'rejeitado' | null) => {
    if (veredito && veredito === dado && !texto?.trim() && !risco) return dizerNaTela(`Já estava ${dado}. Para mandar outra coisa, comente.`)
    // Computador de antes do risco responderia sem ele, calado: as regras de aviso chegaram na mesma versão.
    if (risco && !s.demo && !(await pedir<{ regras?: unknown }>(c.pc, 'avisos')).regras) throw new Error('O risco pede a FAY nova no computador. Feche e abra a janela dela. Nada foi enviado.')
    const r = await pedir<{ foi: string | null }>(c.pc, 'responderCartao', { id: c.id, veredito, comentario: texto ?? '', ...(risco && { risco }) }, 90000); if (veredito) setFeito({ k, v: veredito }); setTexto(null); setRisco(null); vibrar(20)
    dizerNaTela(r?.foi ? 'Resposta entregue ao terminal.' : 'Resposta guardada. O terminal que publicou já foi fechado.')
  }
  if (riscando && imagem.url) return <Riscar url={imagem.url} titulo={c.titulo} aoDesistir={voltar} aoPronto={(d) => { setRisco(d); voltar() }} />
  return <><Topo titulo={c.titulo} cor={c.projeto?.cor} sobre={`${c.projeto?.nome ?? 'Seu'}, ${i + 1} de ${l.length}${dado ? ', ' + dado : ''}`}>{imagem.url && !souConvidado() && <button type="button" className="ic" aria-label="Riscar em cima" aria-pressed={!!risco} onClick={() => { cancelar(); abrir({ q: 'cartao', id, risca: true }) }}><Icone n="editar" /></button>}</Topo>
    <main className="pagina" ref={rolo} onScroll={(e) => { const n = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth); if (n !== i) { setI(n); setTexto(null); setRisco(null); cancelar() } }}>
      {l.map((x, n) => <section key={x.pc + x.id} aria-hidden={n !== i}><div className="arte">{Math.abs(n - i) < 2 && <Corpo c={x} sim />}</div>{Math.abs(n - i) < 2 && <>{x.nota && <p>{x.nota}</p>}{x.respostas.filter((r) => r.comentario).map((r) => <p key={r.quando} className="fraco">{r.por ? 'Fay' : 'Você'}: {r.comentario}</p>)}</>}</section>)}
    </main>
    {risco && <div className="anexos"><button type="button" aria-label="Tirar o risco" onClick={() => setRisco(null)}><img src={'data:image/jpeg;base64,' + risco} alt="Seu risco" /><i><Icone n="fechar" /></i></button></div>}
    {(texto !== null || risco) && <div className="pe comentario"><textarea className="campo" rows={3} value={texto ?? ''} placeholder={ouvindo ? 'Ouvindo' : 'O que você achou'} aria-label="Comentário" onChange={(e) => setTexto(e.target.value)} /><div><Acao icone={ouvindo ? 'parar' : 'microfone'} rotulo={ouvindo ? 'Parar de ouvir' : 'Falar'} aoTocar={() => { falar(texto ?? '') }} /><Acao icone="enviar" rotulo="Mandar só o comentário" disabled={(!texto?.trim() && !risco) || ouvindo} aoTocar={() => responder(null)} /></div></div>}
    {!souConvidado() && <div className="pe tres"><Acao icone="rejeitar" disabled={ouvindo} aria-pressed={dado === 'rejeitado'} aoTocar={() => responder('rejeitado')}>{dado === 'rejeitado' ? 'Rejeitado' : 'Rejeitar'}</Acao><Acao icone="comentar" aria-pressed={texto !== null} aoTocar={() => { if (texto === null) { setTexto(''); falar('') } else { cancelar(); setTexto(null) } }}>{texto === null ? 'Falar' : 'Desistir'}</Acao><Acao icone="aprovar" forte disabled={ouvindo} aria-pressed={dado === 'aprovado'} aoTocar={() => responder('aprovado')}>{dado === 'aprovado' ? 'Aprovado' : 'Aprovar'}</Acao></div>}</>
}
