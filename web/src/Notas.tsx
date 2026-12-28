import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icone, type NomeDeIcone } from './icones'
import { Acao, Segurar } from './Pecas'
import { Janela } from './Janelas'
import { pedir, type Cartao, type TerminalDados } from './nucleo'

export type ItemDoMenu = { icone: NomeDeIcone; nome: string; fazer: () => void; perigo?: boolean; segura?: boolean }
/** Menu do botão direito. Fecha com Esc, clique fora ou escolha; as setas andam. */
export function Menu({ x, y, itens, cores, cor, aoCor, aoFechar }: { x: number; y: number; itens: ItemDoMenu[]; cores?: string[]; cor?: string | null; aoCor?: (c: string | null) => void; aoFechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [em, setEm] = useState({ left: x, top: y })
  const fechar = useRef(aoFechar)
  fechar.current = aoFechar
  // Perto da borda, abre para dentro da janela.
  useLayoutEffect(() => { const r = ref.current!.getBoundingClientRect(); setEm({ left: Math.max(4, Math.min(x, innerWidth - r.width - 4)), top: Math.max(4, Math.min(y, innerHeight - r.height - 4)) }); ref.current!.querySelector('button')?.focus() }, [x, y])
  useEffect(() => {
    const fora = (e: Event) => { if (!ref.current?.contains(e.target as Node)) fechar.current() }
    const t = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return fechar.current() }
      const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return
      e.preventDefault(); const bs = [...ref.current!.querySelectorAll('button')], i = bs.indexOf(document.activeElement as HTMLButtonElement); bs[(i + d + bs.length) % bs.length].focus()
    }
    const some = () => fechar.current()
    window.addEventListener('pointerdown', fora, true); window.addEventListener('wheel', fora, true); window.addEventListener('keydown', t, true); window.addEventListener('blur', some)
    return () => { window.removeEventListener('pointerdown', fora, true); window.removeEventListener('wheel', fora, true); window.removeEventListener('keydown', t, true); window.removeEventListener('blur', some) }
  }, [])
  return (
    <div className="menu" role="menu" ref={ref} style={em} onContextMenu={(e) => e.preventDefault()}>
      {itens.map((i) => i.segura ? <Segurar key={i.nome} role="menuitem" className="perigo" icone={i.icone} aoFazer={() => { aoFechar(); i.fazer() }}>{i.nome}<small className="segure">segure</small></Segurar> : <button key={i.nome} role="menuitem" className={i.perigo ? 'perigo' : undefined} onClick={() => { aoFechar(); i.fazer() }}><Icone n={i.icone} />{i.nome}</button>)}
      {cores && aoCor && <div className="menu-cores" role="group" aria-label="Cor">{[null, ...cores].map((k) => <button key={k ?? 'projeto'} role="menuitemradio" aria-checked={(cor ?? null) === k} aria-label={k ? 'Cor ' + k : 'Cor do projeto'} title={k ? undefined : 'Cor do projeto'} style={{ '--cor': k ?? 'var(--faint)' } as object} onClick={() => { aoFechar(); aoCor(k) }} />)}</div>}
    </div>
  )
}

/** Escreve ali mesmo e grava sozinha, meio segundo depois da última tecla e ao sair. `travada`: a voz está escrevendo nela. */
export function TextoDaNota({ c, foco, travada, aoErro, aoVazia }: { c: Cartao; foco: boolean; travada: boolean; aoErro: (e: Error) => void; aoVazia: () => void }) {
  const [v, setV] = useState(c.texto ?? '')
  const ref = useRef<HTMLTextAreaElement>(null), valor = useRef(v), sujo = useRef(false), relogio = useRef(0)
  // O que chega do núcleo não passa por cima do que ele está digitando.
  useEffect(() => { if (!sujo.current) { valor.current = c.texto ?? ''; setV(valor.current) } }, [c.texto])
  useEffect(() => { if (foco) ref.current?.focus() }, [foco])
  useEffect(() => { if (travada && ref.current) ref.current.scrollTop = ref.current.scrollHeight }, [travada, v])
  const gravar = () => {
    clearTimeout(relogio.current); if (!sujo.current) return
    const texto = valor.current
    pedir('editarNota', { id: c.id, texto }).then(() => { if (valor.current === texto) sujo.current = false }).catch(aoErro)
  }
  const ultimo = useRef(gravar)
  ultimo.current = gravar
  useEffect(() => () => ultimo.current(), [])
  return <textarea ref={ref} className="nota-texto" aria-label="Texto da nota" placeholder={travada ? 'Pode falar.' : 'Escreva aqui.'} value={v} readOnly={travada} spellCheck={false}
    onChange={(e) => { valor.current = e.target.value; setV(e.target.value); sujo.current = true; clearTimeout(relogio.current); relogio.current = window.setTimeout(() => ultimo.current(), 500) }}
    onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.currentTarget.blur() } }}
    onBlur={(e) => { gravar(); if (!valor.current.trim() && !travada && !e.currentTarget.closest('.folha')?.contains(e.relatedTarget)) aoVazia() }} />
}

type Caixa = { x: number; y: number; w: number; h: number }
/** Onde a reta que vai ao centro do outro sai desta caixa. */
export function naBorda(a: Caixa, b: { x: number; y: number }) {
  const cx = a.x + a.w / 2, cy = a.y + a.h / 2, dx = b.x - cx, dy = b.y - cy
  const k = Math.min(dx ? a.w / 2 / Math.abs(dx) : Infinity, dy ? a.h / 2 / Math.abs(dy) : Infinity, 1)
  return { x: cx + dx * k, y: cy + dy * k }
}
const meio = (a: Caixa) => ({ x: a.x + a.w / 2, y: a.y + a.h / 2 })
/** Uma ligação: reta com ponta. `presa`: a linha do balão ao cartão, tracejada e sem ponta.
    Com `corte`, o mouse por cima abre um vão onde o clique vai quebrar; o alvo tem 18 px na tela em qualquer zoom. */
