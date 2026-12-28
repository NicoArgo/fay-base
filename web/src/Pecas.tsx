import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useJanelaDeCima } from './camada'
import { Icone, Virada, type NomeDeIcone } from './icones'
import { ListaViva } from './ListaViva'
import { correrRealce, MARCADO, passarLuz, tremer } from './movimento'
import { tempoDeSegurar } from './preferencias'
import { abrirAtualizacao, ICONE_DO_ESTADO, NUCLEO_ANTIGO, PALAVRA, type Estado } from './nucleo'

type Fase = '' | 'indo' | 'ok' | 'falha'
/** Botão de ação que leva tempo: mostra que recebeu, que está indo e como acabou. O texto não muda, para nada pular. */
export function Acao({ icone, children, aoClicar, aoErro, className = 'botao', disabled, ...resto }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { icone: NomeDeIcone; children: ReactNode; aoClicar: () => unknown; aoErro?: (e: Error) => void }) {
  const [fase, setFase] = useState<Fase>('')
  const vivo = useRef(true), ocupado = useRef(false)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])
  useEffect(() => { if (fase !== 'ok' && fase !== 'falha') return; const r = setTimeout(() => setFase(''), 1400); return () => clearTimeout(r) }, [fase])
  const clicar = async () => {
    if (ocupado.current) return
    ocupado.current = true
    const por = (f: Fase) => { if (vivo.current) setFase(f) }
    // Rápido demais para se ver não pisca "indo".
    const demora = setTimeout(() => por('indo'), 120)
    try { const p = aoClicar(); if (p instanceof Promise) { await p; por('ok') } } catch (e) { por('falha'); aoErro?.(e as Error) } finally { clearTimeout(demora); ocupado.current = false }
  }
  return <button {...resto} className={className} disabled={disabled} data-fase={fase || undefined} aria-busy={fase === 'indo'} onClick={clicar}><Icone n={fase === 'indo' ? 'trabalhando' : fase === 'ok' ? 'aprovar' : fase === 'falha' ? 'erro' : icone} />{children}</button>
}

/** Botão do que corta trabalho ou apaga: só age depois de segurado, com o preenchimento à vista. O dono fechou todos os terminais
    num clique sem querer (23/12/2026), e confirmar com um segundo clique no mesmo lugar não protege do clique duplo.
    Solto antes, treme e chama `aoSoltar`, que diz o que fazer. `direto`: agora não há o que perder, e um clique basta. */
