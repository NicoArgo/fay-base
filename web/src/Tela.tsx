import { MAC } from './mac'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { useEffect, useRef } from 'react'
import { pedir, type TerminalDados } from './nucleo'

const token = (nome: string) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim()
const tema = (cor: string) => ({ background: token('--ground'), foreground: token('--ink'), cursor: cor, cursorAccent: token('--ground'), selectionBackground: cor + '55' })

/** Um terminal na tela. Só existe enquanto se vê; ao voltar, o núcleo manda a foto e segue ao vivo. */
export function Tela({ t, foco, letra, aparencia, aoErro }: { t: TerminalDados; foco: boolean; letra: number; aparencia: string; aoErro: (e: Error) => void }) {
  const caixa = useRef<HTMLDivElement>(null)
  const xterm = useRef<{ term: Terminal; medir: () => void } | null>(null)
  const erro = useRef(aoErro)
  erro.current = aoErro
  const { id } = t

  useEffect(() => {
    const el = caixa.current!
    const term = new Terminal({ fontFamily: '"JetBrains Mono", "Cascadia Mono", "Ubuntu Mono", "DejaVu Sans Mono", monospace', fontSize: letra, lineHeight: 1.15, scrollback: 5000, cursorBlink: false, theme: tema(t.projeto.cor), linkHandler: { activate: (_e, u) => { pedir('abrirLink', u) } } })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.loadAddon(new WebLinksAddon((_e, u) => { pedir('abrirLink', u) }))
    term.open(el)
    let vivo = true, pronto = false
    const espera: string[] = []
    const escrever = (d: string) => { pedir('escrever', { t: id, d }).catch((e) => erro.current(e)) }
    const colar = async () => {
      const texto = await pedir<string>('colar')
      // Sem texto pode ser imagem: o próprio Claude lê do sistema quando recebe Ctrl+V.
      if (texto) term.paste(texto); else escrever('\x16')
    }
    term.attachCustomKeyEventHandler((e) => {
      const ctrl = (MAC ? e.metaKey !== e.ctrlKey : e.ctrlKey && !e.metaKey) && !e.altKey
      const tecla = e.key.toLowerCase()
      const nossa = (f: () => void) => { if (e.type === 'keydown') f(); e.preventDefault(); return false }
      if (ctrl && tecla === 'v') return nossa(colar)
      if (ctrl && tecla === 'c' && (e.shiftKey || e.metaKey || term.hasSelection())) return nossa(() => { if (term.hasSelection()) { pedir('copiar', term.getSelection()); term.clearSelection() } })
      // Shift+Enter pula linha no Claude; o terminal sozinho mandaria um Enter comum.
      if (e.key === 'Enter' && e.shiftKey && !e.ctrlKey) return nossa(() => escrever('\x1b\r'))
      return true
    })
    const medir = () => {
      if (!vivo || !pronto || el.clientWidth < 60 || el.clientHeight < 40) return
      fit.fit()
      pedir('tamanho', { t: id, cols: term.cols, rows: term.rows }).catch(() => {})
    }
    // Ouve antes de pedir a foto e segura: o evento pode chegar à página antes da resposta.
    const parar = window.fay.aoEvento((m) => { if (m.ev === 'dados' && m.t === id) { if (pronto) term.write(m.d); else espera.push(m.d) } })
    pedir<{ foto: string; cols?: number; rows?: number }>('ligar', { t: id }).then((r) => {
      if (!vivo) return
      if (r.cols && r.rows) term.resize(r.cols, r.rows)
      term.write(r.foto, () => {
        if (!vivo) return
        pronto = true
        for (const d of espera) term.write(d)
        term.onData(escrever) // só agora: respostas a perguntas antigas da foto não voltam ao programa
        medir()
      })
    }).catch((e) => erro.current(e))
    let quadro = 0
    const obs = new ResizeObserver(() => { cancelAnimationFrame(quadro); quadro = requestAnimationFrame(medir) })
    obs.observe(el)
    xterm.current = { term, medir }
    return () => { vivo = false; parar(); obs.disconnect(); cancelAnimationFrame(quadro); xterm.current = null; term.dispose(); pedir('desligar', { t: id }).catch(() => {}) }
    // Letra, cor e tema mudam sem recriar o terminal, nos efeitos abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => { const x = xterm.current; if (x) { x.term.options.fontSize = letra; x.medir() } }, [letra])
  useEffect(() => { const x = xterm.current; if (x) x.term.options.theme = tema(t.projeto.cor) }, [t.projeto.cor, aparencia])
  useEffect(() => { if (foco) xterm.current?.term.focus() }, [foco, id])

  return <div className="tela" ref={caixa}
    onDragOver={(e) => e.preventDefault()}
    onDrop={(e) => {
      e.preventDefault()
      const nomes = [...e.dataTransfer.files].map((f) => "'" + window.fay.caminhoDe(f).replaceAll("'", "'\\''") + "'")
      if (nomes.length) { xterm.current?.term.paste(nomes.join(' ') + ' '); xterm.current?.term.focus() }
    }} />
}
