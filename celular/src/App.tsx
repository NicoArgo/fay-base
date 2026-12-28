import { useEffect, useRef, useState } from 'react'
import { dito, dizerDe, ondeFica } from '../../web/src/comando'
import { Icone, Naipes } from '../../web/src/icones'
import { aoEvento, comecar, falhou, parear, souConvidado, useCentral, type Terminal } from './central'
import { Entrar } from './Convidado'
import { Falar, abrirFala } from './Falar'
import { Julgar } from './Julgar'
import { LerQr } from './LerQr'
import { Acoes, Enviar, ComoEsta, Prontos, Retomar, Revisar } from './Acoes'
import { Ajustes, NOME_DA_ABA } from './Ajustes'
import { Agentes, Computadores, Memoria, Painel, sairDaDemonstracao } from './Painel'
import { Acao, Vazio, vibrar } from './Pecas'
import { ESPADAS, destravar, prefs, usePrefs, type DaEspada } from './preferencias'
import { Quadro, UmCartao } from './Quadro'
import { abrir, irPara, useRota, type Aba, type Tela } from './rota'
import { Agora, Novo, Terminais, UmTerminal, prefereOuvir, todos, ultimoUsado } from './Terminais'
import { acordarSom, dizer } from './voz'

/** As abas de quem foi convidado: sem painel, memória nem voz, que são do dono. */
const DO_CONVIDADO: Aba[] = ['agora', 'terminais', 'quadro']
const CORPO = { agora: Agora, terminais: Terminais, quadro: Quadro, painel: Painel, memoria: Memoria, agentes: Agentes }
const Espada = () => <svg className="espada" viewBox="0 0 64 64" aria-hidden="true"><Naipes /></svg>
function UmaTela({ t }: { t: Tela }) {
  switch (t.q) {
    case 'terminal': return <UmTerminal key={t.pc + t.t} pc={t.pc} t={t.t} />
    case 'cartao': return <UmCartao key="cartao" id={t.id} riscando={t.risca} />
    case 'falar': return <Falar key={t.alvo?.t ?? 'fay'} alvo={t.alvo} />
    case 'novo': return <Novo pedido={t.pedido} pasta={t.pasta} falar={t.falar} />
    case 'ler': return <LerQr />
    case 'ajustes': return <Ajustes key={t.parte} parte={t.parte} />
    case 'acoes': return <Acoes pc={t.pc} t={t.t} />
    case 'revisar': return <Revisar pc={t.pc} t={t.t} />
    case 'prontos': return <Prontos />
    case 'resumo': return <ComoEsta />
    case 'enviar': return <Enviar />
    case 'retomar': return <Retomar />
    case 'julgar': return <Julgar />
    case 'memoria': return <Memoria />
    case 'agentes': return <Agentes />
  }
}

function daEspada(q: DaEspada) {
  if (q === 'novo') return abrir({ q: 'novo', falar: true })
  if (q === 'prontos') return abrir({ q: 'prontos' })
  const u = q === 'ultimo' ? ultimoUsado() : null; abrirFala(u && { pc: u.pc, t: u.id })
}
function BotaoDaEspada() {
  const p = usePrefs(), espera = useRef<ReturnType<typeof setTimeout>>(undefined), segurou = useRef(false), solta = () => clearTimeout(espera.current)
  useEffect(() => solta, [])
  return <button type="button" className="fala" aria-label={p.toque === 'fay' ? 'Falar' : ESPADAS.find(([k]) => k === p.toque)![1]} onContextMenu={(e) => e.preventDefault()}
    onPointerDown={() => { segurou.current = false; solta(); espera.current = setTimeout(() => { segurou.current = true; vibrar(30); daEspada(p.segurar) }, 450) }} onPointerUp={solta} onPointerCancel={solta} onPointerLeave={solta}
    onClick={() => { solta(); if (!segurou.current) daEspada(p.toque) }}><Espada /></button>
}

