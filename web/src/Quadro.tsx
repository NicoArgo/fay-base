import { comCtrl } from './mac'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as Ponteiro } from 'react'
import { Icone } from './icones'
import { Acao, type Aviso } from './Pecas'
import { Janela } from './Janelas'
import { GastoDoQuadro } from './GastoDoQuadro'
import { cheio } from './peso'
import { daPagina, PaginaNoQuadro } from './Pagina'
import { Fio, MandarPlano, Menu, NomeDoFio, TextoDaNota, type ItemDoMenu } from './Notas'
import type { AlvoDaNota } from './Voz'
import { LENTO, MAX_MOVENDO, deslizar, mudarVista, recolher, tremer } from './movimento'
import { carimbo, ordemDeLeitura, rodapeDaPilha, vizinho } from './vizinhanca'
import { haQuanto, pedir, type Cartao, type TerminalDados, type Veredito } from './nucleo'

const daCopia = (a: string) => 'fay-quadro://a/' + a
type Vista = { x: number; y: number; z: number }
/** A vista de fábrica começa abaixo dos botões, que flutuam sobre o quadro. */
const VISTA: Vista = { x: 24, y: 60, z: 1 }
const lerVista = (): Vista => { try { const v = JSON.parse(localStorage.getItem('fay.vista')!); if (v.z > 0) return v } catch { /* primeira vez */ } return VISTA }

/** Até onde a mídia colada cresce, e o que o cartão ocupa além dela (cabeçalho, rodapé e bordas; tools/provar-prancheta.mjs confere). */
const MAIOR = [640, 480], MOLDURA = [2, 82], FOLGA = 24, POR_LINHA = 4
/** O tamanho do cartão para a imagem ou o vídeo caber inteiro, sem tarja. */
async function medir(tipo: string, arquivo: string) {
  const [l, a] = await new Promise<[number, number]>((ok) => {
    const nada = () => ok([0, 0])
    if (tipo === 'imagem') { const i = new Image(); i.onload = () => ok([i.naturalWidth, i.naturalHeight]); i.onerror = nada; i.src = daCopia(arquivo) }
    else if (tipo === 'video') { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => { ok([v.videoWidth, v.videoHeight]); v.removeAttribute('src'); v.load() }; v.onerror = nada; v.src = daCopia(arquivo); setTimeout(nada, 4000) } else nada()
  })
  if (!l || !a) return {}
  const k = Math.min(1, MAIOR[0] / l, MAIOR[1] / a)
  return { w: l * k + MOLDURA[0], h: a * k + MOLDURA[1] }
}
/** Em PNG, que é o que os outros programas aceitam colar. */
async function emPng(arquivo: string) {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.src = daCopia(arquivo); await i.decode()
  const t = document.createElement('canvas'); t.width = i.naturalWidth || 1200; t.height = i.naturalHeight || 800; t.getContext('2d')!.drawImage(i, 0, 0, t.width, t.height)
  return t.toDataURL('image/png').split(',')[1]
}
/** O que o Covil precisa e só a janela sabe: o tamanho da imagem e uma cópia pequena para a grade de lá. */
async function medidaParaOCovil(endereco: string) {
  try {
    const i = new Image(); i.crossOrigin = 'anonymous'; i.src = endereco; await i.decode()
    const largura = i.naturalWidth, altura = i.naturalHeight, k = Math.min(1, 640 / largura), t = document.createElement('canvas')
    t.width = Math.max(1, Math.round(largura * k)); t.height = Math.max(1, Math.round(altura * k)); t.getContext('2d')!.drawImage(i, 0, 0, t.width, t.height)
    const u = t.toDataURL('image/webp', 0.82)
    return { largura, altura, mini: u.startsWith('data:image/webp') ? u.split(',')[1] : undefined }
  } catch { return {} } // sem medida o Covil ainda mostra a imagem inteira
}
const ehSvg = (c: Cartao) => [c.arquivo, c.arquivo2].some((a) => a?.endsWith('.svg')) // o Covil recusa: poderia trazer programa dentro
const vaiAoCovil = (c: Cartao) => ((c.tipo === 'imagem' || c.tipo === 'comparacao') && !ehSvg(c)) || (c.tipo === 'pagina' && !!c.pagina && !c.pagina.startsWith('~'))
const nomeDoCompartilhar = (c: Cartao) => (!c.covil ? 'Compartilhar com o Covil' : c.covil === c.versao ? 'Já está no Covil. Mandar de novo' : 'Atualizar no Covil')
/** Até três pelo nome, e o resto contado: o aviso tem de caber. */
const nomes = (l: Cartao[]) => l.slice(0, 3).map((c) => `"${c.titulo}"`).join(', ') + (l.length > 3 ? ` e mais ${l.length - 3}` : '')
const emBase64 = (f: File) => new Promise<string>((ok, nao) => { const l = new FileReader(); l.onload = () => ok(String(l.result).split(',')[1]); l.onerror = () => nao(new Error('Não consegui ler ' + f.name)); l.readAsDataURL(f) })
const ehLink = (s: string) => /^https?:\/\/\S+$/i.test(s)
const emTexto = (c: Cartao) => c.texto?.trim() || c.endereco || c.cores?.join(' ') || c.titulo
/** Nestes o corpo inteiro serve de cabo; nos outros ele rola, toca ou se escreve. */
const PEGA: string[] = ['imagem', 'pagina', 'paleta', 'link']
type Ponto = { x: number; y: number }
type Entrada = { caminho?: string; bytes?: string; link?: string; titulo?: string }

function Midia({ c }: { c: Cartao }) {
  const [falhou, setFalhou] = useState(false)
  if (falhou) return <p className="dica">Não consegui tocar. O arquivo não está neste computador (vídeo e som não passam de um para o outro), ou o formato não é aceito.</p>
  return c.tipo === 'video' ? <video src={daCopia(c.arquivo!)} controls preload="metadata" aria-label={c.titulo} onError={() => setFalhou(true)} /> : <audio src={daCopia(c.arquivo!)} controls preload="metadata" aria-label={c.titulo} onError={() => setFalhou(true)} />
}
function Comparacao({ c }: { c: Cartao }) {
  const [corte, setCorte] = useState(50)
  return (
    <div className="antes-depois" onPointerDown={(e) => e.stopPropagation()}>
      <img src={daCopia(c.arquivo!)} alt="Antes" draggable={false} /><img src={daCopia(c.arquivo2!)} alt="Depois" draggable={false} style={{ clipPath: `inset(0 0 0 ${corte}%)` }} />
      <i style={{ left: corte + '%' }} /><span>Antes</span><span>Depois</span>
      <input type="range" aria-label="Antes e depois" min={0} max={100} value={corte} onChange={(e) => setCorte(+e.target.value)} />
    </div>
  )
}
/** O que há dentro do cartão colapsado: até quatro à vista, e quantos faltam. Página e mídia vão pelo nome, sem abrir nada. */
function Monte({ dentro }: { dentro: Cartao[] }) {
  const cabem = dentro.length > 4 ? 3 : 4
  return <div className="monte">
    {dentro.slice(0, cabem).map((c) => <span key={c.id} title={c.titulo} style={{ '--cor': c.cor ?? c.projeto?.cor ?? 'var(--faint)' } as object}>
      {c.arquivo && (c.tipo === 'imagem' || c.tipo === 'comparacao') ? <img src={daCopia(c.arquivo2 ?? c.arquivo)} alt={c.titulo} draggable={false} /> : c.tipo === 'paleta' ? c.cores!.map((x) => <i key={x} style={{ background: x }} />) : <small>{(c.tipo === 'nota' && c.texto?.trim()) || c.titulo}</small>}</span>)}
    {dentro.length > cabem && <span className="mais">mais {dentro.length - cabem}</span>}
  </div>
}
function Conteudo({ c, vivo }: { c: Cartao; vivo?: boolean }) {
  const caixa = useRef<HTMLDivElement>(null)
  const [tam, setTam] = useState({ w: 0, h: 0 })
  useEffect(() => { const o = new ResizeObserver(([e]) => setTam({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(caixa.current!); return () => o.disconnect() }, [])
  return (
    <div className={'conteudo ' + c.tipo} ref={caixa}>
      {c.tipo === 'imagem' && <img src={daCopia(c.arquivo!)} alt={c.titulo} draggable={false} />}
      {(c.tipo === 'video' || c.tipo === 'audio') && <Midia c={c} />}
      {c.tipo === 'comparacao' && <Comparacao c={c} />}
      {c.tipo === 'pagina' && c.pagina?.startsWith('~') && <p className="dica">Esta página está no outro computador: o projeto dela não existe aqui.</p>}
      {c.tipo === 'pagina' && !c.pagina?.startsWith('~') && (vivo ? <iframe title={c.titulo} src={daPagina(c)} sandbox="allow-scripts allow-forms" tabIndex={0} style={{ width: '100%', height: '100%' }} />
        : tam.w > 0 && tam.h > 0 && <PaginaNoQuadro c={c} largura={tam.w} altura={tam.h} />)}
      {c.tipo === 'link' && <button className="endereco" onPointerDown={(e) => e.stopPropagation()} onClick={() => pedir('abrirLink', c.endereco)}>{c.endereco}</button>}
      {c.tipo === 'paleta' && c.cores!.map((x) => <span key={x} style={{ background: x }}><code>{x}</code></span>)}
      {c.tipo === 'texto' && <p>{c.texto}</p>}
    </div>
  )
}

/** O que ele escreveu ou riscou e não enviou, por cartão: fechar sem querer, com Esc ou um clique fora, não apaga. Do risco fica a própria
    tela de desenho, sem custo de codificar. */
const rascunhos: Record<string, string> = {}, riscos: Record<string, HTMLCanvasElement> = {}
const doRisco = (c: Cartao) => c.id + ':' + c.versao
/** Riscar por cima da imagem: o que sai é a imagem com o risco, no tamanho dela. */
function Risco({ c, aoRiscar }: { c: Cartao; aoRiscar: (tirar: (() => string) | null) => void }) {
  const tela = useRef<HTMLCanvasElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const ponto = useRef<[number, number] | null>(null)
  const ajustar = () => { const t = tela.current!, i = img.current!; t.width = i.naturalWidth || 1200; t.height = i.naturalHeight || 800 }
  const onde = (e: Ponteiro): [number, number] => { const r = tela.current!.getBoundingClientRect(); return [(e.clientX - r.x) * tela.current!.width / r.width, (e.clientY - r.y) * tela.current!.height / r.height] }
  const sair = () => {
    const t = tela.current!, i = img.current!, k = Math.min(1, 1800 / Math.max(t.width, t.height)), f = document.createElement('canvas')
    f.width = Math.round(t.width * k); f.height = Math.round(t.height * k)
    const g = f.getContext('2d')!
    g.drawImage(i, 0, 0, f.width, f.height); g.drawImage(t, 0, 0, f.width, f.height)
    return f.toDataURL('image/png').split(',')[1]
  }
  return (
    <div className="risco">
      <img ref={img} src={daCopia(c.arquivo!)} crossOrigin="anonymous" alt={c.titulo} onLoad={() => { const antes = riscos[doRisco(c)]; ajustar(); if (!antes || antes === tela.current) return; tela.current!.getContext('2d')!.drawImage(antes, 0, 0); riscos[doRisco(c)] = tela.current!; aoRiscar(sair) }} draggable={false} />
      <canvas ref={tela} aria-label="Risque por cima da imagem"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); ponto.current = onde(e) }}
        onPointerMove={(e) => {
          if (!ponto.current) return
          const g = tela.current!.getContext('2d')!, p = onde(e)
          g.strokeStyle = '#ff2d55'; g.lineWidth = Math.max(4, tela.current!.width / 220); g.lineCap = 'round'
          g.beginPath(); g.moveTo(...ponto.current); g.lineTo(...p); g.stroke(); ponto.current = p
          riscos[doRisco(c)] = tela.current!; aoRiscar(sair)
        }}
        onPointerUp={() => { ponto.current = null }} />
      <button className="botao" onClick={() => { ajustar(); delete riscos[doRisco(c)]; aoRiscar(null) }}><Icone n="limpar" />Limpar o risco</button>
    </div>
  )
}

