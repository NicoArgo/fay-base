import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icone, type NomeDeIcone } from '../../web/src/icones'
import { criarAnel, type ModoDoDesenho } from '../../web/src/desenho-anel'
import { falhou } from './central'
import { faixas } from './voz'
import { prefs } from './preferencias'
import { useRota, voltar } from './rota'

/** Enquanto a ação corre o botão espera, e a falha aparece escrita. */
export function Acao({ icone, children, aoTocar, forte, perigo, rotulo, disabled, ...resto }: { icone: NomeDeIcone; children?: ReactNode; aoTocar: () => unknown; forte?: boolean; perigo?: boolean; rotulo?: string; disabled?: boolean; 'aria-pressed'?: boolean }) {
  const [indo, setIndo] = useState(false), viva = useRef(true)
  useEffect(() => { viva.current = true; return () => { viva.current = false } }, [])
  return <button type="button" className={'bt' + (forte ? ' forte' : '') + (perigo ? ' perigo' : '') + (children ? '' : ' so')} aria-label={rotulo} aria-busy={indo} disabled={disabled || indo} {...resto}
    onClick={async () => { setIndo(true); try { await aoTocar() } catch (e) { falhou(e) } finally { if (viva.current) setIndo(false) } }}><Icone n={indo ? 'trabalhando' : icone} />{children}</button>
}
export const vibrar = (ms = 20) => { if (prefs().vibra) navigator.vibrate?.(ms) }
export const Topo = ({ titulo, sobre, cor, children }: { titulo: string; sobre?: ReactNode; cor?: string; children?: ReactNode }) => {
  // Memória e Agentes também podem morar na barra, e aí não há para onde voltar.
  const dentro = useRota().telas.length > 0
  return <header className="topo sub" style={{ ['--cor' as string]: cor ?? 'var(--line)' }}>{dentro ? <button type="button" className="ic" aria-label="Voltar" onClick={voltar}><Icone n="anterior" /></button> : <span className="ic" />}<div className="nome"><h1>{titulo}</h1>{sobre && <small>{sobre}</small>}</div>{children}</header>
}
export const Vazio = ({ icone, children }: { icone: NomeDeIcone; children: ReactNode }) => <div className="vazio"><Icone n={icone} /><p>{children}</p></div>

export function Anel({ modo }: { modo: ModoDoDesenho }) {
  const tela = useRef<HTMLCanvasElement>(null), qual = useRef(modo); qual.current = modo
  useEffect(() => {
    const c = tela.current!, k = Math.min(3, devicePixelRatio); c.width = c.height = 336 * k
    const css = getComputedStyle(document.documentElement), cor = (n: string) => css.getPropertyValue(n).trim(), cores = { accent: cor('--accent'), lilas: cor('--lilas'), ground: cor('--ground'), ink: cor('--ink'), dora: document.documentElement.dataset.quem === 'dora' }
    const desenhar = criarAnel(c, true); let id = 0
    const passo = (ms: number) => { desenhar(ms, qual.current, faixas(), cores); id = requestAnimationFrame(passo) }
    id = requestAnimationFrame(passo); return () => cancelAnimationFrame(id)
  }, [])
  return <canvas ref={tela} className="anel" aria-hidden="true" />
}

const linha = (s: string): ReactNode[] => s.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/).map((p, i) => {
  if (/^`.+`$/.test(p)) return <code key={i}>{p.slice(1, -1)}</code>
  if (/^\*\*.+\*\*$/.test(p)) return <b key={i}>{p.slice(2, -2)}</b>
  const l = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/); if (l) return /^https:\/\//.test(l[2]) ? <a key={i} href={l[2]} target="_blank" rel="noopener noreferrer">{l[1]}</a> : l[1]
  return p
})
/** O Markdown que os agentes escrevem, no que faz diferença para ler. Vira elemento, nunca HTML: o texto não é de confiança. */
export function Texto({ children }: { children: string }) {
  return <>{children.split(/(```[\s\S]*?(?:```|$))/).map((b, i) => {
    if (b.startsWith('```')) return <pre key={i}>{b.replace(/^```[^\n]*\n?/, '').replace(/```$/, '').trimEnd()}</pre>
    return b.split(/\n{2,}/).filter((p) => p.trim()).map((p, j) => {
      const ls = p.split('\n').filter((x) => x.trim()), k = i + '-' + j
      if (ls.length > 1 && ls.every((x) => /^\s*\|/.test(x))) return <pre key={k}>{ls.filter((x) => !/^[\s|:-]+$/.test(x)).map((x) => x.replace(/^\s*\|\s*|\s*\|\s*$/g, '').replace(/\*\*|`/g, '')).join('\n')}</pre>
      return <div key={k} className="par">{ls.map((x, n) => { const t = x.match(/^#+\s+(.*)/), m = x.match(/^\s*(?:[-*]|(\d+)[.)])\s+(.*)/); return t ? <b key={n} className="lin">{linha(t[1])}</b> : m ? <span key={n} className="lin item"><i>{m[1] ? m[1] + '.' : '-'}</i><span>{linha(m[2])}</span></span> : <span key={n} className="lin">{linha(x)}</span> })}</div>
    })
  })}</>
}
