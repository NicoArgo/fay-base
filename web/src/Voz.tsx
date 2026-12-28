import { contarToques } from './toques'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { criarEscuta } from './escuta'
import { DICA_DE_RESPOSTA, dito, emPedacos, semMarcas, lerConfirmacao, montarFala, type Comando, type Contexto, pedeDitado } from './comando'
import { aQuemResponde, alvoDe, calarSo, decidirFala, vaiJa, type Pendente } from './destino'
import { criarGravador } from './gravador'
import { anel, anelLigado } from './anel'
import { emCurso } from './emCurso'
import type { NaConversa } from './Conversa'
import { Icone } from './icones'
import { pedir } from './nucleo'
import type { Preferencias } from './preferencias'

// ---------- falar ----------
let tocando: HTMLAudioElement | null = null
let vez = 0
const cortar = () => { vez++; anel(null); if (tocando) { const { src } = tocando; tocando.pause(); tocando = null; setTimeout(() => URL.revokeObjectURL(src), 2000) /* pode estar carregando ainda */ } falandoDe = null }
export function calar() { cortar(); for (const x of fila.splice(0)) x.fim?.(false) }
/** O microfone abriu: ela para de falar, e o que os outros terminais têm a dizer fica para depois. */
function ceder() {
  const comecou = !naBoca || ouvida === daVez, { ficam, saem } = calarSo(comecou ? fila : [naBoca!, ...fila], daVez, comecou)
  naBoca = null; cortar(); fila.splice(0, fila.length, ...ficam); for (const x of saem) x.fim?.(false)
}
/** Com o microfone aberto, a tela não troca sozinha: a fala em curso iria parar no terminal que apareceu. */
export const microfoneAberto = () => escutando
/** O terminal por quem ela fala. `semVolta`: a resposta não vai por voz (permissão). */
export type DeQuem = { t: string; nome: string; cor?: string; semVolta?: boolean }
let falandoDe: DeQuem | null = null
/** Ela acabou de falar por ele: até a hora `ate`, o que o dono começar a dizer volta para lá. */
type Convite = DeQuem & { ate: number; prazo: number }
let convite: Convite | null = null, aoConvite: (c: Convite | null) => void = () => {}
const convidar = (c: Convite | null) => { if (c === convite) return; convite = c; aoConvite(c) }
/** `fala`: os pedaços da mesma frase têm o mesmo número; `daVez` é o da que está tocando. */
type Pedaco = { t: string; fala: number; de?: DeQuem; fim?: (inteira: boolean) => void; falhou?: (e: unknown) => void }
const fila: Pedaco[] = []
let falas = 0, daVez = 0
/** O pedaço que saiu da fila, e a última frase que chegou a soar: entre uma coisa e outra o som ainda está sendo feito. */
let naBoca: Pedaco | null = null, ouvida = 0
let adiantado: { t: string; som: Promise<{ som: string }> } | null = null
const pedirSom = (t: string, p: Preferencias) => pedir<{ som: string }>('dizer', { texto: t, voz: p.voz, velocidade: p.velocidade })
let falando = false
/** Com o microfone aberto ela espera a vez: outro terminal que termina não fala por cima dele. */
let escutando = false
/** No modo conversa, enquanto ela pensa ou fala. O microfone segue aberto, mas só uma fala firme por cima conta. */
let vezDela = false
export const darVez = (dela: boolean) => { vezDela = dela }
/** Fala por cima: volume e tempo que separam "ele falou" de estalo ou resto da voz dela que o cancelamento de eco deixou. */
const POR_CIMA = 0.045, POR_CIMA_MS = 480
/** Pausa que passa a vez para ela. A transcrição já corre dentro deste tempo. */
const SILENCIO_DA_CONVERSA = 1600
let mudo = false
/** Gravando a tela, ela se cala: a fala dela entraria na gravação. */
export function emudecer(sim: boolean) { mudo = sim; if (sim) calar() }
export let ultimaFala = ''
/** Diz uma frase de cada vez. Calar esvazia a fila e corta no meio. Devolve se foi dita até o fim. */
export async function dizer(texto: string, p: Preferencias, de?: DeQuem): Promise<boolean> {
  if (!texto) return false
  ultimaFala = texto
  if (mudo) return false
  const fala = ++falas, pedacos: Pedaco[] = emPedacos(texto).map((t) => ({ t, de, fala }))
  const dita = new Promise<boolean>((ok, nao) => { pedacos.at(-1)!.fim = ok; pedacos.at(-1)!.falhou = nao }); dita.catch(() => {})
  fila.push(...pedacos)
  if (!falando) await falar(p)
  return dita
}
async function falar(p: Preferencias) {
  falando = true; emCurso('fala', true)
  let primeira = true, minha = vez, ultimo: DeQuem | undefined
  try {
    while (fila.length) {
      minha = vez
      const eu = fila.shift()!, { t, de, fim } = eu; daVez = eu.fala; naBoca = eu
      try {
      // A voz própria tira o Whisper da placa: com ele falando ao microfone, só se pede o som depois.
      while (escutando && p.voz === 'fay') await new Promise((ok) => setTimeout(ok, 150))
      if (minha !== vez) continue
      const { som: pronto } = await (adiantado?.t === t ? adiantado.som : pedirSom(t, p))
      adiantado = null
      if (minha !== vez) continue
      if (fila.length) { const s = pedirSom(fila[0].t, p); s.catch(() => {}); adiantado = { t: fila[0].t, som: s } } // a próxima se faz enquanto esta toca
      while (escutando) await new Promise((ok) => setTimeout(ok, 150))
      if (minha !== vez) continue
      const a = new Audio(URL.createObjectURL(new Blob([Uint8Array.from(atob(pronto), (c) => c.charCodeAt(0))], { type: 'audio/wav' })))
      tocando = a
      const an = await analisar(a)
      if (primeira && an && anelLigado()) { lamina(); await new Promise((ok) => setTimeout(ok, 320)) }
      primeira = false
      if (minha !== vez) continue // calou enquanto o som se ligava
      ouvida = eu.fala; falandoDe = de ?? null; if (de) convidar(null)
      anel({ modo: 'fala', quem: de ? `Fay, por ${de.nome}` : 'Fay', texto: semMarcas(t), dono: de?.cor }, an)
      await new Promise<void>((ok) => { a.onended = a.onerror = a.onpause = () => ok(); a.play().catch(() => ok()) })
      URL.revokeObjectURL(a.src)
      if (tocando === a) tocando = null
      if (minha === vez) { ultimo = de; fim?.(true) }
      } catch (e) {
        // A voz falhou nesta frase: cai ela inteira, e as dos outros seguem.
        adiantado = null; for (const x of [eu, ...fila.filter((x) => x.fala === eu.fala)]) x.falhou?.(e)
        fila.splice(0, fila.length, ...fila.filter((x) => x.fala !== eu.fala))
      } finally { if (naBoca === eu) naBoca = null; if (!fila.includes(eu)) fim?.(false) /* já respondida, não muda nada; de volta à fila, ainda vai ser dita */ }
    }
  } finally {
    falando = false; emCurso('fala', false); for (const x of fila.splice(0)) x.fim?.(false); if (minha === vez) anel(null); /* calada, o anel já pode ser do microfone */ som?.suspend().catch(() => {})
    // O prazo conta do fim da última fala. Se ela perguntou, o microfone abre logo em seguida e o convite sai de cena.
    if (minha === vez) { falandoDe = null; const prazo = p.volta * 1000; if (ultimo && !ultimo.semVolta && prazo && !escutando && !vezDela) convidar({ ...ultimo, prazo, ate: Date.now() + prazo }) }
  }
}
let som: AudioContext | null = null
/** Passa a voz por um medidor, para o anel seguir. Sem saída de som o contexto não anda, e aí ela toca direto. */
export async function analisar(a: HTMLAudioElement) {
  try {
    som ??= new AudioContext()
    await Promise.race([som.resume(), new Promise((ok) => setTimeout(ok, 300))])
    if (som.state !== 'running') return null
    const an = som.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0.75
    som.createMediaElementSource(a).connect(an).connect(som.destination)
    return an
  } catch { return null }
}
/** O toque que anuncia a voz: lâmina curta, duas notas. */
function lamina() {
  if (!som) return
  for (const [f, d] of [[1760, 0], [2640, 0.05]]) {
    const t = som.currentTime + d, o = som.createOscillator(), g = som.createGain()
    o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.12, t + 0.25)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32)
    o.connect(g).connect(som.destination); o.start(t); o.stop(t + 0.35)
  }
}
/** Um toque curto, para quem apertou o atalho com a FAY atrás saber que ela ouviu. */
function toque(hz: number) {
  const c = new AudioContext(), o = c.createOscillator(), g = c.createGain()
  o.frequency.value = hz; g.gain.setValueAtTime(0.08, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.15)
  o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.16); o.onended = () => c.close()
}

