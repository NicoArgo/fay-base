import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bola, Icone } from './icones'
import { Acao, Esqueleto, Segurar } from './Pecas'
import { Janela } from './Janelas'
import { nomeDe, pedir, type TerminalDados } from './nucleo'
import { emCurso } from './emCurso'
import { emudecer } from './Voz'

type Fonte = { id: string; nome: string; miniatura: string | null }
type Quadro = { arquivo: string; t: number }
type Pronta = { id: string; quadros: Quadro[]; partes: { de: number; texto: string }[]; semFala: string }
type Fase = { f: 'parada' } | { f: 'escolher'; fontes: Fonte[] | null; sistema?: boolean } | { f: 'gravando' } | { f: 'lendo' } | { f: 'revisar'; g: Pronta }
const MAXIMO = 15 * 60 // segundos
const relogio = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')

export function Gravacao({ lugar, ts, atual, controle, aoErro, enviar, avisar }: { avisar: (texto: string, tipo?: 'info' | 'feito', desfazer?: () => void) => void; lugar: HTMLElement | null; ts: TerminalDados[]; atual: string | null; controle: { current: (() => void) | null }; aoErro: (e: Error) => void; enviar: (t: string, texto: string) => Promise<string | void> }) {
  const [fase, setFase] = useState<Fase>({ f: 'parada' })
  const [comVoz, setComVoz] = useState(true)
  const [pausada, setPausada] = useState(false)
  const [segundos, setSegundos] = useState(0)
  const [fora, setFora] = useState<Set<string>>(new Set())
  const [para, setPara] = useState('')
  const [nota, setNota] = useState('')
  const [mandando, setMandando] = useState(false)
  const viva = useRef<{ g: MediaRecorder; parar: (largar: boolean) => void } | null>(null)

  const escolher = useCallback(async () => {
    pedir('mostrar').catch(() => {})
    // No Wayland quem mostra as telas é o sistema, e só depois do clique em Escolher.
    if (await pedir<boolean>('wayland').catch(() => false)) return setFase({ f: 'escolher', fontes: null, sistema: true })
    setFase({ f: 'escolher', fontes: null })
for (const tipo of ['screen', 'window'])
      pedir<Fonte[]>('fontes', tipo).then((l) => setFase((x) => (x.f === 'escolher' ? { f: 'escolher', fontes: tipo === 'screen' ? [...l, ...(x.fontes ?? [])] : [...(x.fontes ?? []), ...l] } : x))).catch(aoErro)
  }, [aoErro])

  const escolherNoSistema = async () => {
    const [f] = await pedir<Fonte[]>('fontes', 'sistema')
    if (!f) throw new Error('Nenhuma tela escolhida.')
    await comecar(f.id)
  }
  const comecar = async (fonte: string) => {
    let id = ''
    const trilhas: MediaStreamTrack[] = []
    try {
      await pedir('escolherFonte', fonte)
      const tela = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 12 }, audio: false })
      trilhas.push(...tela.getTracks())
      if (comVoz) trilhas.push(...(await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })).getTracks())
      id = (await pedir<{ id: string }>('novaGravacao')).id
    } catch (e) { trilhas.forEach((t) => t.stop()); setFase({ f: 'parada' }); return aoErro(new Error((e as Error).name === 'NotFoundError' ? 'Não achei microfone. Desmarque a voz ou ligue um.' : 'Não consegui gravar: ' + (e as Error).message)) }
    const g = new MediaRecorder(new MediaStream(trilhas), { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 3e6 })
    // Um pedaço de cada vez, na ordem: fora de ordem o vídeo não abre.
    let ordem: Promise<unknown> = Promise.resolve(), falhou: Error | null = null, largada = false, contados = 0, chegou = 0
    g.ondataavailable = (e) => { chegou += e.data.size; ordem = ordem.then(async () => { if (!falhou && !largada && e.data.size) await pedir('gravarPedaco', { id, bytes: new Uint8Array(await e.data.arrayBuffer()) }) }).catch((x) => { falhou = x }) }
    const conta = setInterval(() => { if (g.state !== 'recording') return; setSegundos(++contados); if (contados >= MAXIMO) viva.current?.parar(false) }, 1000)
    g.onstop = async () => {
      clearInterval(conta); trilhas.forEach((t) => t.stop()); viva.current = null; emudecer(false)
      if (largada) { setFase({ f: 'parada' }); await ordem; return void pedir('descartarGravacao', { id }).catch(aoErro) }
      setFase({ f: 'lendo' }); pedir('mostrar').catch(() => {})
      try {
        await ordem
        if (falhou) throw falhou
        const r = await pedir<Pronta>('processarGravacao', { id })
        setFora(new Set()); setNota(''); setPara(ts0.current.some((t) => t.id === atual0.current && t.avisa) ? atual0.current! : '')
        setFase({ f: 'revisar', g: r })
      } catch (e) { setFase({ f: 'parada' }); aoErro(e as Error); pedir('descartarGravacao', { id }).catch(() => {}) }
    }
    // Sem imagem o gravador não solta nada: avisa cedo, em vez de deixar falar à toa.
    const vigia = setInterval(() => { if (viva.current?.g !== g || chegou) return clearInterval(vigia); if (contados >= 6) { clearInterval(vigia); viva.current.parar(true); aoErro(new Error('A tela escolhida não mandou imagem. Escolha outra.')) } }, 500)
    trilhas[0].onended = () => viva.current?.parar(false) // a janela gravada foi fechada
    viva.current = { g, parar: (l) => { largada = l; if (g.state !== 'inactive') g.stop(); else if (viva.current?.g === g) g.onstop?.(new Event('stop')) } }
    emudecer(true); setSegundos(0); setPausada(false); setFase({ f: 'gravando' })
    // O diálogo some antes: senão a primeira imagem é ele.
    setTimeout(() => { if (viva.current?.g === g) g.start(2000) }, 350)
  }
  const ts0 = useRef(ts), atual0 = useRef(atual)
  const fase0 = useRef(fase.f)
  fase0.current = fase.f; ts0.current = ts; atual0.current = atual
  const pausar = () => { const g = viva.current?.g; if (!g) return; if (g.state === 'paused') g.resume(); else g.pause(); setPausada(g.state === 'paused') }
  useEffect(() => { controle.current = () => { if (viva.current) viva.current.parar(false); else if (fase.f === 'parada') escolher() } }, [controle, escolher, fase.f])
  useEffect(() => () => viva.current?.parar(true), [])
  // Conferir também conta: as imagens escolhidas e a fala corrigida só existem nesta tela.
  useEffect(() => { emCurso('gravacao', ['gravando', 'lendo', 'revisar'].includes(fase.f)) }, [fase.f])

  const mandar = async (g: Pronta) => {
    setMandando(true)
    try {
      const { texto } = await pedir<{ texto: string }>('concluirGravacao', { id: g.id, quadros: g.quadros.filter((q) => !fora.has(q.arquivo)), partes: g.partes.filter((p) => p.texto.trim()), observacao: nota.trim() })
      await enviar(para, texto); setFase({ f: 'parada' })
    } finally { setMandando(false) }
  }
  /** Some na hora e só apaga depois do prazo do Desfazer: aqui o Esc também descarta, e a fala de 15 minutos ia junto. */
  const largar = (g: Pronta) => {
    setFase({ f: 'parada' })
    const relogio = setTimeout(() => pedir('descartarGravacao', { id: g.id }).catch(aoErro), 7500)
    avisar('Gravação descartada.', 'feito', () => {
      if (fase0.current !== 'parada') return aoErro(new Error('Já há outra gravação em curso. A anterior foi descartada.'))
      clearTimeout(relogio); setFase({ f: 'revisar', g })
    })
  }
  const mudarFala = (g: Pronta, i: number, texto: string) => setFase({ f: 'revisar', g: { ...g, partes: g.partes.map((p, j) => (j === i ? { ...p, texto } : p)) } })

  return (
    <>
      {lugar && createPortal(fase.f === 'gravando' ? <div className="gravando" role="status"><i className={'luz' + (pausada ? ' parada' : '')} /><span><span className="so-leitor">{pausada ? 'Pausada' : 'Gravando'} </span>{relogio(segundos)}</span>
        <button className="botao-icone" aria-label={pausada ? 'Continuar' : 'Pausar'} title={pausada ? 'Continuar' : 'Pausar'} onClick={pausar}><Icone n={pausada ? 'continuar' : 'pausar'} /></button><button className="botao principal" aria-label="Terminar" title="Terminar a gravação (Ctrl+Alt+G)" onClick={() => viva.current?.parar(false)}><Icone n="parar" /><span>Terminar</span></button>
        <Segurar className="botao-icone" icone="descartar" aria-label="Descartar a gravação" title="Segure para descartar a gravação" aoSoltar={() => avisar('Segure o botão para descartar a gravação.')} aoFazer={() => viva.current?.parar(true)} /></div>
        : <button aria-label={fase.f === 'lendo' ? 'Lendo a gravação' : 'Gravar tela'} className={'botao-icone gravar' + (fase.f === 'lendo' ? ' trabalhando' : '')} disabled={fase.f !== 'parada'} title={fase.f === 'lendo' ? 'Lendo a gravação' : 'Gravar a tela falando (Ctrl+Alt+G)'} onClick={escolher}>{fase.f === 'lendo' ? <Icone n="trabalhando" /> : <Bola />}</button>, lugar)}
      {fase.f === 'escolher' && <Janela titulo="Gravar a tela" larga aoFechar={() => setFase((x) => (x.f === 'escolher' ? { f: 'parada' } : x))}>
        <p>Mostre e fale. No fim você confere cada imagem antes de o Claude ver.</p>
        <label className="chave"><input type="checkbox" checked={comVoz} onChange={(e) => setComVoz(e.target.checked)} /> Gravar a minha voz</label>
        {fase.sistema ? <div className="acoes"><Acao className="botao principal" icone="quadro" aoErro={aoErro} aoClicar={escolherNoSistema}>Escolher a tela</Acao></div> : !fase.fontes && <Esqueleto linhas={3} classe="fonte" dizer="Procurando telas e janelas" />}
        <div className="fontes">{fase.fontes?.map((f) => <button key={f.id} className="fonte" onClick={() => comecar(f.id)}>{f.miniatura ? <img src={f.miniatura} alt="" /> : <span className="sem-imagem"><Bola /></span>}<span className="nome">{f.nome}</span></button>)}</div>
      </Janela>}
      {fase.f === 'revisar' && <Janela titulo="Conferir a gravação" imensa aoFechar={() => { if (!mandando) largar(fase.g) }}>
        <p>Clique numa imagem para tirá-la. O que sair daqui é apagado, e o vídeo também: vai só o que está à vista.</p>
        <div className="revisao">
          <div className="quadros">{fase.g.quadros.map((q) => <button key={q.arquivo} className="quadro-chave" aria-pressed={!fora.has(q.arquivo)} onClick={() => setFora((s) => { const n = new Set(s); if (!n.delete(q.arquivo)) n.add(q.arquivo); return n })}><img src={`fay-quadro://g/${fase.g.id}/${q.arquivo}`} alt={'Tela aos ' + relogio(q.t)} /><small>{relogio(q.t)}{fora.has(q.arquivo) ? ' · fora' : ''}</small></button>)}</div>
          <div className="falas">{fase.g.partes.map((p, i) => <label key={i} className="rotulo">{relogio(p.de)}<textarea className="campo" rows={2} value={p.texto} onChange={(e) => mudarFala(fase.g, i, e.target.value)} /></label>)}
            {!fase.g.partes.length && <p className="vazio">{fase.g.semFala || 'Nenhuma fala na gravação.'}</p>}</div>
        </div>
        <footer>
          <select className="campo destino" aria-label="Terminal" value={para} onChange={(e) => setPara(e.target.value)}><option value="" disabled>escolha o terminal</option>{ts.filter((t) => t.avisa).map((t) => <option key={t.id} value={t.id}>{t.projeto.nome}: {nomeDe(t)}</option>)}</select>
          <input className="campo observacao" data-foco placeholder="O que você quer que ele faça" aria-label="Observação" value={nota} onChange={(e) => setNota(e.target.value)} />
          <Acao icone="enviar" className="botao principal" disabled={!para || mandando || fora.size === fase.g.quadros.length} aoErro={aoErro} aoClicar={() => mandar(fase.g)}>Enviar</Acao><button className="botao" disabled={mandando} onClick={() => largar(fase.g)}><Icone n="descartar" />Descartar</button>
        </footer>
      </Janela>}
    </>
  )
}