export function Fio({ de, para, presa, cor, corte }: { de: Caixa; para: Caixa; presa?: boolean; cor?: string | null; corte?: { z: number; ponto: (e: { clientX: number; clientY: number }) => { x: number; y: number }; quebrar: () => void } }) {
  const [vao, setVao] = useState<number | null>(null)
  const a = naBorda(de, meio(para)), b = naBorda(para, meio(de)), g = Math.atan2(b.y - a.y, b.x - a.x)
  const p = (d: number, r: number) => `${b.x - d * Math.cos(g) + r * Math.sin(g)},${b.y - d * Math.sin(g) - r * Math.cos(g)}`
  const abrir = (e: { clientX: number; clientY: number }) => { const q = corte!.ponto(e); setVao(Math.max(0, (q.x - a.x) * Math.cos(g) + (q.y - a.y) * Math.sin(g))) }
  const aberto = corte && vao !== null, meioVao = 8 / (corte?.z ?? 1)
  return <g className={'fio' + (presa ? ' presa' : '') + (aberto ? ' cortando' : '')} style={cor ? { '--cor': cor } as object : undefined}>
    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} style={aberto ? { strokeDasharray: `${Math.max(0, vao - meioVao)} ${meioVao * 2} 99999` } : undefined} />
    {corte && <line className="alvo" x1={a.x} y1={a.y} x2={b.x} y2={b.y} style={{ strokeWidth: 18 / corte.z }} onPointerEnter={abrir} onPointerMove={abrir} onPointerLeave={() => setVao(null)} onClick={corte.quebrar}><title>{presa ? 'Clique para soltar o balão' : 'Clique para quebrar a ligação'}</title></line>}
    {!presa && <polygon points={`${b.x},${b.y} ${p(11, 5)} ${p(11, -5)}`} />}
  </g>
}
/** O nome da ligação, no meio dela. Clicar abre para escrever ou tirar. */
export function NomeDoFio({ de, para, rotulo, aoMudar }: { de: Caixa; para: Caixa; rotulo: string; aoMudar: (r: string | null) => void }) {
  const [v, setV] = useState<string | null>(null)
  const a = naBorda(de, meio(para)), b = naBorda(para, meio(de)), em = { left: (a.x + b.x) / 2, top: (a.y + b.y) / 2 }
  const sair = () => { if (v !== null && v.trim() !== rotulo) aoMudar(v.trim()); setV(null) }
  if (v === null) return <button className={'nome-do-fio' + (rotulo ? '' : ' vazio')} style={em} aria-label={rotulo ? 'Ligação: ' + rotulo : 'Ligação sem nome'} title="Dar nome ou tirar a ligação" onPointerDown={(e) => e.stopPropagation()} onClick={() => setV(rotulo)}>{rotulo}</button>
  return (
    <span className="nome-do-fio aberto" style={em} onPointerDown={(e) => e.stopPropagation()} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) sair() }}>
      <input autoFocus className="campo" aria-label="Nome da ligação" placeholder="Nome, se quiser" maxLength={60} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') sair(); else if (e.key === 'Escape') { e.preventDefault(); setV(null) } }} />
      <button className="botao-icone" aria-label="Tirar a ligação" title="Tirar a ligação" onClick={() => { setV(null); aoMudar(null) }}><Icone n="descartar" /></button>
    </span>
  )
}

/** O que vai ao terminal aparece inteiro antes, e ele pode mudar. Só sai daqui com o clique. */
export function MandarPlano({ id, ts, atual, aoFechar, aoErro, recado }: { id: string; ts: TerminalDados[]; atual: string | null; aoFechar: () => void; aoErro: (e: Error) => void; recado: (s: string) => void }) {
  const [texto, setTexto] = useState<string | null>(null)
  const [t, setT] = useState(ts.some((x) => x.id === atual) ? atual! : ts[0]?.id ?? '')
  const saida = useRef({ aoErro, aoFechar })
  useEffect(() => { pedir<{ texto: string; t: string | null }>('verPlano', { id }).then((p) => { setTexto(p.texto); if (p.t) setT(p.t) }).catch((e) => { saida.current.aoErro(e); saida.current.aoFechar() }) }, [id])
  const x = ts.find((y) => y.id === t)
  return (
    <Janela titulo="Mandar para o terminal" aoFechar={aoFechar} larga>
      <textarea data-foco className="campo" rows={14} aria-label="O que vai ser enviado" value={texto ?? ''} onChange={(e) => setTexto(e.target.value)} />
      <footer>
        <select className="campo" aria-label="Terminal" value={t} onChange={(e) => setT(e.target.value)}>{!ts.length && <option value="">nenhum terminal aberto</option>}{ts.map((y) => <option key={y.id} value={y.id}>{y.projeto.nome}: {y.titulo || 'conversa nova'}</option>)}</select>
        <Acao icone="enviar" className="botao principal" disabled={!texto?.trim() || !t} aoErro={aoErro} aoClicar={() => pedir('mandarPlano', { t, texto }).then(() => { recado(`Mandei para ${x!.projeto.nome}.` + (x!.estado === 'dormindo' ? ' Ele recebe quando você retomar a conversa.' : '')); aoFechar() })}>Mandar</Acao>
      </footer>
    </Janela>
  )
}