/** Os cartões ampliados, como numa galeria: seta para o lado troca. A janela é uma só, e o que muda é o miolo. */
function Ampliado({ c, lista, trocar, aoFechar: fechar, ...resto }: { c: Cartao; lista: Cartao[]; trocar: (id: string) => void; ts: TerminalDados[]; atual: string | null; aoFechar: () => void; aoErro: (e: Error) => void; recado: (s: string) => void }) {
  const i = lista.findIndex((x) => x.id === c.id), galeria = useRef<HTMLDivElement>(null)
  const aoFechar = () => { if (rascunhos[c.id]?.trim() || riscos[doRisco(c)]) resto.recado('O que você não enviou ficou guardado no cartão.'); fechar() }
  const riscado = useRef(false), lado = useRef(0)
  const [aviso, setAviso] = useState(false)
  const ir = (d: number) => {
    if (riscado.current) { setAviso(true); return tremer(document.querySelector('.risco > .botao')) }
    const n = i < 0 ? undefined : lista[i + d]; if (!n) return tremer(galeria.current)
    lado.current = d; trocar(n.id)
  }
  const teclas = useRef<(e: KeyboardEvent) => void>(() => {})
  teclas.current = (e) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, a = e.target as HTMLElement
    if (!d || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return
    // Com texto escrito a seta é do cursor; no terminal escolhido, no antes e depois e na mídia, é deles.
    if (a.matches?.('select, input, video, audio') || (a instanceof HTMLTextAreaElement && a.value)) return
    e.preventDefault(); ir(d)
  }
  useEffect(() => { const f = (e: KeyboardEvent) => teclas.current(e); window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true) }, [])
  return (
    <Janela titulo={c.titulo} aoFechar={aoFechar} imensa extra={lista.length > 1 && i >= 0 && <div className="galeria" ref={galeria}>
      {aviso && <small role="status">Envie ou limpe o risco antes de trocar.</small>}
      <button className="botao-icone" aria-label="Cartão anterior" title="Cartão anterior (seta para a esquerda)" disabled={!i} onClick={() => ir(-1)}><Icone n="anterior" /></button><small>{i + 1} de {lista.length}</small>
      <button className="botao-icone" aria-label="Próximo cartão" title="Próximo cartão (seta para a direita)" disabled={i === lista.length - 1} onClick={() => ir(1)}><Icone n="proximo" /></button></div>}>
      <Miolo key={c.id + c.versao} c={c} aoFechar={aoFechar} {...resto} lado={lado.current} aoRiscar={(r) => { riscado.current = r; if (!r) setAviso(false) }} />
    </Janela>
  )
}
function Miolo({ c, ts, atual, aoFechar, aoErro, recado, lado, aoRiscar }: { lado: number; aoRiscar: (r: boolean) => void; c: Cartao; ts: TerminalDados[]; atual: string | null; aoFechar: () => void; aoErro: (e: Error) => void; recado: (s: string) => void }) {
  const [comentario, setComentario] = useState(rascunhos[c.id] ?? '')
  const tela = useRef<HTMLDivElement>(null), texto = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { aoRiscar(false); if (lado) { texto.current!.focus(); deslizar(tela.current!, lado * 40, 0) } }, [])
  const risco = useRef<(() => string) | null>(null)
  const [riscado, setRiscado] = useState(false)
  const [destino, setDestino] = useState(atual ?? ts[0]?.id ?? '')
  // Espera a resposta antes de fechar: o comentário escrito não pode se perder.
  const responder = async (veredito: Veredito) => { await enviarResposta(c, { veredito, comentario, risco: risco.current?.() ?? null }, recado); delete rascunhos[c.id]; delete riscos[doRisco(c)]; aoFechar() }
  return (
    <>
      {c.nota && <p>{c.nota}</p>}
      <div className="ampliado" ref={tela}>{c.tipo === 'imagem' ? <Risco c={c} aoRiscar={(f) => { risco.current = f; setRiscado(!!f); aoRiscar(!!f) }} /> : <Conteudo c={c} vivo />}</div>
      {c.respostas.length > 0 && <ul className="respostas">{c.respostas.map((r) => <li key={r.quando}><b>{r.por ? 'Fay: ' : ''}{r.veredito ?? 'comentário'}</b> {r.comentario} <small>versão {r.versao}, {haQuanto(r.quando)}</small></li>)}</ul>}
      <textarea ref={texto} data-foco className="campo" rows={2} placeholder="O que presta, o que não presta" aria-label="Comentário" value={comentario} onChange={(e) => { rascunhos[c.id] = e.target.value; setComentario(e.target.value) }} />
      <footer>
        <Acao icone="aprovar" className="botao principal" aoErro={aoErro} aoClicar={() => responder('aprovado')}>Aprovar</Acao>
        <Acao icone="rejeitar" className="botao perigo" aoErro={aoErro} aoClicar={() => responder('rejeitado')}>Rejeitar</Acao>
        <Acao icone="comentar" disabled={!comentario.trim() && !riscado} aoErro={aoErro} aoClicar={() => responder(null)}>{riscado ? 'Enviar o risco' : 'Só comentar'}</Acao>
        {!c.terminal && ts.length > 0 && <span className="mandar">
          <select className="campo" aria-label="Terminal" value={destino} onChange={(e) => setDestino(e.target.value)}>{ts.map((t) => <option key={t.id} value={t.id}>{t.projeto.nome}: {t.titulo || 'conversa nova'}</option>)}</select>
          <Acao icone="enviar" aoErro={aoErro} aoClicar={() => pedir('mandarCartao', { id: c.id, t: destino }).then(() => { recado('Cartão enviado ao terminal.'); aoFechar() })}>Mandar para o terminal</Acao>
        </span>}
      </footer>
    </>
  )
}
async function enviarResposta(c: Cartao, r: { veredito: Veredito; comentario?: string; risco?: string | null }, recado: (s: string) => void) {
  const { foi } = await pedir<{ foi: string | null }>('responderCartao', { id: c.id, ...r })
  if (!foi) recado(c.terminal ? 'Resposta guardada. O terminal deste cartão não está mais na FAY.' : 'Resposta guardada.')
}