export function Segurar({ icone, children, aoFazer, aoSoltar, direto, controle, className = 'botao perigo', ...resto }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { icone: NomeDeIcone; children?: ReactNode; aoFazer: () => unknown; aoSoltar?: () => void; direto?: boolean; controle?: { current: ((tecla: string) => void) | null } }) {
  const [prazo, setPrazo] = useState(0)
  const botao = useRef<HTMLButtonElement>(null), relogio = useRef(0), tecla = useRef(''), segurou = useRef(false), agora = useRef({ aoFazer, aoSoltar })
  agora.current = { aoFazer, aoSoltar }
  const parar = () => { const ia = !!relogio.current; clearTimeout(relogio.current); relogio.current = 0; tecla.current = ''; setPrazo(0); return ia }
  const largar = () => { if (parar()) { tremer(botao.current); agora.current.aoSoltar?.() } }
  const comecar = (k = '') => {
    if (relogio.current) return
    const ms = tempoDeSegurar()
    tecla.current = k; setPrazo(ms)
    relogio.current = window.setTimeout(() => { parar(); agora.current.aoFazer() }, ms)
  }
  useEffect(() => {
    // Na janela, e não no botão: Delete vem da lista, e o Ctrl da seleção pode subir no meio sem cancelar.
    const subiu = (e: KeyboardEvent) => { if (tecla.current && e.key === tecla.current) largar() }
    window.addEventListener('keyup', subiu); window.addEventListener('blur', parar)
    return () => { window.removeEventListener('keyup', subiu); window.removeEventListener('blur', parar); clearTimeout(relogio.current) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { if (!controle) return; controle.current = (k) => { if (direto) aoFazer(); else comecar(k) }; return () => { controle.current = null } })
  return <button {...resto} ref={botao} className={className + ' segurar'} data-segurando={prazo ? '' : undefined}
    onPointerDown={(e) => { segurou.current = !direto; if (!direto && e.button === 0) comecar() }} onPointerUp={largar} onPointerLeave={largar} onPointerCancel={parar} onBlur={parar}
    onKeyDown={(e) => { if (direto || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); segurou.current = true; if (!e.repeat) comecar(e.key) }}
    onClick={() => { if (direto && !segurou.current) aoFazer(); segurou.current = false }}><Icone n={icone} />{children}{prazo > 0 && <i className="enche" aria-hidden="true" style={{ '--prazo': prazo + 'ms' } as object} />}</button>
}

/** O que não deu, com a saída quando ela é atualizar. */
export const Falha = ({ children }: { children: string }) => <><p className="erro" role="alert">{children}</p>{children === NUCLEO_ANTIGO && <div className="acoes"><button className="botao" onClick={abrirAtualizacao}><Icone n="reiniciar" />Atualizar</button></div>}</>

/** Fileira de abas ou de opções: a cada troca o realce corre da antiga até a nova. */
export function Abas(resto: HTMLAttributes<HTMLDivElement>) {
  const caixa = useRef<HTMLDivElement>(null)
  useRealce(caixa)
  return <div {...resto} ref={caixa} />
}
export function useRealce(caixa: { current: HTMLElement | null }) {
  const antes = useRef<Element | null>(null)
  useLayoutEffect(() => {
    const el = caixa.current?.querySelector(MARCADO) ?? null, de = antes.current
    antes.current = el
    if (el && de && de !== el && de.isConnected) correrRealce(caixa.current!, de.getBoundingClientRect(), el.getBoundingClientRect())
  })
}

/** Ícone e palavra do estado; a cada troca o novo assenta com um salto. */
export function Situacao({ estado, classe = '', children }: { estado: Estado; classe?: string; children?: ReactNode }) {
  // Só de trabalhando para terminou, visto acontecer: abrir a FAY com terminais já prontos não anima nada.
  const antes = useRef(estado), virou = useRef(false)
  if (antes.current !== estado) { virou.current = antes.current === 'trabalhando' && estado === 'terminou'; antes.current = estado }
  return <small key={estado} className={classe + ' situacao' + (virou.current ? '' : ' troca')}>{virou.current ? <Virada /> : <Icone n={ICONE_DO_ESTADO[estado]} />}<span>{PALAVRA[estado]}{children}</span></small>
}
/** O que o próprio terminal mostra ao mudar: luz que passa quando termina, tremor quando para com erro. */
export function Sinal({ estado }: { estado: Estado }) {
  const luz = useRef<HTMLElement>(null), antes = useRef(estado)
  useEffect(() => {
    if (antes.current === estado) return
    antes.current = estado
    if (estado === 'terminou') passarLuz(luz.current)
    if (estado === 'erro') tremer(luz.current?.closest('.painel, .item'))
  }, [estado])
  return <i className="luz-que-passa" ref={luz} aria-hidden="true" />
}

/** Lugar reservado com a mesma altura da linha que vai chegar. Só aparece se a espera passar de um terço de segundo. */
export const Esqueleto = ({ linhas = 6, classe = 'linha', dizer }: { linhas?: number; classe?: string; dizer: string }) => (
  <div className="esqueletos" role="status" aria-label={dizer}>{Array.from({ length: linhas }, (_, i) => <div key={i} className={classe + ' esqueleto'}><i style={{ width: 45 + ((i * 17) % 35) + '%' }} /></div>)}</div>
)

export type Aviso = { id: number; texto: string; tipo: 'info' | 'falha' | 'feito'; desfazer?: () => unknown; prazo?: number; saindo?: boolean; /** O que ainda falta decidir sobre o que acabou de acontecer. */ outro?: { nome: string; icone: NomeDeIcone; fazer: () => unknown } }
export function Avisos({ avisos, tirar, onde }: { /** o modo que tem barra embaixo guarda um lugar para eles: por cima, tapavam o Aprovar (medido em 27/12/2026) */ onde?: HTMLElement | null; avisos: Aviso[]; tirar: (id: number) => void }) {
  const caixa = useRef<HTMLDivElement>(null), deCima = useJanelaDeCima()
  // Com uma janela aberta eles moram nela: atrás do véu, o erro não se lia e o Desfazer não se clicava (vistoria de 24/12/2026, M15).
  // Como popover: a animação da janela prenderia o `fixed` ao rodapé dela, e o aviso tapava os botões enquanto ela abria.
  useLayoutEffect(() => { if (deCima) caixa.current!.showPopover() }, [deCima])
  const lista = <ListaViva alvo={caixa} ids={avisos.map((a) => String(a.id))} semSaida><div className="avisos" ref={caixa} popover={deCima ? 'manual' : undefined}>{avisos.map((a) => (
    <div key={a.id} data-vivo={a.id} className={'aviso ' + a.tipo + (a.saindo ? ' saindo' : '')} role={a.tipo === 'falha' ? 'alert' : 'status'}>
      <Icone n={a.tipo === 'falha' ? 'erro' : a.tipo === 'feito' ? 'aprovar' : 'informacao'} /><span>{a.texto}</span>
      {a.texto.endsWith(NUCLEO_ANTIGO) && <button className="botao" onClick={() => { tirar(a.id); abrirAtualizacao() }}><Icone n="reiniciar" />Atualizar</button>}
      {a.outro && <button className="botao" onClick={() => { tirar(a.id); a.outro!.fazer() }}><Icone n={a.outro.icone} />{a.outro.nome}</button>}
      {a.desfazer && <button className="botao" onClick={() => { tirar(a.id); a.desfazer!() }}><Icone n="desfazer" />Desfazer</button>}
      <button className="botao-icone" aria-label="Dispensar" onClick={() => tirar(a.id)}><Icone n="fechar" /></button>
      {a.desfazer && <i className="prazo" style={{ '--prazo': a.prazo + 'ms' } as object} />}
    </div>))}
  </div></ListaViva>
  const lugar = deCima ?? onde
  return lugar ? createPortal(lista, lugar) : lista
}

export const nivel = (n: number | null) => (n === null ? 'sem' : n >= 90 ? 'alto' : n >= 70 ? 'medio' : 'bom')
/** Barra com o número escrito: a cor só reforça. Sem leitura não é zero, é "indisponível". */
export function Barra({ nome, valor, diz, dica, agente }: { nome: string; valor: number | null; diz?: string; dica?: string; agente?: string }) {
  return (
    <div className={'medidor ' + nivel(valor)} data-agente={agente} title={dica}>
      <span className="medidor-nome">{nome}</span><span className="medidor-valor">{diz ?? (valor === null ? 'indisponível' : valor + '%')}</span>
      <div className="trilho" role="meter" aria-label={nome} aria-valuemin={0} aria-valuemax={100} aria-valuenow={valor ?? undefined} aria-valuetext={valor === null ? 'indisponível' : valor + '%'}><i style={{ width: (valor ?? 0) + '%' }} /></div>
    </div>
  )
}