type Instalar = Event & { prompt: () => Promise<unknown> }
let instalar: Instalar | null = null; const quemInstala = new Set<() => void>()
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); instalar = e as Instalar; for (const f of quemInstala) f() })
const instalado = () => matchMedia('(display-mode: standalone)').matches
function BotaoInstalar() {
  const [, mexe] = useState(0); useEffect(() => { const f = () => mexe((n) => n + 1); quemInstala.add(f); return () => { quemInstala.delete(f) } }, [])
  if (instalado()) return null
  return instalar ? <Acao icone="mais" aoTocar={async () => { await instalar!.prompt(); instalar = null; mexe((n) => n + 1) }}>Instalar o aplicativo</Acao> : <p className="fraco">Para instalar: menu do Chrome, Instalar aplicativo.</p>
}

function Trancado({ aoAbrir }: { aoAbrir: () => void }) {
  const tentar = async () => { if (await destravar()) aoAbrir() }
  return <div className="casca"><main className="centro"><Espada /><h1 className="letreiro">Fay</h1><Acao icone="aprovar" forte aoTocar={tentar}>Destravar</Acao></main></div>
}

export function App() {
  const s = useCentral(), r = useRota(), { barra } = usePrefs(), [travado, setTravado] = useState(!!prefs().trava), saiu = useRef(0)
  useEffect(() => {
    comecar().then(() => {
      const qr = location.hash.match(/^#parear=(.+)$/)?.[1], q = new URLSearchParams(location.search)
      if (location.hash || location.search) history.replaceState(history.state, '', '/') // o segredo do QR não fica no histórico
      if (qr) parear(qr).catch(falhou)
      else if (q.get('t')) abrir({ q: 'terminal', pc: q.get('pc') ?? '', t: q.get('t')! })
      else if (q.get('falar')) abrirFala()
      else if (q.get('partilha')) abrir({ q: 'enviar' })
      else if (q.get('novo')) abrir({ q: 'novo', falar: true })
    }).catch(falhou)
    const novo = () => { const qr = location.hash.match(/^#parear=(.+)$/)?.[1]; if (qr) { history.replaceState(history.state, '', '/'); parear(qr).catch(falhou) } }
    const olhar = () => { if (document.hidden) saiu.current = Date.now(); else if (prefs().trava && saiu.current && Date.now() - saiu.current >= prefs().travaDepois * 60000) setTravado(true) }
    const doAviso = (e: MessageEvent) => { if (e.data?.abrir?.t) abrir({ q: 'terminal', ...e.data.abrir }) }
    addEventListener('hashchange', novo); document.addEventListener('visibilitychange', olhar); navigator.serviceWorker?.addEventListener('message', doAviso)
    return () => { removeEventListener('hashchange', novo); document.removeEventListener('visibilitychange', olhar); navigator.serviceWorker?.removeEventListener('message', doAviso) }
  }, [])
  // Ela conta, com o aplicativo aberto, o que terminou e o que espera. Dentro da tela de fala quem fala é a tela.
  const naFala = r.telas.at(-1)?.q === 'falar', calada = useRef(false); calada.current = naFala || travado || souConvidado()
  useEffect(() => {
    const antes = new Map<string, string>()
    return aoEvento((m, pc) => {
      if (m.ev === 'fala' && !calada.current && !document.hidden && prefereOuvir(String(m.t))) dizer(String(m.texto), pc).catch(() => {})
      if (m.ev !== 'terminal') return
      const t = m.t as Terminal, de = antes.get(t.id); antes.set(t.id, t.estado)
      if (de === undefined && t.estado !== 'terminou' && t.estado !== 'espera') return
      if (de === t.estado || calada.current || document.hidden || !prefereOuvir(t.id)) return
      const onde = ondeFica({ projeto: t.projeto.nome, titulo: t.titulo }, todos().filter((x) => x.projeto.pasta === t.projeto.pasta).length > 1)
      const diz = t.estado === 'terminou' ? (t.fala ? dizerDe(onde, t.fala, false) : dito('terminou', onde)) : t.estado === 'espera' ? dito(t.permissoes?.[0]?.texto ? 'permissao' : 'espera', onde) : t.estado === 'erro' ? dito('erro', onde) : ''
      if (diz) dizer(diz, pc).catch(() => {})
    })
  }, [])

  if (!s.pronto) return <div className="casca" />
  if (travado) return <Trancado aoAbrir={() => { saiu.current = 0; setTravado(false) }} />
  const aviso = s.avisoNaTela && <div key={s.avisoNaTela.n} className={'aviso' + (s.avisoNaTela.ruim ? ' ruim' : '')} role="status">{s.avisoNaTela.texto}{s.avisoNaTela.acao && <button type="button" className="bt" onClick={s.avisoNaTela.acao.f}>{s.avisoNaTela.acao.nome}</button>}</div>
  if (!s.demo && !s.pcs.length && r.telas.at(-1)?.q === 'ler') return <div className="casca"><LerQr />{aviso}</div>
  if (!s.demo && !s.pcs.length) return <div className="casca"><main className="centro"><Espada /><h1 className="letreiro">Fay</h1>
    {s.pareando ? <Vazio icone="iniciando">{s.pareando}. Deixe o QR aberto na tela.</Vazio> : <><p>No computador, abra a FAY em Preferências, Celular, e toque em Parear um celular.</p><Acao icone="enquadrar" forte aoTocar={() => abrir({ q: 'ler' })}>Ler o QR</Acao><BotaoInstalar /></>}</main>{aviso}</div>
  const conv = souConvidado(), aba = conv && !DO_CONVIDADO.includes(r.aba) ? 'agora' : r.aba, abas = conv ? DO_CONVIDADO : barra, falta = conv && s.pcs.some((c) => c.dados?.convidado && !c.dados.convidado.entrou)
  const tela = falta && r.telas.at(-1)?.q !== 'ajustes' ? undefined : r.telas.at(-1), Corpo = falta ? Entrar : CORPO[aba], semNada = s.pcs.every((c) => !c.dados) && !s.demo
  return <div className={'casca' + (s.demo ? ' demo' : '')} onPointerDown={acordarSom}>
    {s.demo && <button type="button" className="faixa-demo" onClick={() => sairDaDemonstracao()}><Icone n="mostrar" />Demonstração<span>Sair</span></button>}
    {tela ? <UmaTela t={tela} /> : <>
      {aba !== 'memoria' && aba !== 'agentes' && <header className="topo"><b className="letreiro">Fay</b>{s.demo ? null : <Computadores />}{conv && <button type="button" className="ic" aria-label="Preferências" onClick={() => abrir({ q: 'ajustes' })}><Icone n="ajustes" /></button>}</header>}
      {semNada ? <main>{s.pcs.every((c) => c.estado === 'conectando') || s.pcs.some((c) => c.estado === 'ligado' && c.nucleo) ? <Vazio icone="iniciando">Ligando aos computadores.</Vazio> : <Painel />}{!instalado() && <BotaoInstalar />}</main> : <Corpo />}
      {!falta && <nav aria-label="Principal" className={conv ? 'inteira' : undefined}>{(conv ? [abas] : [barra.slice(0, Math.ceil(barra.length / 2)), null, barra.slice(Math.ceil(barra.length / 2))]).map((l, i) => (l ? <div key={i}>{l.map((a) => <button type="button" key={a} aria-current={aba === a ? 'page' : undefined} onClick={() => irPara(a)}><Icone n={NOME_DA_ABA[a][1]} />{NOME_DA_ABA[a][0]}</button>)}</div> : <BotaoDaEspada key="fala" />))}</nav>}</>}
    {s.pareando && <div className="aviso" role="status">{s.pareando}.</div>}{aviso}
  </div>
}