// ---------- ouvir ----------
type Fase = { f: 'parada' } | { f: 'ouvindo'; desde: number; p?: Pendente; conversa?: boolean; nota?: boolean } | { f: 'entendendo' } | ({ f: 'conferir' } & Pendente) | { f: 'erro'; texto: string }
/** Por que o microfone abriu: ele chamou; ela fez uma pergunta; ela quer confirmar o que ouviu. */
type Modo = { m: 'livre' } | { m: 'resposta'; t: string } | { m: 'confirma'; p: Pendente } | { m: 'conversa' } | { m: 'nota'; alvo: AlvoDaNota }
/** Onde a fala vira nota: num lugar do quadro, presa a um cartão, ou no fim de uma nota que já existe (`id`, com o texto dela). */
export type AlvoDaNota = { x?: number; y?: number; preso?: string; pasta?: string; id?: string; texto?: string }
/** `ditando`: a nota que está sendo escrita pela voz, que não aceita teclado nessa hora. */
export type DaNota = { q: 'ditando'; id: string | null } | { q: 'pronta' } | { q: 'erro'; texto: string }
export type Controle = { apertar: () => void; soltar: () => void; alternar: () => void; atalho: (hora?: number) => boolean; tecla: (q: 'toque' | 'segurou' | 'soltou' | 'junto') => void; responder: (t: string) => void; conversar: () => void; largar: () => void; ditar: (alvo: AlvoDaNota) => void; propor: (texto: string, t: string) => void }
/** Resposta é curta: 4 s calado para enviar um "sim" seria uma eternidade. */
const SILENCIO_DA_RESPOSTA = 2000
const MAXIMO = 3 * 60 * 1000
/** Falando para o quadro, o silêncio não encerra: ele pensa em voz alta. O teto é para microfone esquecido. */
const MAXIMO_DA_NOTA = 30 * 60 * 1000