export function Quadro({ cartoes: doNucleo, ts, atual, cores, ditando, ditar, avisar, aoErro, recado, irAo }: { cores: string[]; ditando: string | null; ditar: (a: AlvoDaNota) => void; avisar: (s: string, tipo?: 'info' | 'falha' | 'feito', desfazer?: () => unknown, prazo?: number, outro?: Aviso['outro']) => void; cartoes: Cartao[]; ts: TerminalDados[]; atual: string | null; aoErro: (e: Error) => void; recado: (s: string) => void; irAo: (t: string) => void }) {
  const [vista, setVista] = useState(lerVista)
  // O que você decidiu e o núcleo ainda não confirmou: aparece na hora, e sai daqui quando ele responde ou recusa.
  const [palpite, setPalpite] = useState<Record<string, Veredito | 'fora'>>({})
  const naHora = (ids: string[], v: Veredito | 'fora', feito: Promise<unknown>) => {
    setPalpite((p) => ({ ...p, ...Object.fromEntries(ids.map((id) => [id, v])) }))
    feito.catch(aoErro).finally(() => setPalpite((p) => Object.fromEntries(Object.entries(p).filter(([id]) => !ids.includes(id)))))
  }
  const cartoes = doNucleo.filter((c) => !c.arquivado && palpite[c.id] !== 'fora').map((c) => (palpite[c.id] ? { ...c, veredito: palpite[c.id] as Veredito } : c))
  const arquivados = doNucleo.filter((c) => c.arquivado && palpite[c.id] !== 'fora'), [gasto, setGasto] = useState(false), aVista = cartoes.filter((c) => c.tipo !== 'pilha').length
  const [filtro, setFiltro] = useState('')
  const [aberto, setAberto] = useState<string | null>(null)
  /** O arrasto em curso: um cartão mudando de tamanho, ou um grupo andando (com os balões de cada um). */
  const [mexendo, setMexendo] = useState<{ id: string; w: number; h: number } | { ids: Set<string>; dx: number; dy: number } | null>(null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [laco, setLaco] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [mao, setMao] = useState(false) // espaço apertado: arrastar anda pelo quadro
  const area = useRef<HTMLDivElement>(null), barra = useRef<HTMLDivElement>(null)
  const secao = useRef<HTMLElement>(null), ponteiro = useRef<{ clientX: number; clientY: number } | null>(null)
  /** Marca da área de transferência logo depois do Ctrl+C daqui: se mudou, outro programa copiou algo mais novo. */
  const marca = useRef<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; id: string | null; so?: 'aproximar' } | null>(null)
  const [foco, setFoco] = useState<string | null>(null)
  const [plano, setPlano] = useState<string | null>(null)
  /** Ligando: puxado da borda (com a ponta no ponteiro) ou pelo menu, à espera do clique no destino. */
  const [fio, setFio] = useState<{ de: string; ponta?: { x: number; y: number } } | null>(null)
  useEffect(() => {
    if (!fio) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setFio(null) } }
    window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true)
  }, [fio])
  const claudes = ts.filter((t) => t.avisa)
  const projetos = useMemo(() => [...new Map(cartoes.flatMap((c) => (c.projeto ? [[c.projeto.pasta, c.projeto] as const] : []))).values()], [doNucleo])
  const dentroDe = (id: string) => cartoes.filter((c) => c.pilha === id)
  /** Os colapsados trocados pelos cartões de dentro. */
  const abertos = (l: Cartao[]) => l.flatMap((c) => (c.tipo === 'pilha' ? dentroDe(c.id) : [c]))
  const passa = (c: Cartao): unknown => !filtro || (filtro === 'sem' ? !c.veredito && c.terminal : c.projeto?.pasta === filtro)
  const visiveis = cartoes.filter((c) => !c.pilha && (c.tipo === 'pilha' ? dentroDe(c.id).some(passa) : passa(c)))
  /** Quem se vê no lugar deste: ele, ou o colapsado em que está. */
  const aVistaDe = (c?: Cartao) => c && visiveis.find((x) => x.id === (c.pilha ?? c.id))
  const escolhidos = visiveis.filter((c) => sel.has(c.id)), idsEscolhidos = escolhidos.map((c) => c.id)
  const vistaAgora = useRef(vista)
  vistaAgora.current = vista
  const semResposta = cartoes.filter((c) => !c.veredito && c.terminal).length
  useEffect(() => { const r = setTimeout(() => localStorage.setItem('fay.vista', JSON.stringify(vista)), 300); return () => clearTimeout(r) }, [vista])

  // React ouve a roda como passiva; para o Ctrl+roda não dar zoom na página inteira, ouve-se aqui.
  useEffect(() => {
    const el = area.current!
    const f = (e: WheelEvent) => {
      if ((e.target as Element).closest('.conteudo.texto, .nota-texto:focus, .gasto-do-quadro') && !comCtrl(e)) return
      e.preventDefault()
      const r = el.getBoundingClientRect(), px = e.clientX - r.x, py = e.clientY - r.y
      setVista((v) => {
        if (!comCtrl(e)) return e.shiftKey ? { ...v, x: v.x - e.deltaY } : { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }
        const z = Math.min(2.5, Math.max(0.15, v.z * Math.exp(-e.deltaY * 0.0015)))
        return { z, x: px - (px - v.x) * (z / v.z), y: py - (py - v.y) * (z / v.z) }
      })
    }
    el.addEventListener('wheel', f, { passive: false })
    return () => el.removeEventListener('wheel', f)
  }, [])

  /** Arrasta até soltar, mesmo que o ponteiro saia do cartão. */
  const arrastar = (e: Ponteiro, mover: (dx: number, dy: number) => void, soltar?: () => void) => {
    if (e.button > 1) return
    const el = e.currentTarget as HTMLElement, x = e.clientX, y = e.clientY
    el.setPointerCapture(e.pointerId)
    const m = (g: PointerEvent) => mover(g.clientX - x, g.clientY - y)
    const s = () => { el.removeEventListener('pointermove', m); el.removeEventListener('pointerup', s); el.removeEventListener('pointercancel', s); soltar?.() }
    el.addEventListener('pointermove', m); el.addEventListener('pointerup', s); el.addEventListener('pointercancel', s)
  }
  const comBaloes = (ids: string[]) => { const s = new Set(ids); for (let n = -1; n !== s.size;) { n = s.size; for (const c of cartoes) if (c.preso && s.has(c.preso)) s.add(c.id) } return s }
  const alternar = (id: string) => setSel((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })
  const mexer = (e: Ponteiro, c: Cartao, tamanho: boolean) => {
    if (e.button) return
    e.stopPropagation()
    if (tamanho) {
      let fim: { id: string; w: number; h: number } | null = null
      return arrastar(e, (dx, dy) => { fim = { id: c.id, w: Math.max(200, c.w + dx / vista.z), h: Math.max(110, c.h + dy / vista.z) }; setMexendo(fim) },
        () => { if (fim) pedir('moverCartao', fim).catch(aoErro).finally(() => setMexendo(null)) })
    }
    if (e.shiftKey || comCtrl(e)) return alternar(c.id)
    const ids = sel.has(c.id) ? idsEscolhidos : [c.id], todos = comBaloes(ids)
    if (!sel.has(c.id)) setSel(new Set(ids))
    let d: { dx: number; dy: number } | null = null
    arrastar(e, (dx, dy) => { if (!d && Math.hypot(dx, dy) < 3) return; d = { dx: dx / vista.z, dy: dy / vista.z }; setMexendo({ ids: todos, ...d }) },
      () => { if (d) pedir('moverCartoes', { ids, ...d }).catch(aoErro).finally(() => setMexendo(null)); else if (ids.length > 1) setSel(new Set([c.id])) })
  }
  const andar = (e: Ponteiro) => { const v = vista; arrastar(e, (dx, dy) => setVista({ ...v, x: v.x + dx, y: v.y + dy })) }
  /** Retângulo de seleção: pega o que ele toca. */
  const lacar = (e: Ponteiro) => {
    if (e.button) return
    const a = noPlano(e), base = e.shiftKey || comCtrl(e) ? idsEscolhidos : [], x0 = e.clientX, y0 = e.clientY
    setSel(new Set(base))
    arrastar(e, (dx, dy) => {
      const b = noPlano({ clientX: x0 + dx, clientY: y0 + dy }), l = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
      setLaco(l); setSel(new Set([...base, ...visiveis.filter((c) => c.x < l.x + l.w && c.x + c.w > l.x && c.y < l.y + l.h && c.y + c.h > l.y).map((c) => c.id)]))
    }, () => setLaco(null))
  }
  /** A vista em que estes cabem inteiros, no meio da tela. */
  const vistaDe = (l: { x: number; y: number; w: number; h: number }[]): Vista => {
    const r = area.current!.getBoundingClientRect(), topo = barra.current!.offsetTop + barra.current!.offsetHeight + 16
    const x0 = Math.min(...l.map((c) => c.x)), y0 = Math.min(...l.map((c) => c.y)), x1 = Math.max(...l.map((c) => c.x + c.w)), y1 = Math.max(...l.map((c) => c.y + c.h))
    const z = Math.min(1, Math.max(0.15, Math.min((r.width - 48) / (x1 - x0), (r.height - topo - 24) / (y1 - y0))))
    return { z, x: (r.width - (x1 - x0) * z) / 2 - x0 * z, y: topo - y0 * z }
  }
  const enquadrar = () => setVista(visiveis.length ? vistaDe(visiveis) : VISTA)
  /** De onde os cartões vêm ao se aproximar. Eles só mudam na tela com o aviso do núcleo, e a vista muda junto. */
  const vindo = useRef<{ foram: { id: string; x: number; y: number }[]; de: Map<string, Ponto>; vista: Vista } | null>(null), [chegou, setChegou] = useState(0)
  const aproximar = async (l: Cartao[], modo: 'juntos' | 'projeto' | 'data') => {
    const de = new Map(cartoes.map((c) => [c.id, { x: c.x, y: c.y }])), antes = vistaAgora.current
    const { foram, passo } = await pedir<{ foram: { id: string; x: number; y: number }[]; passo: number | null }>('aproximarCartoes', { ids: l.map((c) => c.id), modo }), novo = new Map(foram.map((c) => [c.id, c]))
    vindo.current = { foram, de, vista: vistaDe(l.map((c) => ({ ...c, ...novo.get(c.id) }))) }; setChegou((n) => n + 1)
    if (passo === null) return recado(modo === 'juntos' ? 'Os cartões já estão juntos.' : 'Os cartões já estão nessa ordem.')
    avisar({ juntos: 'Cartões aproximados.', projeto: 'Cartões arrumados por projeto.', data: 'Cartões arrumados por data, os novos primeiro.' }[modo], 'feito', () => pedir('desfazerQuadro', { passo }).then(() => setVista(antes)).catch(aoErro))
  }
  useLayoutEffect(() => {
    const s = vindo.current; if (!s || s.foram.some((f) => { const c = doNucleo.find((x) => x.id === f.id); return c && (c.x !== f.x || c.y !== f.y) })) return
    vindo.current = null; const antes = vistaAgora.current; vistaAgora.current = s.vista; setVista(s.vista); if (s.foram.length > MAX_MOVENDO) return
    mudarVista(area.current!.querySelector('.plano')!, antes, s.vista)
    for (const f of s.foram) { const el = area.current!.querySelector(`[data-cartao="${f.id}"]`), d = s.de.get(f.id); if (el && d) deslizar(el, d.x - f.x, d.y - f.y, LENTO) }
  }, [doNucleo, chegou])
  /** Escolhe o bloco e, se ele não está inteiro à vista, a tela anda só o que falta. */
  const irAoBloco = (c: Cartao) => {
    setSel(new Set([c.id]))
    const v = vistaAgora.current, r = area.current!.getBoundingClientRect(), topo = barra.current!.offsetTop + barra.current!.offsetHeight + 16
    const falta = (a: number, b: number, de: number, ate: number) => (a < de || b - a > ate - de ? de - a : b > ate ? ate - b : 0)
    const x = v.x + c.x * v.z, y = v.y + c.y * v.z, dx = falta(x, x + c.w * v.z, 24, r.width - 24), dy = falta(y, y + c.h * v.z, topo, r.height - 24)
    if (!dx && !dy) return
    vistaAgora.current = { ...v, x: v.x + dx, y: v.y + dy }; setVista(vistaAgora.current); deslizar(area.current!.querySelector('.plano')!, -dx, -dy)
  }
  const andarPelaSeta = (d: number[]) => {
    // Sem nada escolhido, parte do meio da tela.
    const v = vistaAgora.current, r = area.current!.getBoundingClientRect(), meio = { id: '', x: (r.width / 2 - v.x) / v.z, y: (r.height / 2 - v.y) / v.z, w: 0, h: 0 }
    const dist = (c: Cartao) => Math.hypot(c.x + c.w / 2 - meio.x, c.y + c.h / 2 - meio.y)
    const de = escolhidos[0], n = de ? vizinho(visiveis, de, d) : [...visiveis].sort((a, b) => dist(a) - dist(b))[0]
    if (n) irAoBloco(n); else if (de) tremer(area.current!.querySelector(`[data-cartao="${de.id}"]`))
  }
  const t = atual ? { t: atual } : {}
  /** O que chegou precisa aparecer, mesmo com um filtro ligado que o esconderia. */
  const mostrarNovos = (ids: string[], projeto?: string | null) => { if (filtro && filtro !== projeto) setFiltro(''); setSel(new Set(ids)) }
  /** Põe no quadro, um ao lado do outro a partir do ponto. O que falhar é dito e não segura os outros. Tudo é um Ctrl+Z só. */
  const entrar = async (l: Entrada[], centro?: Ponto) => {
    const passo = Date.now() + '-' + Math.random(), postos: Cartao[] = []
    for (const o of l) try {
      const m = o.link ? { tipo: 'link', endereco: o.link } : await pedir<{ tipo: string; arquivo?: string; caminho?: string }>('guardarMidia', { caminho: o.caminho, bytes: o.bytes })
      const linha = postos.slice(postos.length - (postos.length % POR_LINHA)), ant = linha.at(-1), cima = postos.slice(-POR_LINHA)
      const lugar = !centro ? {} : ant ? { x: ant.x + ant.w + FOLGA, y: ant.y } : cima.length ? { x: postos[0].x, y: Math.max(...cima.map((c) => c.y + c.h)) + FOLGA } : { centro }
      const titulo = o.titulo || (o.link ? new URL(o.link).hostname : o.caminho?.split('/').pop()) || 'Referência colada'
      postos.push(await pedir<Cartao>('publicarCartao', { ...m, ...('arquivo' in m && m.arquivo ? await medir(m.tipo, m.arquivo) : {}), titulo, passo, ...lugar, ...t }))
    } catch (e) { aoErro(e as Error) }
    if (postos.length) mostrarNovos(postos.map((c) => c.id), postos[0].projeto?.pasta)
  }
  /** Sem ponto (o botão da barra), acha um vão. */
  const colar = async (em?: Ponto) => {
    const a = await pedir<{ marca: string; imagem: string | null; texto: string; arquivos: string[] }>('lerAreaDeTransferencia')
    if (marca.current && a.marca === marca.current) return mostrarNovos(await pedir<string[]>('colarCartoes', em ? { centro: em } : {}))
    if (a.arquivos.length) return entrar(a.arquivos.map((caminho) => ({ caminho })), em)
    if (a.imagem) return entrar([{ bytes: a.imagem }], em)
    const s = a.texto.trim()
    if (!s) throw new Error('A área de transferência está vazia.')
    if (ehLink(s)) return entrar([{ link: s }], em)
    if (em) { const c = await pedir<Cartao>('anotar', { ...onde(), x: em.x - 140, y: em.y - 90, texto: s }); return mostrarNovos([c.id], c.projeto?.pasta) }
    await pedir('publicarCartao', { tipo: 'texto', titulo: s.slice(0, 40), texto: s, ...t })
  }
  const copiar = async (l: Cartao[]) => {
    await pedir('copiarCartoes', { ids: l.map((c) => c.id) })
    const imagem = l.length === 1 && l[0].tipo === 'imagem' ? await emPng(l[0].arquivo!).catch(() => null) : null
    marca.current = await pedir<string>('copiarDoQuadro', { texto: abertos(l).map(emTexto).join('\n\n'), imagem })
  }
  const duplicar = async (ids: string[]) => mostrarNovos(await pedir<string[]>('colarCartoes', { ids }), filtro)
  /** Sai da tela na hora e fica em Arquivados, no painel de gasto. */
  const arquivar = async (l: Cartao[]) => {
    const ids = l.map((c) => c.id), n = abertos(l).length, feito = pedir<number>('arquivarCartoes', { ids }); naHora([...ids, ...abertos(l).map((c) => c.id)], 'fora', feito)
    const passo = await feito.catch(() => null); if (passo !== null) avisar(n > 1 ? `${n} cartões arquivados. Estão em Arquivados, no painel de gasto.` : 'Cartão arquivado. Está em Arquivados, no painel de gasto.', 'feito', () => pedir('desfazerQuadro', { passo }).catch(aoErro))
  }
  const trazer = async (l: Cartao[]) => { const ids = await pedir<string[]>('desarquivarCartoes', { ids: l.map((c) => c.id) }); mostrarNovos(ids); avisar(ids.length > 1 ? `${ids.length} cartões de volta ao quadro.` : 'Cartão de volta ao quadro.', 'feito') }
  const tirar = (l: Cartao[]) => {
    const ids = l.map((c) => c.id), la = abertos(l).filter((c) => c.covil), feito = pedir<number>('tirarCartoes', { ids })
    naHora(ids, 'fora', feito)
    const segue = la.length ? ` ${la.length > 1 ? `Continuam no Covil: ${nomes(la)}.` : l.length > 1 || l[0].tipo === 'pilha' ? `Continua no Covil: ${nomes(la)}.` : 'Ele continua no Covil.'}` : ''
    avisar((l.length === 1 && l[0].tipo === 'pilha' ? `${dentroDe(l[0].id).length} cartões tirados do quadro.` : l.length > 1 ? `${l.length} blocos tirados do quadro.` : l[0].tipo === 'nota' ? 'Nota tirada do quadro.' : 'Cartão tirado do quadro.') + segue, 'feito', () => feito.then((passo) => pedir('desfazerQuadro', { passo })).catch(aoErro),
      la.length ? 15000 : undefined, la.length ? { nome: 'Tirar do Covil também', icone: 'covil', fazer: () => tirarDoCovil(la) } : undefined)
    return feito
  }
  /** Vários viram um, no lugar de `em`: o cartão em que se clicou, ou o primeiro na ordem de leitura. */
  const colapsar = async (l: Cartao[], em = ordemDeLeitura(l)[0]) => {
    const el = (c: Cartao) => area.current!.querySelector(`[data-cartao="${c.id}"]`)!, soltar = recolher(l.map(el), el(em).getBoundingClientRect())
    const { id, passo } = await pedir<{ id: string; passo: number }>('colapsarCartoes', { ids: l.map((c) => c.id), em: em.id })
    soltar(); setSel(new Set([id]))
    avisar(`${l.length} cartões colapsados em um.`, 'feito', () => pedir('desfazerQuadro', { passo }).catch(aoErro))
  }
  /** De onde os cartões saem ao expandir. Eles só existem na tela depois do aviso do núcleo. */
  const saindo = useRef<{ ids: string[]; x: number; y: number } | null>(null)
  const expandir = async (c: Cartao) => { saindo.current = { ids: dentroDe(c.id).map((x) => x.id), x: c.x, y: c.y }; try { setSel(new Set(await pedir<string[]>('expandirCartoes', { ids: [c.id] }))) } catch (e) { saindo.current = null; throw e } }
  useLayoutEffect(() => {
    const s = saindo.current; if (!s || doNucleo.some((c) => s.ids.includes(c.id) && c.pilha)) return
    saindo.current = null; if (s.ids.length > MAX_MOVENDO) return
    for (const c of doNucleo) if (s.ids.includes(c.id)) { const el = area.current!.querySelector(`[data-cartao="${c.id}"]`); if (el) deslizar(el, s.x - c.x, s.y - c.y) }
  }, [doNucleo])
  /** Clique duplo ou Ampliar: no colapsado, passa pelos cartões de dentro; se só há notas, expande. */
  const ampliar = (c: Cartao) => { if (c.tipo !== 'pilha') return setAberto(c.id); const n = ordemDeLeitura(dentroDe(c.id).filter((x) => x.tipo !== 'nota'))[0]; if (n) setAberto(n.id); else emOrdem(() => expandir(c)) }
  const [indo, setIndo] = useState<string[]>([])
  const tirarDoCovil = async (l: Cartao[]) => {
    const r = await Promise.allSettled(l.map((c) => pedir('tirarDoCovil', { id: c.id }))), ficaram = l.filter((_, i) => r[i].status === 'rejected'), foram = l.length - ficaram.length
    if (foram) avisar(foram > 1 ? `${foram} cartões tirados do Covil.` : 'Cartão tirado do Covil.', 'feito')
    if (ficaram.length) avisar(`${ficaram.length > 1 ? 'Continuam' : 'Continua'} no Covil: ${nomes(ficaram)}. ${(r.find((x) => x.status === 'rejected') as PromiseRejectedResult).reason.message}`, 'falha', undefined, 15000, { nome: 'Tentar de novo', icone: 'reiniciar', fazer: () => tirarDoCovil(ficaram) })
  }
  /** Um por vez: são imagens grandes. A falha de um não para os outros, e no fim ele lê quais faltaram, e por quê. */
  const compartilhar = async (escolha: Cartao[]) => {
    const l = abertos(escolha)
    const vao = l.filter((c) => vaiAoCovil(c) && !indo.includes(c.id)), fora = l.filter((c) => !vaiAoCovil(c)).length
    if (!vao.length) { if (fora) recado('Só imagem, antes e depois e página viva que é um arquivo vão para o Covil. SVG não vai: mostre uma captura dele.'); return }
    const ids = vao.map((c) => c.id), novos: Cartao[] = [], falhas: { c: Cartao; motivo: string }[] = []; let foram = 0, faltou = 0, anotada = false
    setIndo((x) => [...x, ...ids])
    for (const c of vao) {
      try {
        const capa = c.tipo === 'pagina' ? await pedir<string>('fotografarPagina', c.id) : undefined
        const medidas = await Promise.all((capa ? ['data:image/png;base64,' + capa] : [c.arquivo, c.arquivo2].filter((a): a is string => !!a).map(daCopia)).map(medidaParaOCovil))
        const r = await pedir<{ novo: boolean; faltou: number; comentarios?: boolean }>('compartilharNoCovil', { id: c.id, medidas, capa })
        if (r.novo) novos.push(c)
        faltou += r.faltou; anotada ||= !!r.comentarios
        foram++
      } catch (e) { falhas.push({ c, motivo: (e as Error).message }) }
      setIndo((x) => x.filter((id) => id !== c.id))
    }
    if (falhas.length === 1 && vao.length === 1) aoErro(new Error(falhas[0].motivo))
    else if (falhas.length) {
      const iguais = falhas.every((f) => f.motivo === falhas[0].motivo)
      avisar(iguais ? `${falhas.length > 1 ? 'Não foram' : 'Não foi'} para o Covil: ${nomes(falhas.map((f) => f.c))}. ${falhas[0].motivo}` : 'Não foram para o Covil. ' + falhas.map((f) => `${nomes([f.c])}: ${f.motivo}`).join(' '), 'falha', undefined, 15000, { nome: 'Tentar de novo', icone: 'reiniciar', fazer: () => compartilhar(falhas.map((f) => f.c)) })
    }
    if (!foram) return
    const quantos = foram < vao.length ? `${foram} de ${vao.length} cartões foram para o Covil.` : foram > 1 ? `${foram} cartões no Covil.` : novos.length ? 'Compartilhado com o Covil.' : 'Atualizado no Covil.'
    avisar(quantos + (fora ? ` ${fora} ${fora > 1 ? 'ficaram' : 'ficou'} de fora: só imagem que não é SVG, antes e depois e página viva vão.` : '') + (faltou ? ` Atenção: a página usa ${faltou} ${faltou > 1 ? 'arquivos que não foram' : 'arquivo que não foi'} junto; confira lá.` : '') + (anotada ? ' Atenção: o programa da página tem comentários de quem o fez, e eles foram junto.' : ''), 'feito', novos.length ? () => tirarDoCovil(novos) : undefined)
  }
  const voltar = (op: 'desfazerQuadro' | 'refazerQuadro') => pedir<boolean>(op).then((foi) => { if (!foi) recado(op === 'desfazerQuadro' ? 'Nada para desfazer no quadro.' : 'Nada para refazer no quadro.') })
  /** Um de cada vez, na ordem das teclas: Ctrl+C e Ctrl+V seguidos não podem se cruzar. */
  const vez = useRef<Promise<unknown>>(Promise.resolve())
  const emOrdem = (f: () => unknown) => { vez.current = vez.current.then(f).catch(aoErro) }
  const noPlano = (e: { clientX: number; clientY: number }) => { const r = area.current!.getBoundingClientRect(); return { x: (e.clientX - r.x - vistaAgora.current.x) / vistaAgora.current.z, y: (e.clientY - r.y - vistaAgora.current.y) / vistaAgora.current.z } }
  const onde = () => ({ ...t, ...(filtro && filtro !== 'sem' ? { pasta: filtro } : {}) })
  const anotar = async (p: AlvoDaNota) => { if (filtro === 'sem') setFiltro(''); const c = await pedir<Cartao>('anotar', { ...onde(), ...p }); setFoco(c.id); return c }
  const falar = (p: AlvoDaNota) => { if (filtro === 'sem') setFiltro(''); ditar({ ...(p.id ? {} : onde()), ...p }) }
  const ligar = (de: string, para: string, rotulo: string | null = '', passo?: string) => pedir('ligarCartoes', { de, para, rotulo, passo }).catch(aoErro)
  /** O segundo clique de um clique duplo cai no vazio que a linha deixou, e criaria uma nota ali. */
  const quebrouEm = useRef(0)
  const desligar = (de: string, para: string, rotulo: string) => { pedir('ligarCartoes', { de, para, rotulo: null }).then(() => avisar('Ligação tirada.', 'feito', () => ligar(de, para, rotulo))).catch(aoErro) }
  const soltarBalao = (id: string) => { pedir<number>('soltarBalao', { id }).then((passo) => avisar('Balão solto do cartão.', 'feito', () => pedir('desfazerQuadro', { passo }).catch(aoErro))).catch(aoErro) }
  const corte = (quebrar: () => void) => (mao || fio || mexendo ? undefined : { z: vista.z, ponto: noPlano, quebrar: () => { quebrouEm.current = Date.now(); quebrar() } })
  /** Nota em que nada se escreveu sai calada e sem deixar passo no Desfazer. */
  const tirarVazia = (c: Cartao) => naHora([c.id], 'fora', pedir('tirarCartao', { id: c.id, vazia: true }))
  /** Solto em cima de um bloco, liga; no vazio, nasce ali uma nota já ligada. */
  const puxar = (e: Ponteiro, c: Cartao) => {
    e.stopPropagation(); let fim = { clientX: e.clientX, clientY: e.clientY }, andou = false; const x0 = e.clientX, y0 = e.clientY
    arrastar(e, (dx, dy) => { andou = true; fim = { clientX: x0 + dx, clientY: y0 + dy }; setFio({ de: c.id, ponta: noPlano(fim) }) }, () => {
      if (!andou) return setFio({ de: c.id })
      setFio(null)
      const alvo = document.elementFromPoint(fim.clientX, fim.clientY), para = alvo?.closest<HTMLElement>('[data-cartao]')?.dataset.cartao
      if (para) { if (para !== c.id) ligar(c.id, para) } else if (area.current!.contains(alvo)) { const passo = 'fio-' + Date.now(); anotar({ ...noPlano(fim), passo } as AlvoDaNota).then((n) => ligar(c.id, n.id, '', passo)).catch(aoErro) }
    })
  }
  /** Os escolhidos, se há mais de um; senão, todos os que o filtro mostra. */
  const paraAproximar = (l: Cartao[]): ItemDoMenu[] => l.length < 2 ? [] : [
    { icone: 'aproximar', nome: 'Aproximar os cartões', fazer: () => emOrdem(() => aproximar(l, 'juntos')) },
    ...(new Set(l.map((c) => c.projeto?.pasta)).size > 1 ? [{ icone: 'porProjeto' as const, nome: 'Arrumar por projeto', fazer: () => emOrdem(() => aproximar(l, 'projeto')) }] : []),
    { icone: 'porData', nome: 'Arrumar por data', fazer: () => emOrdem(() => aproximar(l, 'data')) }]
  const itensDo = (m: NonNullable<typeof menu>): ItemDoMenu[] => {
    if (m.so) return paraAproximar(escolhidos.length > 1 ? escolhidos : visiveis)
    const c = cartoes.find((x) => x.id === m.id), p = noPlano({ clientX: m.x, clientY: m.y })
    if (!c) return [
      { icone: 'nota', nome: 'Nova nota', fazer: () => { anotar(p).catch(aoErro) } }, { icone: 'microfone', nome: 'Falar uma nota', fazer: () => falar(p) },
      { icone: 'colar', nome: 'Colar aqui', fazer: () => emOrdem(() => colar(p)) }, { icone: 'desfazer', nome: 'Desfazer', fazer: () => emOrdem(() => voltar('desfazerQuadro')) }, { icone: 'enquadrar', nome: 'Ver tudo', fazer: enquadrar }, ...paraAproximar(visiveis)]
    const nota = c.tipo === 'nota', l = sel.has(c.id) && escolhidos.length > 1 ? escolhidos : [c]
    const doGrupo: ItemDoMenu[] = [{ icone: 'copiar', nome: 'Copiar', fazer: () => emOrdem(() => copiar(l)) }, { icone: 'duplicar', nome: 'Duplicar', fazer: () => emOrdem(() => duplicar(l.map((x) => x.id))) }]
    if (l.length > 1) return [{ icone: 'colapsar', nome: 'Colapsar em um cartão', fazer: () => emOrdem(() => colapsar(l, c)) }, ...paraAproximar(l), ...doGrupo, { icone: 'compartilhar', nome: 'Compartilhar com o Covil', fazer: () => { compartilhar(l) } }, { icone: 'recortar', nome: 'Recortar', fazer: () => emOrdem(async () => { await copiar(l); await tirar(l) }) }, { icone: 'arquivar', nome: `Arquivar os ${l.length}`, fazer: () => emOrdem(() => arquivar(l)) }, { icone: 'descartar', nome: `Tirar os ${l.length}`, perigo: true, fazer: () => { tirar(l) } }]
    if (c.tipo === 'pilha') return [
      { icone: 'expandir', nome: 'Expandir', fazer: () => emOrdem(() => expandir(c)) }, ...(dentroDe(c.id).some((x) => x.tipo !== 'nota') ? [{ icone: 'comentar' as const, nome: 'Ampliar e comentar', fazer: () => ampliar(c) }] : []),
      { icone: 'ligar', nome: 'Ligar a outro bloco', fazer: () => setFio({ de: c.id }) }, { icone: 'enviar', nome: 'Mandar para o terminal', fazer: () => setPlano(c.id) },
      ...doGrupo, ...(dentroDe(c.id).some(vaiAoCovil) ? [{ icone: 'compartilhar' as const, nome: 'Compartilhar com o Covil', fazer: () => { compartilhar([c]) } }] : []), { icone: 'arquivar', nome: `Arquivar os ${dentroDe(c.id).length}`, fazer: () => emOrdem(() => arquivar([c])) }, { icone: 'descartar', nome: `Tirar os ${dentroDe(c.id).length}`, perigo: true, fazer: () => { tirar([c]) } }]
    return [
      { icone: 'balao', nome: 'Novo balão', fazer: () => { anotar({ preso: c.id }).catch(aoErro) } }, { icone: 'microfone', nome: nota ? 'Continuar falando' : 'Falar um balão', fazer: () => falar(nota ? { id: c.id, texto: c.texto } : { preso: c.id }) },
      { icone: 'ligar', nome: 'Ligar a outro bloco', fazer: () => setFio({ de: c.id }) }, { icone: 'enviar', nome: 'Mandar para o terminal', fazer: () => setPlano(c.id) },
      ...(nota ? [] : [{ icone: 'comentar' as const, nome: 'Ampliar e comentar', fazer: () => setAberto(c.id) },
        { icone: 'compartilhar' as const, nome: nomeDoCompartilhar(c), fazer: () => { compartilhar([c]) } },
        ...(c.covil ? [{ icone: 'descartar' as const, nome: 'Tirar do Covil', fazer: () => { tirarDoCovil([c]) } }] : [])]),
      ...doGrupo, { icone: 'arquivar', nome: 'Arquivar', fazer: () => emOrdem(() => arquivar([c])) }, { icone: 'descartar', nome: nota ? 'Tirar a nota' : 'Tirar do quadro', perigo: true, fazer: () => { tirar([c]) } }]
  }
  /** O lugar de agora, contando o arrasto em curso. */
  const lugar = (c: Cartao) => {
    if (!mexendo) return c
    if ('id' in mexendo) return mexendo.id === c.id ? { x: c.x, y: c.y, w: mexendo.w, h: mexendo.h } : c
    return mexendo.ids.has(c.id) ? { x: c.x + mexendo.dx, y: c.y + mexendo.dy, w: c.w, h: c.h } : c
  }
  const noAr = (c: Cartao) => !!mexendo && ('id' in mexendo ? mexendo.id === c.id : mexendo.ids.has(c.id))

  // ---------- teclado ----------
  /** O quadro só ouve quando ninguém mais está: no terminal e dentro de um texto as teclas são deles. */
  const teclas = useRef((_: KeyboardEvent) => {})
  teclas.current = (e) => {
    if (secao.current!.closest('[inert]')) return // a conversa está por cima: a tecla agiria no que não se vê
    const a = document.activeElement, dono = !a || a === document.body || secao.current!.contains(a) || !!a.closest('.seletor')
    const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (e.defaultPrevented || (e.altKey && (!s || e.ctrlKey)) || menu || !dono || a?.closest('.gasto-do-quadro') || a?.matches('input, textarea, select') || document.querySelector('dialog[open]')) return
    const k = e.key.toLowerCase(), nossa = (f: () => unknown) => { e.preventDefault(); emOrdem(f) }, tem = escolhidos.length > 0, toca = !!a?.matches('video, audio')
    if (comCtrl(e)) {
      if (k === 'z') return nossa(() => voltar(e.shiftKey ? 'refazerQuadro' : 'desfazerQuadro'))
      if (e.shiftKey) return
      if (k === 'y') nossa(() => voltar('refazerQuadro'))
      else if (k === 'v') { const r = area.current!.getBoundingClientRect(), em = noPlano(ponteiro.current ?? { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }); if (!e.repeat) nossa(() => colar(em)) }
      else if (k === 'a') { e.preventDefault(); setSel(new Set(visiveis.map((c) => c.id))) }
      else if (tem && k === 'c') nossa(() => copiar(escolhidos))
      else if (tem && k === 'x') nossa(async () => { await copiar(escolhidos); await tirar(escolhidos) })
      else if (tem && k === 'd') { e.preventDefault(); if (!e.repeat) nossa(() => duplicar(idsEscolhidos)) }
      return
    }
    if (k === ' ' && !toca && (!a || a === document.body || a === area.current)) { e.preventDefault(); setMao(true) }
    else if (s && !e.altKey && !toca && !a?.closest('.seletor')) { if (visiveis.length) { e.preventDefault(); andarPelaSeta(s) } }
    else if (!tem) return
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); if (!e.repeat) nossa(() => tirar(escolhidos)) }
    else if (k === 'escape') { e.preventDefault(); setSel(new Set()) }
    else if (s && !toca && !a?.closest('.seletor')) { const n = e.shiftKey ? 24 : 4; nossa(() => pedir('moverCartoes', { ids: idsEscolhidos, dx: s[0] * n, dy: s[1] * n, setas: true })) }
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => teclas.current(e), s = (e: KeyboardEvent) => { if (e.key === ' ') setMao(false) }, b = () => setMao(false)
    window.addEventListener('keydown', f); window.addEventListener('keyup', s); window.addEventListener('blur', b)
    return () => { window.removeEventListener('keydown', f); window.removeEventListener('keyup', s); window.removeEventListener('blur', b) }
  }, [])
  const soltar = async (d: DataTransfer, centro: Ponto) => {
    // O DataTransfer se esvazia assim que o evento acaba: lê tudo antes de esperar qualquer coisa.
    const arquivos = [...d.files].map((f) => ({ f, caminho: window.fay.caminhoDe(f) })), uri = d.getData('text/uri-list').split(/\r?\n/).filter(ehLink), texto = d.getData('text/plain').trim()
    if (arquivos.length) {
      const l: Entrada[] = []
      for (const { f, caminho } of arquivos) if (caminho) l.push({ caminho }); else if (f.size > 25 * 1024 * 1024) aoErro(new Error(`"${f.name}" passa do limite de 25 MB.`)); else l.push({ bytes: await emBase64(f), titulo: f.name })
      return entrar(l, centro)
    }
    if (uri.length) return entrar(uri.map((link) => ({ link })), centro)
    if (texto) { const c = await pedir<Cartao>('anotar', { ...onde(), x: centro.x - 140, y: centro.y - 90, texto }); mostrarNovos([c.id], c.projeto?.pasta) }
  }
  const ligacoes = visiveis.flatMap((c) => (c.liga ?? []).flatMap((l) => { const p = visiveis.find((x) => x.id === l.para); return p ? [{ c, p, l }] : [] }))
  /** As de quem está colapsado saem do cartão que o guarda, uma por par, sem nome nem corte: quem mexe nelas expande. */
  const guardadas = [...new Map(cartoes.flatMap((c) => (c.liga ?? []).flatMap((l) => {
    const d = cartoes.find((x) => x.id === l.para), a = aVistaDe(c), b = aVistaDe(d); return (c.pilha || d?.pilha) && a && b && a !== b ? [[a.id + b.id, { a, b }] as const] : []
  }))).values()]
  const veredito = (c: Cartao, v: Veredito) => naHora([c.id], v, enviarResposta(c, { veredito: v }, recado))
  const cAberto = doNucleo.find((c) => c.id === aberto)

  return (
    <section className="quadro" aria-label="Quadro" ref={secao}>
      <div className={'quadro-area' + (fio && !fio.ponta ? ' ligando' : '') + (mao ? ' mao' : '')} ref={area} tabIndex={0}
        onPointerMove={(e) => { ponteiro.current = { clientX: e.clientX, clientY: e.clientY } }} onPointerLeave={() => { ponteiro.current = null }}
        onPointerDownCapture={(e) => { if (e.button === 1 || (mao && !e.button)) { e.stopPropagation(); andar(e) } }}
        onPointerDown={(e) => { if (e.target === e.currentTarget || (e.target as Element).classList.contains('plano')) lacar(e) }}
        onDoubleClick={(e) => { if (Date.now() - quebrouEm.current > 600 && (e.target === e.currentTarget || (e.target as Element).classList.contains('plano'))) anotar(noPlano(e)).catch(aoErro) }}
        onContextMenu={(e) => { e.preventDefault(); const id = (e.target as Element).closest<HTMLElement>('[data-cartao]')?.dataset.cartao ?? null; if (id && !sel.has(id)) setSel(new Set([id])); setMenu({ x: e.clientX, y: e.clientY, id }) }}
        /* Com algo selecionado por baixo, o navegador começava a arrastar o texto e cancelava o gesto no meio (22/12/2026). */
        onDragStart={(e) => { if (!(e.target as Element).closest?.('textarea')) e.preventDefault() }}
        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' }}
        onDrop={(e) => { e.preventDefault(); soltar(e.dataTransfer, noPlano(e)).catch(aoErro) }}>
        {/* Dentro da área, por cima dos cartões: a roda, o soltar e a mão continuam valendo em cima dela (dono, 22/12/2026). */}
        <div className="quadro-barra" ref={barra}>
          <div>
          <button className="filtro" aria-pressed={!filtro} onClick={() => setFiltro('')}><Icone n="todos" />Todos</button>
          <button className="filtro" aria-pressed={filtro === 'sem'} onClick={() => setFiltro('sem')}><Icone n="espera" />Sem resposta{semResposta ? ` (${semResposta})` : ''}</button>
          {projetos.map((p) => <button key={p.pasta} className="filtro" aria-pressed={filtro === p.pasta} style={{ '--cor': p.cor } as object} onClick={() => setFiltro(p.pasta)}><i className="ponto" />{p.nome}</button>)}
          {fio && !fio.ponta && <span className="dica" role="status">Clique no bloco de destino. Esc desiste.</span>}
          </div><div>
          <Acao icone="colar" aoErro={aoErro} aoClicar={() => colar()} title="Imagem, arquivo, link ou texto copiado. Ctrl+V põe onde está o mouse"><span>Colar referência</span></Acao>
          <button className="botao-icone" aria-label="Desfazer" title="Desfazer (Ctrl+Z)" onClick={() => emOrdem(() => voltar('desfazerQuadro'))}><Icone n="desfazer" /></button>
          <button className="botao-icone" aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)" onClick={() => emOrdem(() => voltar('refazerQuadro'))}><Icone n="refazer" /></button>
          <button className="botao-icone" aria-label="Ver tudo" title="Ver tudo" onClick={enquadrar}><Icone n="enquadrar" /></button>
          {visiveis.length > 1 && <button className="botao-icone" aria-label="Aproximar os cartões" aria-haspopup="menu" aria-expanded={menu?.so === 'aproximar'} title={escolhidos.length > 1 ? 'Aproximar os selecionados: juntos, por projeto ou por data' : 'Aproximar os cartões: juntos, por projeto ou por data'} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 4, id: null, so: 'aproximar' }) }}><Icone n="aproximar" /></button>}
          <button className="botao-icone" aria-label="Quanto o quadro gasta" aria-expanded={gasto} data-cheio={cheio(aVista) || undefined} title={cheio(aVista) ? `Quanto o quadro gasta: ${aVista} cartões à vista, dá para arquivar` : 'Quanto o quadro gasta, e os arquivados'} onClick={() => setGasto(!gasto)}><Icone n="consumo" /></button>
        </div></div>
        <div className="plano" style={{ transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.z})` }}>
          <svg className="fios" width="1" height="1" aria-hidden="true">
            {visiveis.map((c) => { const d = c.preso && aVistaDe(cartoes.find((x) => x.id === c.preso)); return d && <Fio key={'p' + c.id} de={lugar(c)} para={lugar(d)} presa cor={c.cor} corte={corte(() => soltarBalao(c.id))} /> })}
            {ligacoes.map(({ c, p, l }) => <Fio key={c.id + l.para} de={lugar(c)} para={lugar(p)} corte={corte(() => desligar(c.id, p.id, l.rotulo))} />)}
            {guardadas.map(({ a, b }) => <Fio key={'g' + a.id + b.id} de={lugar(a)} para={lugar(b)} />)}
            {fio?.ponta && (() => { const c = cartoes.find((x) => x.id === fio.de); return c && <Fio de={lugar(c)} para={{ ...fio.ponta, w: 0, h: 0 }} /> })()}
          </svg>
          {ligacoes.map(({ c, p, l }) => <NomeDoFio key={c.id + l.para} de={lugar(c)} para={lugar(p)} rotulo={l.rotulo} aoMudar={(r) => { if (r === null) desligar(c.id, p.id, l.rotulo); else ligar(c.id, p.id, r) }} />)}
          {visiveis.map((c) => {
            const p = lugar(c), nota = c.tipo === 'nota', dentro = c.tipo === 'pilha' ? dentroDe(c.id) : null, diz = dentro && rodapeDaPilha(c, dentro)
            return (
              <article key={c.id} data-cartao={c.id} className={'folha ' + (nota ? 'anotacao ' : dentro ? 'pilha ' : '') + (ditando === c.id ? 'ditando ' : '') + (sel.has(c.id) ? 'escolhida ' : '') + (c.veredito ?? '')}
                onPointerDownCapture={(e) => { if (!fio || fio.ponta || e.button) return; e.preventDefault(); e.stopPropagation(); setFio(null); if (fio.de !== c.id) ligar(fio.de, c.id) }}
                onPointerDown={(e) => { if (e.button || (e.target as Element).closest('button, input')) return; if (e.shiftKey || comCtrl(e)) { e.preventDefault(); alternar(c.id) } else if (!sel.has(c.id)) setSel(new Set([c.id])) }}
                style={{ left: p.x, top: p.y, width: p.w, height: p.h, zIndex: noAr(c) ? 1e6 + (c.z ?? 0) : c.z ?? 0, '--cor': c.cor ?? c.projeto?.cor ?? 'var(--faint)' } as object} aria-label={dentro ? `${dentro.length} cartões colapsados` : c.titulo}>
                <header onPointerDown={(e) => mexer(e, c, false)} onDoubleClick={() => { if (!nota) ampliar(c) }}>
                  {nota ? <Icone n={c.preso ? 'balao' : 'nota'} /> : dentro ? <Icone n="colapsar" /> : <i className="ponto" />}<b title={dentro ? undefined : c.titulo}>{dentro ? `${dentro.length} cartões` : nota ? (c.preso ? 'Balão' : 'Nota') : c.titulo}</b>{c.versao > 1 && <small>versão {c.versao}</small>}
                  {nota && <><button className="botao-icone" aria-label="Continuar falando" title="Continuar falando nesta nota" onPointerDown={(e) => e.stopPropagation()} onClick={() => falar({ id: c.id, texto: c.texto })}><Icone n="microfone" /></button>
                    <button className="botao-icone" aria-label="Mandar para o terminal" title="Mandar para o terminal, com o que está ligado" onPointerDown={(e) => e.stopPropagation()} onClick={() => setPlano(c.id)}><Icone n="enviar" /></button></>}
                  <button className="botao-icone" aria-label={nota ? 'Tirar a nota' : 'Tirar do quadro'} title="Tirar do quadro" onPointerDown={(e) => e.stopPropagation()} onClick={() => tirar([c])}><Icone n="fechar" /></button>
                </header>
                {nota ? <TextoDaNota c={c} foco={foco === c.id} travada={ditando === c.id} aoErro={aoErro} aoVazia={() => { if (!c.liga?.length) tirarVazia(c) }} />
                  : <div className={'miolo' + (dentro || PEGA.includes(c.tipo) ? ' pega' : '')} onPointerDown={dentro || PEGA.includes(c.tipo) ? (e) => mexer(e, c, false) : undefined} onDoubleClick={() => ampliar(c)}>{dentro ? <Monte dentro={ordemDeLeitura(dentro)} /> : <Conteudo c={c} />}</div>}
                {c.nota && <p className="nota" title={c.nota}>{c.nota}</p>}
                {dentro && <footer>{diz && (diz.novas ? <span className="situacao"><Icone n="informacao" />{diz.texto}</span> : <span className="dica">{diz.texto}</span>)}<button className="botao" onClick={() => emOrdem(() => expandir(c))}><Icone n="expandir" />Expandir</button></footer>}
                {!nota && !dentro && <footer>
                  {c.veredito ? <span className="carimbo situacao" title={carimbo(c).dica}><Icone n={c.veredito === 'aprovado' ? 'aprovar' : 'rejeitar'} />{carimbo(c).texto}</span> : c.terminal && <>
                    <button className="botao" onClick={() => veredito(c, 'aprovado')}><Icone n="aprovar" />Aprovar</button><button className="botao" onClick={() => veredito(c, 'rejeitado')}><Icone n="rejeitar" />Rejeitar</button></>}
                  {vaiAoCovil(c) && <button className="botao-icone" aria-label={nomeDoCompartilhar(c)} title={indo.includes(c.id) ? 'Indo para o Covil...' : nomeDoCompartilhar(c)} aria-busy={indo.includes(c.id)} aria-pressed={c.covil === c.versao} onClick={() => { compartilhar([c]) }}><Icone n={indo.includes(c.id) ? 'trabalhando' : 'compartilhar'} /></button>}
                  <button className="botao-icone" aria-label="Ampliar e comentar" title="Ampliar e comentar" onClick={() => setAberto(c.id)}><Icone n="comentar" /></button>
                  {c.terminal && ts.some((x) => x.id === c.terminal) && <button className="botao-icone" aria-label="Ir ao terminal" title="Ir ao terminal" onClick={() => irAo(c.terminal!)}><Icone n="irPara" /></button>}
                </footer>}
                <i className="puxador" title="Puxe até outro bloco para ligar" onPointerDown={(e) => puxar(e, c)} />
                <i className="alca" onPointerDown={(e) => mexer(e, c, true)} />
              </article>
            )
          })}
          {laco && <div className="laco" style={{ left: laco.x, top: laco.y, width: laco.w, height: laco.h }} />}
        </div>
        {escolhidos.length > 1 && !laco && !mexendo && <div className="escolha" role="toolbar" aria-label="Selecionados" onPointerDown={(e) => e.stopPropagation()}>
          <b>{escolhidos.length} selecionados</b>
          <button className="botao-icone" aria-label="Colapsar em um cartão" title="Colapsar em um cartão" onClick={() => emOrdem(() => colapsar(escolhidos))}><Icone n="colapsar" /></button>
          <button className="botao-icone" aria-label="Copiar" title="Copiar (Ctrl+C)" onClick={() => emOrdem(() => copiar(escolhidos))}><Icone n="copiar" /></button>
          <button className="botao-icone" aria-label="Duplicar" title="Duplicar (Ctrl+D)" onClick={() => emOrdem(() => duplicar(idsEscolhidos))}><Icone n="duplicar" /></button>
          <button className="botao-icone" aria-label="Compartilhar com o Covil" title="Compartilhar com o Covil" aria-busy={escolhidos.some((c) => indo.includes(c.id))} onClick={() => { compartilhar(escolhidos) }}><Icone n="compartilhar" /></button>
          <button className="botao-icone" aria-label="Arquivar" title="Arquivar: sai da tela e fica guardado" onClick={() => emOrdem(() => arquivar(escolhidos))}><Icone n="arquivar" /></button>
          <button className="botao-icone" aria-label="Tirar do quadro" title="Tirar do quadro (Delete)" onClick={() => { tirar(escolhidos) }}><Icone n="descartar" /></button>
        </div>}
        {gasto && <GastoDoQuadro cartoes={cartoes} arquivados={arquivados} ir={(c) => { const v = aVistaDe(c); if (v) irAoBloco(v); else setAberto(c.id) }} abrir={(c) => setAberto(c.id)} arquivar={arquivar} trazer={trazer} apagar={tirar} aoFechar={() => setGasto(false)} aoErro={aoErro} />}
        {!visiveis.length && <div className="vazia quadro-vazio"><Icone n="quadro" /><p>{cartoes.length ? 'Nada com esse filtro.' : 'Aqui aparecem as propostas, prévias e referências. Peça a um terminal para mostrar no quadro, arraste uma imagem para cá, ou clique com o botão direito para escrever uma nota.'}</p></div>}
      </div>
      {menu && <Menu key={menu.x + ',' + menu.y} x={menu.x} y={menu.y} itens={itensDo(menu)} aoFechar={() => setMenu(null)} {...(cartoes.find((x) => x.id === menu.id)?.tipo === 'nota' ? { cores, cor: cartoes.find((x) => x.id === menu.id)!.cor, aoCor: (k: string | null) => { pedir('editarNota', { id: menu.id, cor: k }).catch(aoErro) } } : {})} />}
      {plano && <MandarPlano id={plano} ts={claudes} atual={atual} aoFechar={() => setPlano(null)} aoErro={aoErro} recado={recado} />}
      {cAberto && <Ampliado c={cAberto} lista={ordemDeLeitura((cAberto.pilha ? dentroDe(cAberto.pilha) : visiveis).filter((c) => c.tipo !== 'nota' && c.tipo !== 'pilha'))} trocar={(id) => { setAberto(id); irAoBloco(aVistaDe(cartoes.find((x) => x.id === id))!) }} ts={claudes} atual={claudes.some((x) => x.id === atual) ? atual : null} aoFechar={() => setAberto(null)} aoErro={aoErro} recado={recado} />}
    </section>
  )
}