export function Voz({ lugar, contexto, prefs, controle, aoComando, enviar, aoDescartar, conversando, repouso, aoConversa, aoNota }: {
  lugar: HTMLElement | null; contexto: () => Contexto; prefs: Preferencias; controle: { current: Controle | null }
  aoComando: (c: Comando) => void; enviar: (t: string, texto: string, clicou: boolean, fica?: boolean) => Promise<string | void>; aoDescartar: (desfazer: () => void) => void
  /** `repouso`: a conversa está na tela inicial, sem uso. Quem acabou de falar tem a vez. */
  conversando: boolean; repouso: boolean; aoConversa: (m: NaConversa) => void; aoNota: (m: DaNota) => void
}) {
  const [fase, setFase] = useState<Fase>({ f: 'parada' })
  const [nivel, setNivel] = useState(0)
  const [, tique] = useState(0)
  const ouvindo = useRef<{ parar: (largar: boolean) => void; interromper?: () => void } | null>(null)
  const naConversa = useRef({ conversando, repouso, aoConversa })
  naConversa.current = { conversando, repouso, aoConversa }
  const naNota = useRef(aoNota)
  naNota.current = aoNota
  /** Passa a escuta em curso para o quadro, sem parar de ouvir. */
  const virarNota = useRef<(() => void) | null>(null)
  const apertado = useRef(0), daTecla = useRef(false), assumiu = useRef(false)
  const dePorta = useRef(false)
  const campo = useRef<HTMLTextAreaElement>(null)

  const [convidado, setConvidado] = useState<Convite | null>(null)
  /** Para quem vai o que ele está dizendo, se não for o da tela. Trava quando o microfone abre: o prazo é para começar. */
  const [destino, setDestino] = useState<string | null>(null), destinoRef = useRef(destino), volta = useRef<string | null>(null)
  const mirar = (t: string | null) => { destinoRef.current = t; setDestino(t) }
  useEffect(() => {
    let r = 0
    aoConvite = (c) => { clearTimeout(r); setConvidado(c); if (c) { r = window.setTimeout(() => convidar(null), c.ate - Date.now()); if (!document.hasFocus()) anel({ modo: 'fala', quem: `Responder a ${c.nome}`, dono: c.cor, prazo: c.ate - Date.now() }) } else if (!falando && !ouvindo.current) anel(null) }
    // Mexeu num terminal: já mudou de assunto. Ctrl sozinho não conta, porque é o botão dela.
    const f = (e: Event) => { if (convite && (e.target as Element).closest?.('.painel, .lateral') && !(e instanceof KeyboardEvent && /^(Control|Shift|Alt|Meta|AltGraph)$/.test(e.key)) && !(e.target as Element).closest('.falar')) convidar(null) }
    window.addEventListener('keydown', f, true); window.addEventListener('pointerdown', f, true)
    return () => { clearTimeout(r); aoConvite = () => {}; window.removeEventListener('keydown', f, true); window.removeEventListener('pointerdown', f, true) }
  }, [])

  const rodada = useRef(0) // Esc no meio, ou uma fala nova, invalida o que ainda está sendo transcrito
  /** Falas já ditas e ainda em transcrição. Falar de novo não as invalida: antes, o segundo pedido apagava o primeiro, calado
      (vistoria de 24/12/2026). O Esc em "Entendendo", sim. */
  const esperando = useRef(new Set<number>())
  /** O que uma fala anterior ainda precisa perguntar ou fazer, para quando a de agora acabar. */
  const tarde = useRef<(() => void)[]>([])
  const escoar = () => { if (faseRef.current.f === 'parada' && !ouvindo.current) tarde.current.shift()?.() }
  const adiar = (f: () => void) => { tarde.current.push(f); escoar() }
  const [ouvi, setOuvi] = useState('')
  const descartar = useRef(aoDescartar)
  descartar.current = aoDescartar

  /** Uma frase vira texto. Falhou, tenta mais uma vez antes de dar por perdida. */
  const transcrever = useCallback(async (som: Blob, antes: string) => {
    const c = contexto(), bytes = new Uint8Array(await som.arrayBuffer())
    const nomes = ['Fay', 'Claude Code', 'opencode', 'Antigravity', ...new Set([...c.terminais.map((t) => t.projeto), ...c.projetos.slice(0, 15).map((p) => p.nome)])]
    const vez = async () => pedir<{ texto: string; certeza?: number }>('ouvir', { arquivo: await pedir<string>('guardarSom', bytes), nomes, antes })
    return vez().catch(vez)
  }, [contexto])

  const comecarRef = useRef((_: Modo) => {})
  const faseRef = useRef(fase)
  faseRef.current = fase
  // Da primeira palavra até o pedido sair: entendendo e conferindo, o que ele disse só existe aqui.
  useEffect(() => { emCurso('microfone', fase.f !== 'parada' && fase.f !== 'erro') }, [fase.f])
  useEffect(() => { if (fase.f !== 'parada') return; const r = setTimeout(escoar, 300); return () => clearTimeout(r) }, [fase])
  // Aviso de erro esquecido na tela segurava as perguntas dos terminais: ela só abre o microfone com tudo parado.
  useEffect(() => { if (fase.f !== 'erro') return; const r = setTimeout(() => setFase({ f: 'parada' }), 6000); return () => clearTimeout(r) }, [fase])
  /** Mostra o que ouviu, pergunta em voz alta e já abre o microfone para a resposta. O que ele disse não se lê de volta (dono, 23/12/2026):
      está na tela, ou no anel. Só o pedido montado na conversa se lê, porque quem escreveu foi ela. */
  const perguntar = useCallback(async (p: Pendente, abre = dito(p.por === 'manual' ? 'duvida' : p.por, 'projeto ' + (contexto().terminais.find((x) => x.id === p.t)?.projeto ?? ''))) => {
    const minha = ++rodada.current
    setFase({ f: 'conferir', ...p })
    // Duas perguntas sem um sim: é barulho ou conversa de outra pessoa, e o cartão espera o clique.
    if (prefs.fala === 'nada' || p.vezes >= 2 || p.por === 'manual') return
    const curto = p.texto.length > 260 ? p.texto.slice(0, 260).replace(/\s+\S*$/, '') + '. O resto está na tela.' : p.texto
    const inteira = await dizer(p.por === 'pedido' ? `${abre} ${curto}` : abre, prefs).catch(() => false)
    if (inteira && minha === rodada.current) comecarRef.current({ m: 'confirma', p: { ...p, vezes: p.vezes + 1 } })
  }, [contexto, prefs])

  const mandar = useCallback(async (p: Pendente, clicou: boolean, avisa = false) => {
    if (!p.t || !p.texto.trim()) return
    if (clicou) calar()
    rodada.current++
    setFase({ f: 'parada' })
    try {
      if (p.por === 'campo') return void (await pedir('recadosAgora', { t: p.t }))
      const como = await enviar(p.t, p.texto.trim(), clicou, p.fica)
      if (como === 'preso') return adiar(() => void perguntar({ ...p, por: 'campo', vezes: 0 }))
      if (avisa && !document.hasFocus()) toque(880) // com a FAY atrás, um toque basta: a fala tomava a vez da resposta
    } catch (e) { const falhou = 'Não enviei: ' + (e as Error).message; adiar(() => setFase({ f: 'conferir', ...p, por: 'manual', falhou })) } // o que ele falou não se perde, nem embaixo da fala seguinte
  }, [enviar, perguntar, prefs])

  /** O que ele falou fica no quadro em vez de ir a um terminal. */
  const guardar = useCallback(async (texto: string) => {
    rodada.current++; calar(); setFase({ f: 'parada' })
    try {
      await pedir('anotar', { texto: texto.trim(), t: contexto().atual }); naNota.current({ q: 'pronta' })
      if (!document.hasFocus() && prefs.fala !== 'nada') dizer(dito('anotado'), prefs).catch(() => {})
    } catch (e) { const falhou = 'Não guardei no quadro: ' + (e as Error).message; adiar(() => setFase({ f: 'conferir', texto, t: contexto().atual ?? '', por: 'manual', vezes: 0, falhou })) }
  }, [contexto, prefs])

  /** `c`: os terminais e o destino de quando ele acabou de falar, porque a fala seguinte pode mirar em outro. */
  const receber = useCallback((textos: string[], certeza: number, modo: Modo, falhou: string | undefined, c: Contexto) => {
    if (modo.m !== 'conversa' && prefs.fala !== 'nada' && prefs.voz === 'fay') pedir('adiantarVoz').catch(() => {})
    if (modo.m === 'nota') return
    // A confirmação olha os terminais de agora: entre a pergunta e o "sim" um pode ter aberto.
    const d = decidirFala({ textos, certeza, modo, falhou, conferir: prefs.conferir, c: modo.m === 'confirma' ? contexto() : c })
    if (d.q === 'conversa') return naConversa.current.aoConversa({ q: 'ouviu', texto: d.texto, certeza })
    if (d.q === 'mandar') return void mandar(d.p, d.p.por === 'campo', modo.m === 'livre' && dePorta.current)
    if (d.q === 'perguntar') return void (d.repita ? perguntar(d.p, dito('repita')) : perguntar(d.p))
    if (d.q === 'conferir') return setFase({ f: 'conferir', ...d.p })
    if (d.q === 'quadro') return void guardar(d.texto)
    if (d.q === 'erro') return setFase({ f: 'erro', texto: d.texto })
    setFase({ f: 'parada' })
    if (d.q === 'ditar') return void comecarRef.current({ m: 'nota', alvo: {} })
    if (d.q === 'descartar') return descartar.current(() => setFase({ f: 'conferir', ...d.p }))
    if (d.q === 'comando') aoComando(d.comando)
  }, [contexto, prefs.conferir, prefs.fala, prefs.voz, aoComando, mandar, perguntar, guardar])

  const alvoAgora = (dito: string) => alvoDe(dito, { ...contexto(), destino: destinoRef.current })
  const paraQuem = (modo: Modo, dito: string) => { const a = modo.m === 'livre' || modo.m === 'resposta' ? alvoAgora(dito) : undefined; return a ? { quem: `Ouvindo, para ${a.projeto}`, dono: a.cor } : { quem: 'Ouvindo' } }

  const comecar = useCallback(async (modo: Modo = { m: 'livre' }) => {
    if (ouvindo.current) return
    // Antes de calar: falar por cima dela também é responder a quem ela representa.
    volta.current = aQuemResponde(modo.m, { t: modo.m === 'resposta' ? modo.t : undefined, volta: prefs.volta, falando: falandoDe, convite, agora: Date.now() })
    mirar(volta.current); convidar(null)
    if (modo.m !== 'conversa' || !vezDela) { if (modo.m === 'conversa') calar(); else ceder(); escutando = true }
    const minha = ++rodada.current
    let querParar: null | boolean = null
    ouvindo.current = { parar: (largar) => { querParar = largar } } // soltou antes de o microfone abrir
    if (modo.m === 'conversa') naConversa.current.aoConversa({ q: 'abriu', dela: vezDela })
    setOuvi(''); setFase({ f: 'ouvindo', desde: Date.now(), p: modo.m === 'confirma' ? modo.p : undefined, conversa: modo.m === 'conversa', nota: modo.m === 'nota' })
    // Carrega enquanto se fala. Na vez dela a placa é da voz própria: chamar o Whisper aqui a derrubava, e quem respondia era a Dora.
    const placa = (dela: boolean) => { 
      const fala = (x = {}) => prefs.vozConversa === 'fay' ? pedir('adiantarVoz', x) : null
      // Na conversa a resposta vem logo: se couberem os dois, a voz carrega enquanto ele ainda fala (a primeira levava 14 s).
      ;(dela ? Promise.resolve(fala()) : pedir('prepararVoz').then(() => modo.m === 'conversa' ? fala({ seCouber: true }) : null)).catch(() => {})
    }
    placa(modo.m === 'conversa' && vezDela)
    let fonte: MediaStream
    try { fonte = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) } catch {
      ouvindo.current = null; escutando = false
      if (modo.m === 'conversa') naConversa.current.aoConversa({ q: 'parou' })
      return setFase({ f: 'erro', texto: 'Não consegui abrir o microfone.' })
    }
    const ctx = new AudioContext(), an = ctx.createAnalyser()
    an.fftSize = 4096; ctx.createMediaStreamSource(fonte).connect(an)
    const anelOuvindo = (texto = '') => { if (!mudo && !vezDela) anel({ modo: 'ouve', ...paraQuem(modo, texto), texto: texto.length > 160 ? '...' + texto.slice(-157) : texto }, an) }
    anelOuvindo()

    // Cada frase é uma gravação própria: enquanto ele fala a próxima, esta já vira texto.
    const gravar = () => criarGravador(fonte, { mimeType: 'audio/webm;codecs=opus' })
    /** Ainda interessa: é a fala de agora, ou uma já dita que espera a vez. */
    const vale = () => minha === rodada.current || esperando.current.has(minha)
    let atual = gravar(), fila: Promise<unknown> = Promise.resolve(), falhou = '', acabou = false, sozinha = false, certeza = 1
    const textos: string[] = [], junto = () => montarFala(textos).texto
    // A nota se grava a cada frase: meia hora de fala não pode depender do fim.
    const nota = { id: null as string | null, minha: false, gravado: '' }
    const gravarNota = async () => {
      if (modo.m !== 'nota') return
      const { alvo } = modo, dito = junto(), texto = [alvo.texto?.trimEnd(), dito].filter(Boolean).join('\n')
      nota.id ??= alvo.id ?? null
      if (!dito || texto === nota.gravado) return
      if (nota.id) await pedir('editarNota', { id: nota.id, texto })
      else { nota.id = (await pedir<{ id: string }>('anotar', { ...alvo, texto, t: contexto().atual })).id; nota.minha = true }
      nota.gravado = texto; if (!acabou) naNota.current({ q: 'ditando', id: nota.id })
    }
    const paraNota = () => {
      if (acabou || modo.m === 'nota') return
      modo = { m: 'nota', alvo: {} }; virarNota.current = null
      apertado.current = 0; daTecla.current = false // soltar o Ctrl não encerra mais: é aqui que ele fala um montão
      clearTimeout(teto); teto = setTimeout(() => ouvindo.current?.parar(false), MAXIMO_DA_NOTA)
      setFase({ f: 'ouvindo', desde, nota: true }); fila = fila.then(gravarNota).catch((e) => { falhou = (e as Error).message })
    }
    const desde = Date.now()
    if (modo.m === 'livre') virarNota.current = paraNota
    const fechar = (outra: boolean) => {
      if (outra && !fonte.active) return void ouvindo.current?.parar(false) // o microfone caiu: nada mais entra
      const velha = atual
      if (outra) atual = gravar() // a nova começa antes de a velha parar: nada se perde no meio
      const som = velha.som(), n = textos.push('') - 1
      fila = fila.then(async () => {
        if (!vale()) return
        try {
          const r = await transcrever(await som, junto() || (modo.m === 'livre' ? '' : modo.m === 'conversa' ? semMarcas(ultimaFala).slice(-150) : DICA_DE_RESPOSTA))
          textos[n] = r.texto
          if (r.texto && (modo.m === 'confirma' || montarFala([r.texto]).texto)) certeza = Math.min(certeza, r.certeza ?? 1)
        } catch (e) { falhou = (e as Error).message }
        if (!vale()) return
        const pediu = modo.m === 'livre' && n === 0 && !acabou ? pedeDitado(textos[0]) : null
        if (pediu !== null) { textos[0] = pediu; paraNota() }
        if (modo.m === 'nota') await gravarNota().catch((e) => { falhou = (e as Error).message })
        if (minha !== rodada.current) return // outra fala já está na tela
        setOuvi(junto())
        if (modo.m === 'conversa') naConversa.current.aoConversa({ q: 'parcial', texto: junto() })
        if (acabou) return
        anelOuvindo(junto())
        escuta.soube(!!textos[n])
        // "É isso", "pode enviar", "cancela", e ele não voltou a falar: acabou.
        const resolvida = modo.m === 'confirma' && ['sim', 'cancela', 'repete'].includes(lerConfirmacao(textos.join(' ')).r)
        if (textos[n] && (resolvida || montarFala(textos).fim) && !escuta.temFala) { sozinha = true; ouvindo.current?.parar(false) }
      })
    }
    const silencio = modo.m === 'nota' ? 0 : modo.m === 'livre' ? prefs.silencio * 1000 : modo.m === 'conversa' ? SILENCIO_DA_CONVERSA : SILENCIO_DA_RESPOSTA
    let escuta = criarEscuta(silencio, Date.now()), eraDela = vezDela, firme = 0
    const interromper = () => { if (!vezDela) return; vezDela = false; eraDela = false; calar(); placa(false); escutando = true; escuta = criarEscuta(silencio, Date.now() - POR_CIMA_MS); anelOuvindo(); naConversa.current.aoConversa({ q: 'interrompeu' }) }
    const b = new Float32Array(an.fftSize)
    const medidor = setInterval(() => {
      an.getFloatTimeDomainData(b)
      const volume = Math.sqrt(b.reduce((s, x) => s + x * x, 0) / b.length)
      setNivel(Math.min(1, volume * 6)); tique((n) => n + 1)
      if (vezDela) { if (!eraDela) { eraDela = true; escutando = false; placa(true) } firme = volume > POR_CIMA ? firme + 80 : 0; if (firme >= POR_CIMA_MS) interromper(); return }
      // Ela acabou: joga fora o que se gravou durante a fala dela e começa limpo.
      if (eraDela) { if (!fonte.active) return void ouvindo.current?.parar(false); eraDela = false; firme = 0; placa(false); escutando = true; atual.parar(); atual = gravar(); escuta = criarEscuta(silencio, Date.now()); anelOuvindo() }
      const r = escuta.passo(volume, Date.now())
      if (r === 'cortar') fechar(true)
      else if (r === 'fim' && !(modo.m === 'nota' && textos.length) && !(apertado.current && Date.now() - apertado.current > 400)) { sozinha = true; ouvindo.current?.parar(false) } // segurando, quem manda é o dedo
    }, 80)
    let teto = setTimeout(() => ouvindo.current?.parar(false), modo.m === 'nota' ? MAXIMO_DA_NOTA : MAXIMO)
    ouvindo.current = { interromper, parar: async (largar) => {
      if (acabou) return
      acabou = true; ouvindo.current = null; escutando = false; virarNota.current = null
      if (sozinha && modo.m !== 'conversa' && !document.hasFocus()) toque(440)
      clearInterval(medidor); clearTimeout(teto); setNivel(0)
      // O fim em silêncio não vira transcrição à toa; parado na mão, o que sobrou pode ser fala baixa.
      if (!largar && (!sozinha || escuta.temFala || (!junto() && modo.m !== 'conversa'))) fechar(false); else atual.parar()
      const solta = () => { ctx.close(); fonte.getTracks().forEach((t) => t.stop()) }
      if (largar) { rodada.current++; solta(); if (modo.m === 'conversa') { anel(null); naConversa.current.aoConversa({ q: 'parou' }) } if (modo.m === 'nota') { naNota.current({ q: 'ditando', id: null }); if (nota.gravado) naNota.current({ q: 'pronta' }) } return setFase({ f: 'parada' }) }
      setFase(modo.m === 'conversa' ? { f: 'parada' } : { f: 'entendendo' }); if (modo.m !== 'conversa') setTimeout(solta, 100)
      const c = { ...contexto(), destino: destinoRef.current }
      if (modo.m !== 'conversa') esperando.current.add(minha)
      await fila
      const superada = minha !== rodada.current, segue = esperando.current.delete(minha)
      if (modo.m === 'conversa') solta() // antes de a escuta seguinte abrir: as duas dividiriam o mesmo microfone
      if (modo.m === 'nota') {
        // O fim falado ("é isso", "cancela") muda o texto depois da última gravação.
        const { texto, fim } = montarFala(textos)
        if (minha === rodada.current) setFase(texto || fim ? { f: 'parada' } : { f: 'erro', texto: falhou || 'Não ouvi nada. Confira se o microfone certo está escolhido no sistema.' })
        naNota.current({ q: 'ditando', id: null })
        if (fim === 'cancela') {
          const { id } = nota, antes = modo.alvo.texto ?? '', depois = nota.gravado
          if (!id || !depois) return
          await pedir(nota.minha ? 'tirarCartao' : 'editarNota', { id, texto: antes }).catch(() => {})
          return descartar.current(() => pedir(nota.minha ? 'devolverNota' : 'editarNota', { id, texto: depois }).catch((e) => naNota.current({ q: 'erro', texto: e.message })))
        }
        await gravarNota().catch((e) => { falhou = (e as Error).message })
        if (falhou) return naNota.current({ q: 'erro', texto: 'Um pedaço da fala não entrou na nota: ' + falhou })
        if (!nota.gravado) return
        naNota.current({ q: 'pronta' }); if (!document.hasFocus() && prefs.fala !== 'nada') dizer(dito('anotado'), prefs).catch(() => {})
        return
      }
      if (!superada) return receber(textos, certeza, modo, falhou || undefined, c)
      if (!segue) return
      // Ele já está falando de novo: o pedido claro vai agora, sem mexer na tela; o que precisa de pergunta espera a fala de agora acabar.
      const p = vaiJa({ textos, certeza, modo, falhou: falhou || undefined, conferir: prefs.conferir, c })
      if (!p) return adiar(() => receber(textos, certeza, modo, falhou || undefined, c))
      try { if (await enviar(p.t, p.texto.trim(), false, true) === 'preso') adiar(() => void perguntar({ ...p, por: 'campo' })) }
      catch (e) { const falhou = 'Não enviei: ' + (e as Error).message; adiar(() => setFase({ f: 'conferir', ...p, falhou })) }
    } }
    const eu = ouvindo.current
    for (const t of fonte.getTracks()) t.onended = () => { falhou ||= 'O microfone parou no meio. Confira se ele está ligado.'; eu.parar(false) }
    if (querParar !== null) ouvindo.current.parar(querParar)
  }, [receber, transcrever, contexto, prefs, enviar, perguntar])
  comecarRef.current = comecar
  /** Chamada com um cartão esperando: o que ele disser é a resposta ao cartão. */
  const chamar = useCallback(() => { const f = faseRef.current; comecar(f.f === 'conferir' ? { m: 'confirma', p: f } : { m: naConversa.current.conversando && !(naConversa.current.repouso && (falandoDe || convite)) ? 'conversa' : 'livre' }) }, [comecar])

  // Segurar fala enquanto segura; um toque rápido liga, e o próximo desliga.
  // Na vez dela, qualquer jeito de chamar é "agora falo eu".
  const cortou = () => { if (!vezDela || !ouvindo.current?.interromper) return false; ouvindo.current.interromper(); return true }
  const apertar = useCallback(() => { dePorta.current = false; if (cortou()) return; if (ouvindo.current) { apertado.current = 0; ouvindo.current.parar(false) } else { apertado.current = Date.now(); chamar() } }, [chamar])
  const soltar = useCallback(() => { if (apertado.current && Date.now() - apertado.current > 400) ouvindo.current?.parar(false); apertado.current = 0 }, [])
  const alternar = useCallback(() => { dePorta.current = true; apertado.current = 0; if (cortou()) return; if (ouvindo.current) { toque(440); ouvindo.current.parar(false) } else { toque(660); chamar() } }, [chamar])
  /** O atalho do sistema. Um toque age na hora; no terceiro seguido, o que os dois primeiros abriram é jogado fora e devolve true. */
  const toques = useRef(contarToques()), antes = useRef<Fase>({ f: 'parada' }), jaDitas = useRef(new Set<number>())
  const atalho = useCallback((hora = Date.now()) => {
    const q = toques.current(hora); if (q === 'sobra') return false
    if (q === 'primeiro') { antes.current = faseRef.current; jaDitas.current = new Set(esperando.current) }
    if (q !== 'tres') { alternar(); return false }
    ouvindo.current?.parar(true); rodada.current++; calar(); toque(880)
    for (const n of esperando.current) if (!jaDitas.current.has(n)) esperando.current.delete(n)
    // Havia um pedido esperando conferência: ele volta, e quem decide é a mão.
    setFase(antes.current.f === 'conferir' ? { ...antes.current, por: 'manual' } : { f: 'parada' })
    return true
  }, [alternar])
  // O botão dela no teclado: toque liga e desliga; segurar fala enquanto segura; se era Ctrl+C devagar, joga fora.
  const tecla = useCallback((q: 'toque' | 'segurou' | 'soltou' | 'junto') => {
    if (q === 'toque') return alternar()
    // Se ela já ouvia, segurar assume o comando: solta e envia. Virou atalho, a escuta que já existia continua.
    if (q === 'segurou') { cortou(); const ja = !!ouvindo.current; assumiu.current = ja; daTecla.current = true; if (!ja) alternar(); apertado.current = Date.now(); return }
    if (q === 'junto') { if (daTecla.current && !assumiu.current) ouvindo.current?.parar(true) } else if (daTecla.current) ouvindo.current?.parar(false)
    daTecla.current = false; apertado.current = 0
  }, [alternar])
  const responder = useCallback((t: string) => { if (naConversa.current.conversando && !naConversa.current.repouso || ouvindo.current || falando && fila.length || faseRef.current.f !== 'parada') return; dePorta.current = false; apertado.current = 0; toque(660); comecar({ m: 'resposta', t }) }, [comecar])
  useEffect(() => { controle.current = { apertar, soltar, alternar, atalho, tecla, responder, conversar: () => comecar({ m: 'conversa' }), largar: () => ouvindo.current?.parar(true), ditar: (alvo) => { dePorta.current = false; apertado.current = 0; comecar({ m: 'nota', alvo }) }, propor: (texto, t) => { perguntar({ texto, t, por: t ? 'pedido' : 'destino', vezes: 0 }) } } }, [controle, apertar, soltar, alternar, atalho, tecla, responder, comecar, perguntar])
  useEffect(() => { window.addEventListener('blur', soltar); return () => window.removeEventListener('blur', soltar) }, [soltar])
  useEffect(() => () => ouvindo.current?.parar(true), [])
  // Com a FAY atrás de outra janela, o anel é o único lugar em que se vê o que ela entendeu.
  useEffect(() => {
    if (fase.f === 'ouvindo' || mudo) return
    if (fase.f === 'entendendo') return anel({ modo: 'pensa', quem: 'Entendendo' })
    if ((fase.f !== 'conferir' && fase.f !== 'erro') || document.hasFocus()) { if (!falando) anel(null); return }
    anel({ modo: 'pensa', quem: fase.f === 'erro' ? 'Não deu' : 'Ouvi, e espero você conferir', texto: fase.texto })
    const r = setTimeout(() => { if (!falando) anel(null) }, fase.f === 'erro' ? 5000 : 12000)
    return () => clearTimeout(r)
  }, [fase])

  /** Mexeu no cartão: ela para de perguntar e espera. */
  const segurar = (f: Fase, parte: Partial<Pendente> = {}) => { if (f.f !== 'conferir') return; rodada.current++; calar(); setFase({ ...f, ...parte, por: 'manual' }) }
  useEffect(() => {
    if (fase.f === 'parada') return
    const f = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); if (ouvindo.current) ouvindo.current.parar(true); else { if (fase.f === 'entendendo') esperando.current.clear(); rodada.current++; calar(); setFase({ f: 'parada' }) } }
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  }, [fase.f])

  const c = fase.f === 'conferir' ? contexto() : null
  const alvo = fase.f === 'ouvindo' && !fase.p && !fase.nota && !fase.conversa ? alvoAgora(ouvi) : undefined
  const troca = !!volta.current && volta.current !== contexto().atual
  const nomeDo = (t: { projeto: string; titulo: string }) => t.projeto + (t.titulo ? ': ' + t.titulo : '')
  const segundos = fase.f === 'ouvindo' ? Math.floor((Date.now() - fase.desde) / 1000) : 0
  return (
    <>
      {lugar && createPortal(<button className={'botao-icone falar' + (fase.f === 'ouvindo' ? ' ouvindo' : '')} aria-label={fase.f === 'ouvindo' ? `Ouvindo há ${segundos} s. Toque para enviar` : 'Falar'} aria-pressed={fase.f === 'ouvindo'} style={{ '--nivel': nivel } as object} title="Falar: toque para começar e toque de novo para enviar, ou segure e solte (Ctrl da direita)"
        onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); apertar() }} onPointerUp={soltar} onPointerCancel={soltar}
        onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); apertar() } }} onKeyUp={(e) => { if (e.key === 'Enter' || e.key === ' ') soltar() }}>
        {fase.f === 'ouvindo' ? <Icone n="parar" /> : <Icone n="microfone" />}
      </button>, lugar)}
      {fase.f === 'ouvindo' && !fase.conversa && (ouvi || fase.p || alvo || virarNota.current || fase.nota) && <div className={'ouvido ao-vivo' + (alvo ? ' com-dono' : '')} style={{ '--cor': alvo?.cor } as object} role="status">
        {alvo && (troca ? <button className="para-quem" title="Trocar entre quem falou e o terminal da tela" onClick={() => mirar(destino ? null : volta.current)}><i className="ponto" />Para {nomeDo(alvo)}<Icone n="trocar" /></button> : <p className="para-quem"><i className="ponto" />Para {nomeDo(alvo)}</p>)}
        {fase.p && <p className="situacao"><Icone n="espera" />{fase.p.por === 'campo' ? 'Mando junto com o que está no campo?' : fase.p.por === 'destino' ? 'Para qual terminal?' : fase.p.por === 'pedido' ? 'Mando este pedido?' : 'Entendi certo?'}</p>}{fase.nota && <p className="situacao"><Icone n="nota" />Anotando no quadro</p>}<p>{fase.p?.texto ?? (ouvi || 'Pode falar.')}</p>{fase.p && ouvi && <p>{ouvi}</p>}
        <p className="dica">{fase.p ? (fase.p.por === 'destino' ? 'Diga o nome do projeto, ou "cancela".' : fase.p.por === 'pedido' ? 'Diga "pode enviar" ou "cancela". Para mudar o texto, diga "espera" e corrija aqui.' : 'Diga "pode enviar", fale de novo do jeito certo, ou "cancela".') : fase.nota ? 'Fale à vontade: a pausa não encerra. Termine com "é isso" ou no botão.' : `Termine com "é isso"${prefs.silencio ? ', ou fique em silêncio' : ''}.`}</p>
        {!fase.p && <div className="ouvido-topo"><button className="botao principal" onClick={() => { apertado.current = 0; ouvindo.current?.parar(false) }}><Icone n={fase.nota ? 'aprovar' : 'enviar'} />{fase.nota ? 'Terminar' : 'Enviar'}</button>
          {virarNota.current && <button className="botao" title={'Guarda no quadro em vez de enviar, e você segue falando. Por voz: "joga no quadro"'} onClick={() => virarNota.current?.()}><Icone n="nota" />Pôr no quadro</button>}</div>}</div>}
      {fase.f === 'parada' && convidado && (!conversando || repouso) && <div className="ouvido com-dono" style={{ '--cor': convidado.cor, '--prazo': convidado.prazo + 'ms' } as object} role="status">
        <i className="prazo em-cima" key={convidado.ate} /><p className="para-quem"><i className="ponto" />Responder a {convidado.nome}</p><p className="dica">Comece a falar pelo Ctrl da direita ou pelo microfone.</p></div>}
      {fase.f !== 'parada' && fase.f !== 'ouvindo' && <div className="ouvido" role="status">
        {fase.f === 'entendendo' && <p className="situacao trabalhando"><Icone n="trabalhando" />Entendendo</p>}{fase.f === 'entendendo' && ouvi && <p>{ouvi}</p>}
        {fase.f === 'erro' && <><p className="erro">{fase.texto}</p><button className="botao-icone" aria-label="Fechar" onClick={() => setFase({ f: 'parada' })}><Icone n="fechar" /></button></>}
        {fase.f === 'conferir' && <>
          <div className="ouvido-topo"><span>Para</span>
            <select className="campo" aria-label="Terminal" value={fase.t} onChange={(e) => segurar(fase, { t: e.target.value })}><option value="" disabled>escolha o terminal</option>{fase.t.startsWith('novo:') && <option value={fase.t}>terminal novo em {contexto().projetos.find((p) => p.pasta === fase.t.slice(5))?.nome ?? 'outro projeto'}</option>}{c!.terminais.map((t) => <option key={t.id} value={t.id}>{t.projeto}{t.titulo ? ': ' + t.titulo : ''}</option>)}</select>
          </div>
          <textarea ref={campo} className="campo" rows={fase.por === 'pedido' || fase.texto.length > 300 ? 12 : 3} aria-label="O que eu ouvi" value={fase.texto} readOnly={fase.por === 'campo'} onFocus={() => { if (fase.por !== 'campo') segurar(fase) }} onChange={(e) => segurar(fase, { texto: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); mandar(fase, true) } }} />
          {fase.falhou && <p className="erro" role="alert">{fase.falhou}</p>}
          <div className="ouvido-topo">
            <button className="botao principal" disabled={!fase.t || !fase.texto.trim()} onClick={() => mandar(fase, true)}><Icone n="enviar" />{fase.por === 'campo' ? 'Enviar tudo junto' : 'Enviar'}</button>
            {fase.por !== 'campo' && <button className="botao" disabled={!fase.texto.trim()} onClick={() => guardar(fase.texto)}><Icone n="nota" />Pôr no quadro</button>}
            <button className="botao" onClick={() => { rodada.current++; calar(); setFase({ f: 'parada' }) }}><Icone n="descartar" />{fase.por === 'campo' ? 'Agora não' : 'Descartar'}</button>
          </div>
        </>}
      </div>}
    </>
  )
}
