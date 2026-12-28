import { BoasVindas, type Dono } from './Dono'
import { MAC, comCtrl } from './mac'
import { juntarFoto } from './carga'
import { AtualizarJanela, AvisoDeVersao, useVersao } from './Atualizar'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { anelDeFundo, usarAnel } from './anel'
import { legendaDoTreino, type Treino } from './frases-treino'
import { Cardapio } from './Cardapio'
import { LATERAIS, MODOS, semTerminal, Seletor, type Lateral, type Modo } from './Barras'
import { Icone, Marca } from './icones'
import { Conversa, type NaConversa } from './Conversa'
import { Gravacao } from './Gravacao'
import { Memoria, type AbaDaFay } from './Memoria'
import { Menu, type ItemDoMenu } from './Notas'
import { esquecerFechados, lembrarFechados, ultimoFechado } from './fechados'
import { escolher, parado, pedeSegurar, sobra } from './selecao'
import { EditarProjeto, Janela, NovoTerminal, PreferenciasJanela, type Pedido } from './Janelas'
import { Parceria, type ModoDaParceria } from './Parceria'
import { ListaViva } from './ListaViva'
import { deslizar, tremer, voar } from './movimento'
import { Acao, Avisos, Segurar, Sinal, Situacao, useRealce, type Aviso } from './Pecas'
import { PALAVRA, PEDIR_ATUALIZACAO, haQuanto, iconeDoTipo, naFila, naoVolta, nomeDe, pedir, precisaDeVoce, type Agente, type Cartao, type Externa, type NasImagens, type NasVozes, type Projeto, type TerminalDados } from './nucleo'
import { recadoDaJanela } from './recado'
import { useCopiaDasPreferencias } from './copiaDasPreferencias'
import { aplicar, ler } from './preferencias'
import { SempreVivas } from './Pagina'
import { Quadro } from './Quadro'
import { Imagens } from './Imagens'
import { Vozes } from './Vozes'
import { usePerolas } from './perolas'
import { Tela } from './Tela'
import { dito, dizerDe, maisDevagar, mostrarQuem, ondeFica, usarPoderes, usarVoz, type Comando, type Contexto, usarNome } from './comando'
import { ResumoDoComputador } from './Monitores'
import { ComputadorJanela } from './Computador'
import { ResumoDeUso, UsoJanela } from './Uso'
import { AgentesJanela } from './Agentes'
import { contarEmCurso } from './emCurso'
import { Voz, calar, dizer, microfoneAberto, ultimaFala, type Controle, type AlvoDaNota, type DaNota } from './Voz'

type Inicio = { versao: string; codigo?: { quando: number } | null; casa: string; terminais: TerminalDados[]; externas: Externa[]; cores: string[]; cartoes: Cartao[]; uso?: Agente[]; dono?: Dono; copia?: { ultima: string | null; erro: string | null } }
const DESFAZER_VARIOS = 15000 // vários de uma vez é susto maior; o núcleo aceita até 30 s
const DESFAZER = 6000 // ms na tela; no núcleo o prazo é um pouco maior, para o clique do último instante valer
type Aberta = null | { qual: 'novo'; comeco?: 'projeto' | 'conversa'; projeto?: Projeto } | { qual: 'preferencias' | 'agentes' | 'versao' } | { qual: 'memoria'; aba?: AbaDaFay } | { qual: 'uso' | 'computador' } | { qual: 'projeto'; projeto: Projeto } | { qual: 'renomear'; t: TerminalDados } | { qual: 'parceria'; t: TerminalDados; modo: ModoDaParceria }
const NO_MOSAICO = 9
const podeParceria = (t: TerminalDados) => !!t.avisa && t.estado !== 'trabalhando' && t.estado !== 'espera' && t.estado !== 'iniciando'
const cor = (t: { projeto: Projeto }) => ({ '--cor': t.projeto.cor }) as object

/** Terminal que já está na tela e o núcleo ainda está abrindo: some se ele recusar. */
const PROVISORIO = 'abrindo:'
const provisorio = (t: TerminalDados) => t.id.startsWith(PROVISORIO)
/** Um pedido falado a caminho: aceito pelo núcleo, visto na fila, entregue. */
type Trilha = { desde: number; naFila: boolean; chegou: boolean }
const lerLista = (k: string): string[] => { try { const l = JSON.parse(localStorage.getItem(k) ?? '[]'); return Array.isArray(l) ? l : [] } catch { return [] } }

export function App() {
  const [ts, setTs] = useState<TerminalDados[]>([])
  const [externas, setExternas] = useState<Externa[]>([])
  const [inicio, setInicio] = useState<Inicio | null>(null)
  const [atual, setAtual] = useState<string | null>(null)
  const [mosaico, setMosaico] = useState(false)
  /** Os que ele escolheu ver lado a lado; null é o mosaico de sempre, com os primeiros da lista. */
  const [lado, setLado] = useState<string[] | null>(null)
  const alternarMosaico = () => { setLado(null); setMosaico((m) => !m) }
  const [escolhidos, setEscolhidos] = useState<string[]>([]), ancora = useRef<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; itens: ItemDoMenu[] } | null>(null)
  const [cartoes, setCartoes] = useState<Cartao[]>([])
  const [imagens, setImagens] = useState<NasImagens | null>(null), [semImagens, setSemImagens] = useState(''), [vozes, setVozes] = useState<NasVozes | null>(null), [semVozes, setSemVozes] = useState('')
  const [modo, setModoCru] = useState<Modo>(() => (MODOS.find(([m]) => m === localStorage.getItem('fay.modo'))?.[0] ?? 'terminais'))
  const setModo = (m: Modo) => { localStorage.setItem('fay.modo', m); setModoCru(m) }
  const [divisa, setDivisa] = useState(() => { const n = Number(localStorage.getItem('fay.divisa')); return n >= 20 && n <= 80 ? n : 50 })
  const [uso, setUso] = useState<Agente[]>([])
  const [lateral, setLateralCrua] = useState<Lateral>(() => LATERAIS.find((l) => l === localStorage.getItem('fay.lateral')) ?? 'aberta')
  const [espiando, setEspiando] = useState(false)
  const [dobrados, setDobrados] = useState(() => lerLista('fay.dobrados'))
  const [pcDobrado, setPcDobrado] = useState(() => localStorage.getItem('fay.pcDobrado') === '1')
  const [usoDobrado, setUsoDobrado] = useState(() => localStorage.getItem('fay.usoDobrado') === '1')
  const [ficha, setFicha] = useState<{ t: string; x: number; y: number } | null>(null)
  const [acordando, setAcordando] = useState<string[]>([])
  const [trilhas, setTrilhas] = useState<Record<string, Trilha>>({})
  const [janela, setJanela] = useState<Aberta>(null)
  const [avisos, setAvisos] = useState<Aviso[]>([]), [lugarDoAviso, setLugarDoAviso] = useState<HTMLElement | null>(null)
  const [especies, setEspecies] = useState<{ id: string; nome: string }[]>([])
  useEffect(() => { pedir<{ id: string; nome: string }[]>('agentes').then(setEspecies).catch(() => {}) }, [inicio])
  const [caiu, setCaiu] = useState(false)
  const [prefs, setPrefs] = useState(ler)
  const [comFoco, setComFoco] = useState(document.hasFocus())
  const [versao, lerVersao] = useVersao()
  const [, tique] = useState(0)
  // Alguma tela pediu para atualizar. Sem versão nova à vista (código sem commit), a saída é reiniciar o núcleo, nas Preferências.
  useEffect(() => { const f = () => setJanela({ qual: versao?.nova ? 'versao' : 'preferencias' }); window.addEventListener(PEDIR_ATUALIZACAO, f); return () => window.removeEventListener(PEDIR_ATUALIZACAO, f) }, [versao?.nova])

  const nAviso = useRef(0)
  const projetos = useRef<{ pasta: string; nome: string; cor: string | null }[]>([])
  const tirarAviso = useCallback((id: number) => {
    setAvisos((l) => l.map((a) => (a.id === id ? { ...a, saindo: true } : a)))
    setTimeout(() => setAvisos((l) => l.filter((a) => a.id !== id)), 200)
  }, [])
  /** Recado curto no pé da tela. O mesmo texto de novo não empilha; no máximo quatro de uma vez. */
  const avisar = useCallback((texto: string, tipo: Aviso['tipo'] = 'info', desfazer?: Aviso['desfazer'], prazo = DESFAZER, outro?: Aviso['outro']) => {
    const id = ++nAviso.current
    if (!texto) return id
    setAvisos((l) => {
      const n = [...l.filter((a) => a.texto !== texto || a.desfazer), { id, texto, tipo, desfazer, prazo, outro }]
      if (n.length > 4) n.splice(Math.max(0, n.findIndex((a) => !a.desfazer)), 1) // quem ainda dá para desfazer é o último a ceder o lugar
      return n
    })
    setTimeout(() => tirarAviso(id), desfazer || outro ? prazo : 7000)
    return id
  }, [tirarAviso])
  const setRecado = useCallback((s: string) => avisar(s), [avisar])
  const erro = useCallback((e: Error) => avisar(e.message, 'falha'), [avisar])
  usePerolas(comFoco, avisar, erro)
  useCopiaDasPreferencias(prefs, setPrefs, inicio, setRecado)
  useEffect(() => usarAnel(prefs.anel), [prefs.anel])
  // O treino da voz: o botão da lateral, e o anel dizendo o passo enquanto ninguém fala.
  const [treino, setTreino] = useState<Treino | null>(null)
  useEffect(() => { pedir<Treino>('treino').then(setTreino).catch(() => {}) }, [])
  useEffect(() => {
    // De 2 em 2 s e não por evento: a frase troca com o relógio, e a despedida some sozinha.
    const mostrar = () => { const l = prefs.anelTreino ? legendaDoTreino(treino, Date.now()) : null; anelDeFundo(l && { modo: 'treina', ...l }) }
    mostrar(); const r = setInterval(mostrar, 2000)
    return () => clearInterval(r)
  }, [treino, prefs.anelTreino])
  const mudarTreino = useCallback((modo: boolean) => pedir<Treino>('treinoMudar', { modo }).then(setTreino), [])
  // Com a FAY atrás, a animação contínua para: a placa de vídeo é do que está na frente.
  useEffect(() => { document.documentElement.style.setProperty('--laco', comFoco ? 'running' : 'paused') }, [comFoco])
  useEffect(() => { aplicar(prefs); usarPoderes(prefs.poderes); usarVoz(prefs.voz) }, [prefs])
  useEffect(() => { const r = setInterval(() => tique((n) => n + 1), 30000); return () => clearInterval(r) }, [])
  useEffect(() => {
    const f = () => setComFoco(document.hasFocus())
    window.addEventListener('focus', f); window.addEventListener('blur', f)
    return () => { window.removeEventListener('focus', f); window.removeEventListener('blur', f) }
  }, [])

  const lista = useRef(ts), vieram = useRef<Map<string, TerminalDados | null> | null>(null)
  lista.current = ts
  const carregar = useCallback(async () => {
    const meus = vieram.current = new Map<string, TerminalDados | null>()
    try {
      const e = await pedir<Inicio>('estado'); contarEmCurso()
      if (vieram.current !== meus) return // outra carga começou depois, e a foto dela é mais nova
      // Na hora, e não só no próximo desenho: um aviso logo depois partia da lista velha e apagava a foto.
      e.terminais = lista.current = juntarFoto(e.terminais, meus)
      usarNome(e.dono?.nome ?? ''); setInicio(e); setTs(e.terminais); setExternas(e.externas); setCartoes(e.cartoes); setUso(e.uso ?? []); setCaiu(false)
      // Janela nova com núcleo antigo: calado, o modo ficava todo preto (dono, 25/12/2026).
      pedir<NasImagens>('imagens').then((i) => { setImagens(i); setSemImagens('') }).catch((x: Error) => setSemImagens(x.message))
      pedir<NasVozes>('vozes').then((v) => { setVozes(v); setSemVozes('') }).catch((x: Error) => setSemVozes(x.message))
      setAtual((a) => (e.terminais.some((t) => t.id === a) ? a : (e.terminais.find((t) => t.estado !== 'dormindo')?.id ?? null)))
    } catch (e) { setCaiu(true); erro(e as Error) } finally { if (vieram.current === meus) vieram.current = null }
  }, [erro])

  const pref = useRef(prefs)
  pref.current = prefs
  const porVoz = useRef(new Set<string>()) // terminais que devem resposta falada
  const controle = useRef<Controle | null>(null)
  const [conversando, setConversandoCru] = useState(false)
  useEffect(() => { mostrarQuem(conversando ? prefs.vozConversa : prefs.voz) }, [conversando, prefs.voz, prefs.vozConversa])
  const [conversaAoLado, setConversaAoLado] = useState(false)
  const noCentro = conversando && !conversaAoLado
  /** Toda conversa começa no centro. */
  const setConversando = useCallback((q: boolean | ((c: boolean) => boolean)) => { setConversaAoLado(false); setRepouso(false); setConversandoCru(q) }, [])
  /** A conversa como tela inicial, de microfone fechado, enquanto ele não a usa. */
  const [repouso, setRepouso] = useState(false), repousoRef = useRef(repouso)
  repousoRef.current = repouso
  const usarConversa = useCallback(() => setRepouso(false), [])
  /** Aberta e parada na tela inicial, "conversar" começa a ouvir em vez de fechar. */
  const alternarConversa = () => { if (repouso) controle.current?.conversar(); else setConversando((c) => !c) }
  /** Sem uso, a tela inicial sai do caminho: aberta ao lado, a voz dele iria para ela e não para o terminal. */
  const darLugar = useCallback(() => { if (repousoRef.current) setConversando(false); else setConversaAoLado(true) }, [setConversando])
  // Quem escolhe um terminal ou um modo quer vê-lo: a conversa sai da frente e segue ao lado.
  const vistoAntes = useRef('')
  useEffect(() => { const v = atual + ' ' + modo; if (vistoAntes.current && vistoAntes.current !== v) darLugar(); vistoAntes.current = v }, [atual, modo, darLugar])
  const naConversa = useRef<((m: NaConversa) => void) | null>(null)
  const gravar = useRef<(() => void) | null>(null)
  const [lugarGravar, setLugarGravar] = useState<HTMLElement | null>(null), [lugarFalar, setLugarFalar] = useState<HTMLElement | null>(null)
  useEffect(() => { pedir<string[]>('atalhosGlobais', prefs.global).then((r) => { if (r.length) setRecado('O sistema já usa o atalho ' + r.join(' e ') + '.') }).catch(() => {}) }, [prefs.global])
  useEffect(() => { pedir<boolean>('teclaDaFay', prefs.tecla).then(async (ok) => { if (!ok && !(await pedir<boolean>('wayland'))) setRecado('O Ctrl da direita não funciona como botão neste computador. Use o botão Falar.') }).catch(() => {}) }, [prefs.tecla, setRecado])
  const assumirRef = useRef((_: TerminalDados) => {})
  const atualRef = useRef(atual)
  atualRef.current = atual
  useEffect(() => {
    /** Ela perguntou: já escuta a resposta. Permissão não entra aqui, porque só o clique responde a ela. */
    const ouvirResposta = (id: string, em: string[]) => {
      const x = lista.current.find((y) => y.id === id)
      if (pref.current.responder && x && em.includes(x.estado) && document.visibilityState === 'visible') controle.current?.responder(id)
    }
    const ondeDe = (x: TerminalDados) => ondeFica({ projeto: x.projeto.nome, titulo: x.titulo }, lista.current.filter((y) => y.projeto.pasta === x.projeto.pasta && y.estado !== 'dormindo').length > 1)
    /** Permissão só se responde com clique: nela a cor aparece, e o prazo para responder não. */
    const quemFala = (x: TerminalDados) => ({ t: x.id, nome: x.projeto.nome, cor: x.projeto.cor ?? undefined })
    // Voz que falha calada parece voz desligada: diz na tela.
    const naoFalei = (e: Error) => avisar('Não consegui falar em voz alta: ' + e.message, 'falha')
    const parar = window.fay.aoEvento((m) => {
      if (m.ev === 'terminal' || m.ev === 'sumiu') vieram.current?.set(m.ev === 'sumiu' ? m.t : m.t.id, m.ev === 'sumiu' ? null : m.t)
      if (m.ev === 'terminal') {
        const antes = lista.current.find((t) => t.id === m.t.id)
        // O terminal do convidado é assunto dele. Só chama o dono a pergunta de confiar na pasta, que é daqui.
        const dele = !!m.t.convidado && !(antes?.estado === 'iniciando' && m.t.estado === 'espera')
        if (!dele && pref.current.avisos && antes && antes.estado !== m.t.estado && precisaDeVoce(m.t))
          pedir('avisar', { t: m.t.id, titulo: `${m.t.projeto.nome}: ${PALAVRA[m.t.estado].toLowerCase()}`, corpo: m.t.motivo || nomeDe(m.t) }).catch(() => {})
        if (!dele && antes && antes.estado !== m.t.estado && m.t.avisa && pref.current.fala !== 'nada') {
          const pedida = porVoz.current.has(m.t.id), p = pref.current, nome = ondeDe(m.t)
          if (m.t.estado === 'terminou' && (pedida || p.fala === 'tudo')) dizer(m.t.fala ? dizerDe(nome, m.t.dita || m.t.fala, m.t.id === atualRef.current) : dito('terminou', nome), p, quemFala(m.t)).then((inteira) => { if (inteira && m.t.fala?.includes('?')) ouvirResposta(m.t.id, ['terminou', 'pronto']) }).catch(naoFalei)
          else if (m.t.estado === 'erro' && (pedida || p.fala === 'tudo')) dizer(dito('erro', nome), p, quemFala(m.t)).catch(naoFalei)
          else if (m.t.estado === 'espera') dizer(dito(/^\w+: /.test(m.t.motivo) ? 'permissao' : 'espera', nome), p, { ...quemFala(m.t), semVolta: true }).catch(naoFalei)
          if (m.t.estado === 'terminou' || m.t.estado === 'erro') porVoz.current.delete(m.t.id)
        }
        if (antes) { lista.current = lista.current.map((t) => (t.id === m.t.id ? m.t : t)); setTs(lista.current) } else assumirRef.current(m.t)
      } else if (m.ev === 'sumiu') { lista.current = lista.current.filter((t) => t.id !== m.t); setTs(lista.current) }
      else if (m.ev === 'externas') setExternas(m.externas)
      else if (m.ev === 'cartao') setCartoes((cs) => (cs.some((c) => c.id === m.c.id) ? cs.map((c) => (c.id === m.c.id ? m.c : c)) : [...cs, m.c]))
      else if (m.ev === 'imagens') setImagens(m.i)
      else if (m.ev === 'vozes') setVozes(m.v)
      else if (m.ev === 'cartaoSumiu') setCartoes((cs) => cs.filter((c) => c.id !== m.id))
      else if (m.ev === 'uso') {
        setUso(m.agentes)
        for (const a of m.avisos) { avisar(a, 'falha'); pedir('avisar', { titulo: 'Cota', corpo: a, t: null }).catch(() => {}); if (pref.current.fala !== 'nada') dizer(a, pref.current).catch(() => {}) }
      } else if (m.ev === 'atualizacao') { lerVersao(); if (m.erro) erro(new Error('Não atualizei: ' + m.erro)) }
      else if (m.ev === 'caiu') setCaiu(true)
      else if (m.ev === 'ir') setAtual(m.t)
      else if (m.ev === 'fala') {
        const x = lista.current.find((y) => y.id === m.t); if (!x) return
        avisar(`${x.projeto.nome}: ${m.texto}`)
        if (pref.current.fala !== 'nada') dizer(dizerDe(ondeDe(x), m.texto, x.id === atualRef.current), pref.current, quemFala(x)).then((inteira) => { if (inteira && m.texto.trim().endsWith('?')) ouvirResposta(x.id, ['trabalhando', 'terminou', 'pronto']) }).catch(naoFalei)
      }
      else if (m.ev === 'recado') avisar(m.texto, 'falha')
      else if (m.ev === 'conversa') naConversa.current?.({ q: 'frase', n: m.n, frase: m.frase })
      else if (m.ev === 'treino') setTreino(m.treino)
      else if (m.ev === 'tecla') controle.current?.tecla(m.qual)
      // `fay --acao=treino`, de um atalho do sistema ou da tecla Nitro: só entra, nunca sai, para um toque a mais não desligar.
      // Três toques seguidos no atalho de falar dão no mesmo (toques.ts).
      else if (m.ev === 'atalho' && (m.qual === 'treino' || (m.qual === 'voz' && controle.current?.atalho(m.hora)))) mudarTreino(true).then(() => avisar('Modo treino ligado: a placa é do treino. A voz leve continua falando.')).catch((e) => avisar(e.message, 'falha'))
      else if (m.ev === 'atalho' && m.qual === 'gravar') gravar.current?.()
    })
    carregar()
    return parar
  }, [carregar])

  // O que mudou nos terminais diz em que ponto está cada pedido falado. "Chegou" é só com o núcleo confirmando.
  useEffect(() => {
    setTrilhas((l) => {
      let mudou = false
      const novo = { ...l }
      for (const [id, q] of Object.entries(l)) {
        const x = ts.find((y) => y.id === id), naFila = q.naFila || !!x?.recados?.length
        const chegou = q.chegou || !!x && (naFila && !x.recados?.length || x.estado === 'trabalhando' && x.desde > q.desde)
        if (!x) delete novo[id]
        else if (naFila !== q.naFila || chegou !== q.chegou) novo[id] = { ...q, naFila, chegou }
        else continue
        mudou = true
      }
      return mudou ? novo : l
    })
  }, [ts])
  const chegaram = Object.keys(trilhas).filter((id) => trilhas[id].chegou).join()
  useEffect(() => { if (!chegaram) return; const r = setTimeout(() => setTrilhas((l) => Object.fromEntries(Object.entries(l).filter(([, q]) => !q.chegou))), 2600); return () => clearTimeout(r) }, [chegaram])

  // ---------- lateral ----------
  const principal = useRef<HTMLElement>(null), antesDaLateral = useRef<number | null>(null), rolagem = useRef<HTMLDivElement>(null), espera = useRef(0)
  const setLateral = (l: Lateral) => { antesDaLateral.current = principal.current!.getBoundingClientRect().left; localStorage.setItem('fay.lateral', l); setEspiando(false); setFicha(null); setLateralCrua(l) }
  // A largura nova vale de uma vez e só o desenho desliza: a cada tamanho novo o terminal avisa o Claude, que redesenha tudo.
  useLayoutEffect(() => { const de = antesDaLateral.current; antesDaLateral.current = null; if (de !== null) deslizar(principal.current!, de - principal.current!.getBoundingClientRect().left, 0, 300) }, [lateral])
  const espiar = (sim: boolean) => { clearTimeout(espera.current); if (lateral === 'oculta') espera.current = window.setTimeout(() => setEspiando(sim), sim ? 90 : 250) }
  const dobrar = (pasta: string) => setDobrados((l) => { const n = l.includes(pasta) ? l.filter((p) => p !== pasta) : [...l, pasta]; localStorage.setItem('fay.dobrados', JSON.stringify(n)); return n })
  useRealce(rolagem)

  const acordados = useMemo(() => ts.filter((t) => t.estado !== 'dormindo'), [ts])
  const fila = naFila(ts)
  const t = ts.find((x) => x.id === atual) ?? null
  const grupos = useMemo(() => {
    const g = new Map<string, TerminalDados[]>()
    for (const x of ts) g.set(x.projeto.pasta, [...(g.get(x.projeto.pasta) || []), x])
    return [...g.values()]
  }, [ts])
  const aoLado = mosaico && lado ? ts.filter((x) => lado.includes(x.id)) : []
  const visiveis = aoLado.length ? aoLado.slice(0, NO_MOSAICO) : mosaico && !lado && acordados.length ? acordados.slice(0, NO_MOSAICO) : t ? [t] : []
  // Escolheu um de fora do lado a lado: é esse que ele quer ver.
  useEffect(() => { if (lado && (!atual || !lado.includes(atual))) { setLado(null); setMosaico(false) } }, [lado, atual])
  if (mosaico && !lado && t && t.estado !== 'dormindo' && !visiveis.includes(t)) visiveis[visiveis.length - 1] = t

  // Terminou e você está olhando: sai da fila. O segundo de folga deixa ver que terminou.
  const vendo = comFoco && !janela && modo !== 'quadro' && t && (t.estado === 'terminou' || t.estado === 'erro') ? t.id + t.desde : null
  useEffect(() => { if (!vendo || !atual) return; const r = setTimeout(() => pedir('visto', { t: atual }).catch(() => {}), 1200); return () => clearTimeout(r) }, [vendo, atual])

  /** Troca o provisório pelo de verdade, que chega pelo aviso do núcleo ou pela resposta, o que vier antes. */
  const assumir = useCallback((n: TerminalDados, id?: string) => {
    const p = lista.current.find((x) => (id ? x.id === id : provisorio(x) && x.projeto.pasta === n.projeto.pasta && x.tipo === n.tipo))
    const resto = lista.current.filter((x) => x !== p && x.id !== n.id), ja = lista.current.find((x) => x.id === n.id), i = p ? lista.current.indexOf(p) : resto.length
    resto.splice(Math.min(i, resto.length), 0, ja && id ? ja : n)
    lista.current = resto; setTs(resto)
    if (p) setAtual((a) => (a === p.id ? n.id : a))
  }, [])
  /** O terminal aparece no clique, já no projeto dele; se o núcleo recusar, treme, sai e volta ao de antes. */
  const abrir = async (p: Pedido) => {
    setJanela(null)
    const id = PROVISORIO + ++nAviso.current, de = atualRef.current, irmao = lista.current.find((x) => x.projeto.pasta === p.pasta)?.projeto, conhecido = projetos.current.find((x) => x.pasta === p.pasta)
    const projeto = irmao ?? { pasta: p.pasta, nome: conhecido?.nome ?? (p.pasta === inicio?.casa ? 'pasta pessoal' : p.pasta.split('/').pop()!), cor: conhecido?.cor ?? 'var(--faint)' }
    lista.current = [...lista.current, { id, tipo: p.tipo ?? 'claude', puro: p.puro, projeto, cwd: p.pasta, conversa: null, titulo: '', estado: 'iniciando', motivo: '', pedido: '', desde: Date.now(), criado: Date.now() }]
    setTs(lista.current); setAtual(id); if (semTerminal(modo)) setModo('terminais')
    try {
      const n = await pedir<TerminalDados>('abrir', p)
      assumir(n, id); setAtual((a) => (a === id ? n.id : a))
    } catch (e) {
      tremer(document.querySelector('.painel.atual'))
      setTimeout(() => { lista.current = lista.current.filter((x) => x.id !== id); setTs(lista.current); setAtual((a) => (a === id ? de : a)) }, 320)
      throw new Error('Não abriu: ' + (e as Error).message)
    }
  }
  assumirRef.current = assumir
  const abrirDaqui = async (p: Pedido) => { abrir(p).catch(erro) }
  // ---------- na hora ----------
  /** Muda na tela já, e o núcleo confirma depois. Se ele recusar, volta o que estava e diz por quê. */
  const naHora = (serve: (t: TerminalDados) => boolean, parte: Partial<TerminalDados> | ((t: TerminalDados) => Partial<TerminalDados>), feito: Promise<unknown>) => {
    const antes = new Map(lista.current.filter(serve).map((x) => [x.id, x]))
    const por = (l: TerminalDados[]) => { lista.current = l; setTs(l) }
    const novo = (x: TerminalDados) => (typeof parte === 'function' ? parte(x) : parte)
    por(lista.current.map((x) => (antes.has(x.id) ? { ...x, ...novo(x) } : x)))
    feito.catch((e) => {
      // Só os campos que mudei: o estado pode ter andado enquanto o pedido ia.
      por(lista.current.map((x) => { const a = antes.get(x.id); return a ? { ...x, ...Object.fromEntries(Object.keys(novo(a)).map((k) => [k, a[k as keyof TerminalDados]])) } : x }))
      erro(e as Error)
    })
  }
  const mudarProjeto = (p: Projeto, parte: { nome?: string; cor?: string }) => naHora((x) => x.projeto.pasta === p.pasta, (x) => ({ projeto: { ...x.projeto, ...parte } }), pedir('ajustarProjeto', { pasta: p.pasta, ...parte }))
  const acordar = (x: TerminalDados) => {
    const feito = pedir('acordar', { t: x.id }), tirar = () => setAcordando((l) => l.filter((i) => i !== x.id))
    setAcordando((l) => [...l, x.id])
    feito.then(tirar, () => { tirar(); tremer(document.querySelector('.painel.atual')) })
    naHora((y) => y.id === x.id, { estado: 'iniciando', motivo: '' }, feito)
  }
  /** Some na hora e só encerra no fim do prazo: com o Desfazer, a pergunta "tem certeza?" sobrava. */
  const fecharVarios = (quais: TerminalDados[]) => {
    const xs = quais.filter((x) => !provisorio(x)), saem = new Set(xs.map((x) => x.id)), era = atual, prazo = xs.length > 1 ? DESFAZER_VARIOS : DESFAZER
    if (!xs.length) return
    const vistos = aoLado.map((x) => x.id), resta = vistos.some((id) => !saem.has(id))
    lista.current = lista.current.filter((y) => !saem.has(y.id)); setTs(lista.current); setEscolhidos([])
    setAtual(sobra(resta ? vistos : acordados.map((x) => x.id), atual, saem))
    const lembrados = lembrarFechados(xs, nomeDe, prazo)
    // Um aviso só, com um Desfazer para todos.
    const feito = Promise.all(xs.map((x) => pedir('fechar', { t: x.id, prazo: prazo + 1500 })))
    feito.catch((e) => { erro(e as Error); carregar() })
    const n = xs.filter((x) => x.estado === 'trabalhando').length
    avisar(xs.length === 1 ? `${xs[0].projeto.nome} fechado${n ? ', no meio de uma resposta' : ''}.` : `${xs.length} terminais fechados${n ? `, ${n} no meio de uma resposta` : ''}.`, 'feito', async () => {
      esquecerFechados(lembrados)
      try {
        await feito
        // De trás para a frente: cada um guardou o lugar que tinha quando os anteriores já haviam saído.
        for (const x of [...xs].reverse()) await pedir('desfazerFechar', { t: x.id })
      } catch (e) { erro(e as Error) }
      await carregar(); setAtual(xs.length === 1 ? xs[0].id : era)
    }, prazo)
  }
  const fechar = (x: TerminalDados) => fecharVarios([x])
  /** O Delete da lista passa pelo botão de fechar os escolhidos: o preenchimento aparece nele. */
  const fecharEscolhidos = useRef<((tecla: string) => void) | null>(null)
  const comoFechar = (xs: TerminalDados[]) => avisar(xs.length > 1 ? `Segure para fechar os ${xs.length}.` : 'Ele está no meio de uma resposta. Segure para fechar.')
  // ---------- ao abrir ----------
  const comecou = useRef(false)
  useEffect(() => {
    if (!inicio || comecou.current) return
    comecou.current = true
    if (prefs.aoAbrir === 'conversa') { setConversaAoLado(false); setRepouso(true); setConversandoCru(true) }
    if (prefs.aoAbrir !== 'terminal') return
    const pasta = prefs.inicioPasta || inicio.casa, puro = prefs.inicioTipo === 'puro', tipo = puro ? 'claude' : prefs.inicioTipo
    const dali = inicio.terminais.filter((x) => x.projeto.pasta === pasta && x.tipo === tipo && !!x.puro === puro)
    // Reaproveita o que já está aberto, ou o que dormiu sem nunca ter sido usado: senão, cada abertura deixaria mais um na lista.
    const x = dali.find((y) => y.estado !== 'dormindo') ?? dali.find((y) => !y.pedido && !y.titulo)
    if (semTerminal(modo)) setModo('terminais')
    if (!x) return void abrir({ pasta, tipo, puro }).catch(erro)
    setAtual(x.id); if (x.estado === 'dormindo') acordar(x)
  }, [inicio])
  const reiniciar = async () => { setJanela(null); await pedir('encerrar').catch(() => {}); setTimeout(carregar, 900) }

  const mudarDono = useCallback((d: Dono) => { usarNome(d.nome); setInicio((i) => i && { ...i, dono: d }) }, [])
  const teclas = useRef((_: KeyboardEvent) => {})
  teclas.current = (e) => {
    if (!comCtrl(e) || e.altKey || janela) return
    const k = e.key.toLowerCase()
    const nossa = (f: () => void) => { e.preventDefault(); e.stopPropagation(); f() }
    if (e.shiftKey && k === 't') nossa(() => setJanela({ qual: 'novo' }))
    else if (e.shiftKey && k === 'f') nossa(() => setJanela({ qual: 'memoria' }))
    else if (e.shiftKey && k === 'u') nossa(() => setJanela({ qual: 'uso' }))
    else if (!MAC && e.shiftKey && k === 'd') nossa(() => setJanela({ qual: 'computador' }))
    else if (e.shiftKey && k === 'a') nossa(() => setJanela({ qual: 'agentes' }))
    else if (e.shiftKey && k === 'k') nossa(alternarConversa)
    else if (e.shiftKey && k === 'm') nossa(alternarMosaico)
    else if (e.shiftKey && e.code === 'Space') nossa(() => { if (!e.repeat) controle.current?.apertar() })
    else if (e.shiftKey && k === 'l') nossa(() => setLateral(lateral === 'aberta' ? 'tira' : 'aberta'))
    else if (e.shiftKey && k === 'b') nossa(() => setModo(MODOS[(MODOS.findIndex(([m]) => m === modo) + 1) % MODOS.length][0]))
    else if (e.shiftKey && k === 'j') nossa(() => { const x = fila.find((y) => y.id !== atual) ?? fila[0]; if (x) setAtual(x.id); else setRecado('Ninguém esperando você.') })
    else if (k === 'tab') nossa(() => { if (!acordados.length) return; const i = acordados.findIndex((x) => x.id === atual); const n = acordados.length; setAtual(acordados[(i + (e.shiftKey ? n - 1 : 1) + n) % n].id) })
  }
  // Na captura: o terminal come as teclas antes de elas subirem.
  useEffect(() => {
    const f = (e: KeyboardEvent) => teclas.current(e), s = (e: KeyboardEvent) => { if (e.code === 'Space') controle.current?.soltar() }
    window.addEventListener('keydown', f, true); window.addEventListener('keyup', s, true)
    return () => { window.removeEventListener('keydown', f, true); window.removeEventListener('keyup', s, true) }
  }, [])

  // ---------- voz ----------
  useEffect(() => { if (inicio) pedir<{ pasta: string; nome: string; cor: string | null }[]>('projetos').then((p) => { projetos.current = p }).catch(() => {}) }, [inicio, ts.length])
  const contexto = useCallback((): Contexto => ({
    atual: atualRef.current?.startsWith(PROVISORIO) ? null : atualRef.current, projetos: projetos.current,
    terminais: lista.current.filter((x) => !provisorio(x)).map((x) => ({ id: x.id, projeto: x.projeto.nome, pasta: x.projeto.pasta, titulo: x.titulo, dormindo: x.estado === 'dormindo', desde: x.desde, cor: x.projeto.cor })),
  }), [])
  const enviarPorVoz = useCallback(async (id: string, texto: string, clicou = true, fica = false) => {
    // Pedido saído da conversa para um projeto sem terminal aberto: abre um, e o recado entra quando ele estiver livre.
    const x = id.startsWith('novo:') ? await pedir<TerminalDados>('abrir', { pasta: id.slice(5) }) : lista.current.find((y) => y.id === id)
    if (!x) throw new Error('Esse terminal não existe mais.')
    id = x.id
    porVoz.current.add(id)
    const semTrilha = () => setTrilhas(({ [id]: _, ...resto }) => resto)
    voar(texto, document.querySelector('.falar'), document.querySelector(`.painel[data-t="${id}"] > header`) ?? document.querySelector(`.lateral [data-vivo="${id}"]`))
    if (x.avisa) setTrilhas((l) => ({ ...l, [id]: { desde: Date.now(), naFila: false, chegou: false } }))
    try {
    if (x.estado === 'dormindo') await pedir('acordar', { t: id })
    const r = await pedir<{ como: string }>('recado', recadoDaJanela(id, texto, clicou))
    // Respondeu a quem falou, olhando outro terminal: a tela fica onde está, e o recado diz para onde foi.
    if (!fica && microfoneAberto()) fica = true // acordar demora, e ele já está falando outra coisa, para a tela que vê
    if (!fica) { setAtual(id); if (repousoRef.current) darLugar() } else if (r?.como !== 'escrito' && r?.como !== 'preso') setRecado('Sua resposta foi para ' + x.projeto.nome + '.')
    if (r?.como === 'escrito') { porVoz.current.delete(id); semTrilha(); return void setRecado('Escrevi em ' + x.projeto.nome + '. Confira e aperte Enter.') }
    if (r?.como === 'preso') { semTrilha(); return 'preso' }
    // Na frente do terminal ele já vê o pedido chegar; o texto não se repete (dono, 23/12/2026).
    if (!clicou && !fica && x.estado !== 'espera' && (!x.avisa || document.querySelector('.palco:is(.modo-quadro, .modo-imagens, .modo-vozes, .modo-cardapio)'))) avisar(`Enviei para ${x.projeto.nome}.`, 'feito')
    if (x.estado === 'espera') setRecado(`${x.projeto.nome} está com uma pergunta aberta. Responda na tela, e o recado entra depois.`)
    } catch (e) { semTrilha(); throw e }
  }, [avisar, setRecado, darLugar])
  const comandar = useRef((_: Comando) => {})
  comandar.current = (c) => {
    switch (c.acao) {
      case 'ir': return irAo(c.t)
      case 'abrir': {
        const casa = inicio?.casa ?? '', daFrente = !c.casa && t ? t.projeto : { pasta: casa, nome: 'pasta pessoal' }
        const pasta = c.pasta ?? daFrente.pasta, onde = c.pasta ? c.nome : daFrente.nome
        const frase = `Abri ${c.tipo === 'agy' ? 'o Antigravity' : c.tipo === 'opencode' ? 'o opencode' : c.tipo === 'shell' ? 'um terminal comum' : c.puro ? 'o Claude puro' : 'o Claude'} ${c.pasta || daFrente.pasta !== casa ? 'no projeto ' + onde : 'na pasta pessoal'}.`
        return void abrir({ pasta, tipo: c.tipo, puro: c.puro }).then(() => { if (semTerminal(modo)) setModo('terminais'); setRecado(frase); if (prefs.fala !== 'nada') dizer(frase, prefs).catch(() => {}) }).catch(erro)
      }
      case 'naoAchei': return setRecado(`Não achei o projeto "${c.nome}". Confira o nome em Novo terminal.`)
      case 'terminais': case 'dividido': case 'quadro': case 'imagens': case 'vozes': case 'cardapio': return setModo(c.acao)
      case 'mosaico': setModo('terminais'); setLado(null); darLugar(); return setMosaico(true)
      case 'fila': return void dizer(fila.length ? fila.slice(0, 4).map((x) => `${x.estado === 'espera' ? 'Tão te esperando' : x.estado === 'erro' ? 'Deu erro' : 'Terminou'} lá no projeto ${x.projeto.nome}`).join('. ') + '.' : dito('vazio'), prefs).catch(erro)
      case 'repetir': return void dizer(ultimaFala || 'Ainda não falei nada.', prefs).catch(erro)
      case 'devagar': return void dizer(ultimaFala ? maisDevagar(ultimaFala) : 'Ainda não falei nada.', prefs).catch(erro)
      case 'calar': return calar()
      // Por voz só abre a janela: gastar a cota de outro agente pede o clique, com o texto à vista.
      case 'revisar': case 'passar': return t && podeParceria(t) ? setJanela({ qual: 'parceria', t, modo: c.acao }) : setRecado('Escolha antes um terminal parado, do Claude, do Antigravity ou do opencode.')
      case 'conversar': return repouso ? controle.current?.conversar() : setConversando(true)
      case 'gravar': return gravar.current?.()
      case 'dentro': return setJanela({ qual: 'memoria', aba: 'dentro' })
      case 'computador': return MAC ? setRecado('No Mac eu não meço o computador.') : setJanela({ qual: c.acao })
      case 'memoria': case 'uso': case 'agentes': return setJanela({ qual: c.acao })
    }
  }
  const aoComando = useCallback((c: Comando) => comandar.current(c), [])

  const [ditando, setDitando] = useState<string | null>(null)
  const aoNota = useCallback((m: DaNota) => { if (m.q === 'ditando') setDitando(m.id); else if (m.q === 'pronta') avisar('Anotei no quadro.', 'feito'); else avisar(m.texto, 'falha') }, [avisar])
  const ditar = (alvo: AlvoDaNota) => { if (repouso) setConversando(false); else if (conversando) return setRecado('Encerre a conversa antes: ela está com o microfone.'); if (alvo.id) setDitando(alvo.id); controle.current?.ditar(alvo) }
  const fecharConversa = useCallback(() => setConversando(false), [setConversando])
  const aoPedido = useCallback(({ pedido, pasta }: { pedido: string; pasta: string | null }) => {
    const x = pasta ? lista.current.filter((y) => y.projeto.pasta === pasta && y.avisa).sort((a, b) => Number(a.estado === 'dormindo') - Number(b.estado === 'dormindo') || b.desde - a.desde)[0] : null
    controle.current?.propor(pedido, x?.id ?? (pasta ? 'novo:' + pasta : ''))
  }, [])

  const dobrado = (pasta: string) => lateral !== 'tira' && dobrados.includes(pasta)
  // ---------- escolher vários ----------
  const marcados = escolhidos.filter((id) => ts.some((x) => x.id === id)), osMarcados = ts.filter((x) => marcados.includes(x.id))
  const ordem = grupos.filter((g) => !dobrado(g[0].projeto.pasta)).flat().filter((x) => !provisorio(x)).map((x) => x.id)
  const clicarItem = (e: ReactMouseEvent, x: TerminalDados) => {
    const ctrl = e.ctrlKey || e.metaKey
    if ((ctrl || e.shiftKey) && !provisorio(x)) {
      setEscolhidos(escolher(marcados, ordem, x.id, ancora.current ?? atual, { ctrl, shift: e.shiftKey }))
      if (!e.shiftKey) ancora.current = x.id
      return
    }
    ancora.current = x.id; setEscolhidos([]); irAo(x.id)
  }
  const verJuntos = (ids: string[]) => {
    if (semTerminal(modo)) setModo('terminais')
    setLado(ids); setMosaico(true); setEscolhidos([]); darLugar()
    if (!atual || !ids.includes(atual)) setAtual(ids[0])
  }
  const verLadoALado = () => verJuntos(osMarcados.map((x) => x.id))
  const teclasDaLista = (e: ReactKeyboardEvent) => {
    const nossa = (f: () => void) => { e.preventDefault(); e.stopPropagation(); f() }
    if (comCtrl(e) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a') nossa(() => setEscolhidos(ordem))
    else if (e.key === 'Delete' && marcados.length) nossa(() => { if (!e.repeat) fecharEscolhidos.current?.(e.key) })
    else if (e.key === 'Escape' && marcados.length) nossa(() => setEscolhidos([]))
  }
  const menuDo = (e: ReactMouseEvent, x: TerminalDados) => {
    e.preventDefault(); if (provisorio(x)) return
    const vivos = ts.filter((y) => !provisorio(y)), outros = vivos.filter((y) => y !== x), irmaos = vivos.filter((y) => y.projeto.pasta === x.projeto.pasta)
    const doGrupo = marcados.length > 1 && marcados.includes(x.id)
    if (!doGrupo) setEscolhidos([])
    setMenu({ x: e.clientX, y: e.clientY, itens: doGrupo ? [
      { icone: 'mosaico', nome: 'Ver lado a lado', fazer: verLadoALado },
      { icone: 'fechar', nome: `Fechar os ${marcados.length}`, perigo: true, segura: true, fazer: () => fecharVarios(osMarcados) },
    ] : [
      ...(x.convidado ? [] : [{ icone: 'mais' as const, nome: 'Novo em ' + x.projeto.nome, fazer: () => novoEm(x.projeto) }]),
      ...(podeParceria(x) ? [{ icone: 'revisar' as const, nome: 'Pedir segunda opinião', fazer: () => setJanela({ qual: 'parceria', t: x, modo: 'revisar' }) }] : []),
      { icone: 'editar', nome: 'Renomear', fazer: () => setJanela({ qual: 'renomear', t: x }) },
      { icone: 'fechar', nome: 'Fechar', segura: pedeSegurar([x]), fazer: () => fechar(x) },
      ...(outros.length ? [{ icone: 'fechar' as const, nome: `Fechar os outros (${outros.length})`, perigo: true, segura: pedeSegurar(outros), fazer: () => fecharVarios(outros) }] : []),
      ...(irmaos.length > 1 && irmaos.length < vivos.length ? [{ icone: 'fechar' as const, nome: `Fechar os de ${x.projeto.nome} (${irmaos.length})`, perigo: true, segura: true, fazer: () => fecharVarios(irmaos) }] : []),
    ] })
  }
  const novoEm = (p: Projeto, tipo = 'claude') => { if (dobrado(p.pasta)) dobrar(p.pasta); abrir({ pasta: p.pasta, tipo }).catch(erro) }
  /** O nome do projeto é a porta dele: abrir outro ali, sem passar pela janela nem buscar (dono, 27/12/2026). */
  const menuDoProjeto = (e: ReactMouseEvent, g: TerminalDados[]) => {
    e.preventDefault(); setEscolhidos([])
    const p = g[0].projeto, vivos = g.filter((x) => !provisorio(x)), vistos = vivos.filter((x) => x.estado !== 'dormindo')
    setMenu({ x: e.clientX, y: e.clientY, itens: [
      ...(g[0].convidado ? [] : [
        { icone: 'claude' as const, nome: 'Novo Claude em ' + p.nome, fazer: () => novoEm(p) },
        ...especies.filter((a) => a.id !== 'claude').map((a) => ({ icone: iconeDoTipo({ tipo: a.id }), nome: 'Novo ' + a.nome, fazer: () => novoEm(p, a.id) })),
        { icone: 'historico' as const, nome: 'Retomar conversa daqui', fazer: () => setJanela({ qual: 'novo', comeco: 'conversa', projeto: p }) },
        { icone: 'pasta' as const, nome: 'Abrir a pasta', fazer: () => { pedir('abrirPasta', p.pasta).catch(erro) } },
      ]),
      ...(vistos.length > 1 ? [{ icone: 'mosaico' as const, nome: 'Ver lado a lado', fazer: () => verJuntos(vistos.map((x) => x.id)) }] : []),
      { icone: 'editar', nome: 'Nome e cor', fazer: () => setJanela({ qual: 'projeto', projeto: p }) },
      ...(vivos.length ? [{ icone: 'fechar' as const, nome: `Fechar os de ${p.nome} (${vivos.length})`, perigo: true, segura: pedeSegurar(vivos), fazer: () => fecharVarios(vivos) }] : []),
    ] })
  }
  const menuDaLista = (e: ReactMouseEvent) => {
    if (e.defaultPrevented) return
    e.preventDefault(); const f = ultimoFechado(ts.map((x) => x.conversa))
    setMenu({ x: e.clientX, y: e.clientY, itens: [
      { icone: 'mais', nome: 'Novo terminal', fazer: () => setJanela({ qual: 'novo' }) },
      ...(f ? [{ icone: 'desfazer' as const, nome: 'Reabrir ' + f.nome, fazer: () => { esquecerFechados([f.conversa]); abrir({ pasta: f.pasta, conversa: f.conversa, titulo: f.titulo, emCasa: f.emCasa, tipo: f.tipo, puro: f.puro }).catch(erro) } }] : []),
    ] })
  }
  const menuDeLimpar = (e: ReactMouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect(), vivos = ts.filter((x) => !provisorio(x)), parados = vivos.filter(parado), n = vivos.filter((x) => x.estado === 'trabalhando').length
    setMenu({ x: r.left, y: r.top - 80, itens: [
      ...(parados.length && parados.length < vivos.length ? [{ icone: 'dormindo' as const, nome: `Fechar os parados (${parados.length})`, segura: pedeSegurar(parados), fazer: () => fecharVarios(parados) }] : []),
      { icone: 'fechar', nome: `Fechar todos (${vivos.length}${n ? `, ${n} trabalhando` : ''})`, perigo: true, segura: pedeSegurar(vivos), fazer: () => fecharVarios(vivos) },
    ] })
  }

  const item = (x: TerminalDados) => (
    <button key={x.id} data-vivo={x.id} className={'item ' + x.estado} aria-current={x.id === atual} aria-pressed={marcados.length ? marcados.includes(x.id) : undefined} style={cor(x)} onClick={(e) => clicarItem(e, x)} onContextMenu={(e) => menuDo(e, x)} aria-label={lateral === 'tira' ? `${x.projeto.nome}: ${nomeDe(x)}, ${PALAVRA[x.estado]}` : undefined} title={lateral === 'tira' ? undefined : nomeDe(x)}
      onPointerEnter={(e) => { if (lateral === 'tira') { const r = e.currentTarget.getBoundingClientRect(); setFicha({ t: x.id, x: r.right + 10, y: r.top - 6 }) } }} onPointerLeave={() => setFicha(null)}>
      <Icone n={iconeDoTipo(x)} /><span className="nome">{nomeDe(x)}</span><Situacao estado={x.estado} /><Sinal estado={x.estado} />
    </button>
  )
  const daFicha = ficha && ts.find((x) => x.id === ficha.t)
  const vivos = [...fila.map((x) => 'f:' + x.id), ...grupos.flatMap((g) => ['p:' + g[0].projeto.pasta, ...(dobrado(g[0].projeto.pasta) ? [] : g.map((x) => x.id))]), ...(externas.length ? ['fora'] : [])]

  const semResposta = cartoes.filter((c) => !c.veredito && c.terminal && !c.arquivado).length
  const irAo = (id: string) => { setAtual(id); if (semTerminal(modo)) setModo('terminais'); darLugar() /* também quando já é o atual */ }

  // Moram na lateral, numa fileira só (dono, 22/12/2026). Com ela escondida sobem para a barra: gravando, o Terminar não pode sumir.
  // Gravacao e Voz ficam montadas no <main> e só desenham os botões aqui: mudar de lugar não corta a gravação nem a escuta.
  // A marca é a porta da central dela (dono, 23/12/2026): o botão do livro saiu da lateral. Com a lateral oculta ela sobe para a barra.
  const abreFay = <button className="abre-fay" aria-label="Fay por dentro" title="Fay por dentro: como ela funciona, o que lembra e os seus objetivos (buscar: Ctrl+Shift+F)" onClick={() => setJanela({ qual: 'memoria', aba: 'dentro' })}><Marca /></button>
  const ferramentas = (
    <div className="ferramentas" role="group" aria-label="Ferramentas">
      <div className="abre-novo"><button aria-label="Novo terminal" title="Novo terminal (Ctrl+Shift+T)" onClick={() => setJanela({ qual: 'novo' })}><Icone n="mais" /><span>Novo terminal</span></button></div>
      <button className="botao-icone outro-computador" aria-label="Outro computador" title="Ver e comandar as sessões do outro computador, se ele estiver ligado (abre claude.ai/code)" onClick={() => pedir('abrirLink', 'https://claude.ai/code')}><Icone n="computador" /></button>
      {treino?.instalado && treino.fase !== 'pronto' && <button className="botao-icone" aria-pressed={treino.modo} disabled={treino.fase === 'outro'} aria-label="Modo treino" title={treino.fase === 'outro' ? 'O treino da voz está com o outro computador' : treino.modo ? 'Sair do modo treino: a placa volta para você e o treino só roda com você longe' : 'Modo treino: a placa fica para o treino da voz, mesmo com você usando o computador; a voz leve continua falando'} onClick={() => mudarTreino(!treino.modo).catch(erro)}><Icone n="treino" /></button>}
      <span className="lugar" ref={setLugarGravar} /><span className="lugar" ref={setLugarFalar} />
    </div>
  )

  return (
    <div className="app" data-lateral={lateral}>
      {lateral === 'oculta' && <div className={'beira' + (fila.length ? ' chama' : '')} onPointerEnter={() => espiar(true)} onPointerLeave={() => espiar(false)} />}
      <nav className={'lateral' + (espiando ? ' espiada' : '')} aria-label="Terminais" onKeyDown={teclasDaLista} onPointerEnter={() => espiar(true)} onPointerLeave={() => espiar(false)}>
        <div className="topo">{abreFay}<span className="letreiro">Fay</span><AvisoDeVersao v={versao} aoAbrir={() => setJanela({ qual: 'versao' })} />
          <button className="botao-icone recolhe" aria-label={lateral === 'aberta' ? 'Recolher a lateral' : 'Abrir a lateral'} title={(lateral === 'aberta' ? 'Recolher' : 'Abrir') + ' a lateral (Ctrl+Shift+L)'} onClick={() => setLateral(lateral === 'aberta' ? 'tira' : 'aberta')}><Icone n={lateral === 'aberta' ? 'anterior' : 'proximo'} /></button>
          <button className="botao-icone" aria-label="Preferências" title="Preferências" onClick={() => setJanela({ qual: 'preferencias' })}><Icone n="ajustes" /></button>
        </div>
        {lateral !== 'oculta' && ferramentas}
        <ListaViva alvo={rolagem} ids={vivos}><div className="rolagem" ref={rolagem} onContextMenu={menuDaLista}>
          {fila.length > 0 && <section className="fila">
            <h2>Precisa de você <span className="conta" key={fila.length}>{fila.length}</span></h2>
            {fila.map((x) => (
              <button key={x.id} data-vivo={'f:' + x.id} className={'cartao ' + x.estado} style={cor(x)} onClick={() => { setEscolhidos([]); irAo(x.id) }} onContextMenu={(e) => menuDo(e, x)}>
                <span className="cartao-topo"><b>{x.projeto.nome}</b><Situacao estado={x.estado}> · {haQuanto(x.desde)}</Situacao></span>
                <span className="motivo">{x.motivo || nomeDe(x)}</span>
              </button>
            ))}
          </section>}
          {grupos.map((g) => (
            <section key={g[0].projeto.pasta} style={cor(g[0])}>
              <h2 className="projeto" data-vivo={'p:' + g[0].projeto.pasta} onContextMenu={(e) => menuDoProjeto(e, g)}><button onClick={() => setJanela({ qual: 'projeto', projeto: g[0].projeto })} title="Mudar o nome e a cor. Botão direito: abrir outro aqui, retomar e mais"><i className="ponto" />{g[0].projeto.nome}</button>
                {dobrado(g[0].projeto.pasta) && <span className="conta">{g.length}</span>}
                {!g[0].convidado && <button className="botao-icone novo-aqui" aria-label={'Novo terminal em ' + g[0].projeto.nome} title={'Novo Claude em ' + g[0].projeto.nome} onClick={() => novoEm(g[0].projeto)}><Icone n="mais" /></button>}
                <button className="botao-icone dobra" aria-label={(dobrado(g[0].projeto.pasta) ? 'Mostrar ' : 'Recolher ') + g[0].projeto.nome} title={dobrado(g[0].projeto.pasta) ? 'Mostrar' : 'Recolher'} aria-expanded={!dobrado(g[0].projeto.pasta)} onClick={() => dobrar(g[0].projeto.pasta)}><Icone n="dobrar" /></button></h2>
              {!dobrado(g[0].projeto.pasta) && g.map(item)}
            </section>
          ))}
          {externas.length > 0 && <section data-vivo="fora">
            <h2 title="Abertas em outra janela. Feche lá e use Retomar conversa para trazer.">Fora da FAY</h2>
            {externas.map((x) => <div key={x.conversa} className={'item fora ' + (x.status === 'busy' ? 'trabalhando' : 'pronto')} title={x.nome}><Icone n="claude" /><span className="nome">{x.nome}</span><small className="situacao"><Icone n={x.status === 'busy' ? 'trabalhando' : x.status === 'waiting' ? 'espera' : 'pronto'} /><span>{x.status === 'busy' ? 'Trabalhando' : x.status === 'idle' ? 'Parada' : x.status === 'waiting' ? 'Espera você' : 'Aberta'}</span></small></div>)}
          </section>}
        </div></ListaViva>
        {/* Embaixo da lista, e sempre da mesma altura: escolher não pode empurrar as linhas sob o ponteiro. */}
        {(ts.length > 1 || marcados.length > 0) && <div className="lote" role="group" aria-label="Fechar vários">{marcados.length ? <>
          <b role="status">{marcados.length}<span> {marcados.length === 1 ? 'selecionado' : 'selecionados'}</span></b>
          {marcados.length > 1 && <button className="botao-icone" aria-label="Ver lado a lado" title="Ver lado a lado" onClick={verLadoALado}><Icone n="mosaico" /></button>}
          <Segurar className="botao fecha" icone="descartar" controle={fecharEscolhidos} direto={!pedeSegurar(osMarcados)} aria-label="Fechar os selecionados" title={pedeSegurar(osMarcados) ? 'Segure para fechar os selecionados (ou segure Delete)' : 'Fechar o selecionado (Delete)'} aoSoltar={() => comoFechar(osMarcados)} aoFazer={() => fecharVarios(osMarcados)}><span>Fechar</span></Segurar>
          <button className="botao-icone" aria-label="Desfazer a seleção" title="Desfazer a seleção (Esc)" onClick={() => setEscolhidos([])}><Icone n="fechar" /></button>
        </> : <button className="limpa" aria-haspopup="menu" aria-label="Limpar terminais" title="Fechar os parados ou todos. Para escolher: Ctrl+clique e Shift+clique" onClick={menuDeLimpar}><Icone n="limpar" /><span>Limpar terminais</span></button>}</div>}
        <div className="pes">
          {uso.length > 0 && <ResumoDeUso agentes={uso} aoAbrir={() => setJanela({ qual: 'uso' })} aoVerAgentes={() => setJanela({ qual: 'agentes' })} dobrado={usoDobrado || lateral === 'tira'} aoDobrar={() => setUsoDobrado((d) => { localStorage.setItem('fay.usoDobrado', d ? '0' : '1'); return !d })} />}
          {!MAC && <ResumoDoComputador mostrar={prefs.monitores} aoAbrir={() => setJanela({ qual: 'computador' })} dobrado={pcDobrado || lateral === 'tira'} aoDobrar={() => setPcDobrado((d) => { localStorage.setItem('fay.pcDobrado', d ? '0' : '1'); return !d })} />}
        </div>
        {lateral !== 'oculta' && <button className="esconder" aria-label="Esconder de vez" title="Some da tela. Volta encostando o mouse na beira esquerda" onClick={() => setLateral('oculta')}><Icone n="esconder" /><span>Esconder de vez</span></button>}
      </nav>
      {menu && <Menu {...menu} aoFechar={() => setMenu(null)} />}
      {daFicha && <div className="ficha" role="tooltip" style={{ ...cor(daFicha), left: ficha.x, top: ficha.y }}><b>{daFicha.projeto.nome}</b>: {nomeDe(daFicha)}<small>{PALAVRA[daFicha.estado]}{daFicha.motivo && precisaDeVoce(daFicha) && ': ' + daFicha.motivo}</small></div>}

      <main ref={principal}>
        {caiu && <div className="faixa" role="alert"><Icone n="erro" />O núcleo parou. As conversas estão guardadas. <Acao icone="reiniciar" aoClicar={carregar}>Ligar de novo</Acao></div>}
        <div className="barra">
          {lateral === 'oculta' && <button className="botao-icone abre-lateral" aria-label="Mostrar a lateral" title="Mostrar a lateral (Ctrl+Shift+L)" onClick={() => setLateral('aberta')}><Icone n="proximo" />{fila.length > 0 && <span className="conta selo" key={fila.length}>{fila.length}</span>}</button>}
          <Seletor modo={modo} mudar={setModo} semResposta={semResposta} />
          <button className="botao conversar" aria-pressed={conversando} title="Trocar ideia em voz alta, sem mexer em nada (Ctrl+Shift+K)" onClick={alternarConversa}><Icone n="conversa" />Conversar</button>
          {lateral === 'oculta' && abreFay}{lateral === 'oculta' && ferramentas}
          <Gravacao lugar={lugarGravar} ts={ts} atual={atual} controle={gravar} aoErro={erro} avisar={avisar} enviar={enviarPorVoz} />
          <Voz lugar={lugarFalar} contexto={contexto} prefs={prefs} controle={controle} aoComando={aoComando} enviar={enviarPorVoz} aoDescartar={(desfazer) => avisar('Fala descartada.', 'feito', desfazer)} conversando={conversando} repouso={repouso} aoConversa={(m) => naConversa.current?.(m)} aoNota={aoNota} />
        </div>
        <div className="corpo">
        <div className={'palco modo-' + modo} inert={noCentro} style={{ '--divisa': divisa + '%' } as object}>
        {!semTerminal(modo) && <div className="lado">{!t && !visiveis.length ? (
          <div className="vazia">
            <Marca tamanho={120} /><h1 className="letreiro">Fay</h1>
            {inicio ? <><p>{ts.length ? 'Escolha um terminal ao lado, ou abra outro.' : 'Nenhum terminal aberto ainda.'}</p>
              <div className="acoes"><button className="botao principal" onClick={() => setJanela({ qual: 'novo' })}><Icone n="pasta" />Começar num projeto</button><button className="botao" onClick={() => setJanela({ qual: 'novo', comeco: 'conversa' })}><Icone n="historico" />Retomar conversa</button></div></> : <p>Ligando o núcleo</p>}
          </div>
        ) : (
          <div className="grade" data-n={visiveis.length}>
            {visiveis.map((x) => (
              <article key={x.id} data-t={x.id} className={'painel ' + x.estado + (x.id === atual ? ' atual' : '')} style={cor(x)} onMouseDown={() => setAtual(x.id)}>
                <header onDoubleClick={alternarMosaico}>
                  <i className="ponto" /><b>{x.projeto.nome}</b><span className="nome">{nomeDe(x)}</span>{trilhas[x.id] ? <span className="trilha" role="status">{(['Enviado', 'Chegou'] as const).map((n, i) => { const foi = !i || trilhas[x.id].chegou; return <span key={n + foi} className={'situacao troca' + (foi ? ' foi' : '')}><Icone n={foi ? 'aprovar' : 'pronto'} />{n}</span> })}</span> : x.modelo && x.estado !== 'dormindo' && <small className="cheio" title="Modelo e quanto da conversa já encheu">{x.modelo}{x.cheio != null && ', ' + x.cheio + '% cheia'}</small>}{x.git && x.estado !== 'dormindo' && <small className="sincronia" title={x.git}>{x.git}</small>}{x.git?.includes('Enviar publica?') && x.estado !== 'dormindo' && <span className="publica" role="group" aria-label="Enviar ao GitHub publica este projeto?">{([[true, 'Publica', 'Enviar põe este projeto no ar: a FAY não envia sozinha, e publicar fica com você'], [false, 'Não publica', 'Enviar só guarda no GitHub: a FAY envia agora e daqui para a frente']] as const).map(([v, n, d]) => <Acao key={n} icone={v ? 'pausar' : 'enviar'} title={d} aoErro={erro} aoClicar={() => pedir('classificarEnvio', { t: x.id, publica: v })}>{n}</Acao>)}</span>}<Situacao estado={x.estado} classe="estado" />
                  {!provisorio(x) && <>
                  {x.avisa && <button className="botao-icone" aria-label="Chamar outro agente" title={podeParceria(x) ? 'Segunda opinião, ou passar a tarefa' : 'Espere ele terminar para chamar outro agente'} disabled={!podeParceria(x)} onClick={() => setJanela({ qual: 'parceria', t: x, modo: 'revisar' })}><Icone n="revisar" /></button>}
                  <button className="botao-icone" aria-label="Renomear" title="Renomear" onClick={() => setJanela({ qual: 'renomear', t: x })}><Icone n="editar" /></button>
                  <button className="botao-icone" aria-label={mosaico ? 'Só este' : 'Ver todos'} title={mosaico ? 'Só este' : 'Ver todos'} onClick={alternarMosaico}><Icone n={mosaico ? 'foco' : 'mosaico'} /></button>
                  <Segurar className="botao-icone" icone="fechar" direto={!pedeSegurar([x])} aria-label="Fechar terminal" title={pedeSegurar([x]) ? 'Trabalhando: segure para fechar' : 'Fechar terminal'} aoSoltar={() => comoFechar([x])} aoFazer={() => fechar(x)} />
                  </>}
                  <i className="corrida" /><Sinal estado={x.estado} />
                </header>
                {/* Entregue em 2 s, a faixa só piscaria e faria o terminal mudar de tamanho duas vezes: a trilha já conta. */}
                {!!x.recados?.length && !(trilhas[x.id] && (x.estado === 'pronto' || x.estado === 'terminou')) && <div className="faixa"><Icone n="enviar" />{x.recados.length === 1 ? 'Um recado seu' : x.recados.length + ' recados seus'} {x.estado === 'dormindo' ? 'para quando você retomar.' : x.estado === 'pronto' || x.estado === 'terminou' ? 'por enviar: há texto no campo do terminal.' : x.tipo === 'claude' && !x.puro && x.estado === 'trabalhando' ? 'na próxima pausa entre um passo e outro.' : 'para quando ele parar.'}
                  {(x.estado === 'pronto' || x.estado === 'terminou') && <Acao icone="enviar" aoErro={erro} aoClicar={() => pedir('recadosAgora', { t: x.id })}>Enviar tudo junto</Acao>}<button className="botao" onClick={() => naHora((y) => y.id === x.id, { recados: [] }, pedir('recadosTirar', { t: x.id }))}><Icone n="descartar" />Descartar</button></div>}
                {x.parou && podeParceria(x) && <div className="faixa"><Icone n="erro" /><span>Parou: {x.parou}</span><button className="botao" onClick={() => setJanela({ qual: 'parceria', t: x, modo: 'passar' })}><Icone n="passar" />Passar a tarefa</button></div>}
                {x.par?.modo === 'revisar' && !x.par.devolvido && !!x.fala && (x.estado === 'pronto' || x.estado === 'terminou') && <div className="faixa parecer"><Icone n="revisar" /><span>Parecer pronto. Quem fez o trabalho: {x.par.nome}.</span><Acao icone="enviar" aoErro={erro} aoClicar={async () => { const r = await pedir<{ foi: string }>('devolverParecer', { t: x.id }); setAtual(r.foi) }}>Mandar o parecer para ele</Acao></div>}
                {x.estado === 'dormindo'
                  ? <div className="vazia"><Icone n="dormindo" /><p>Este terminal está dormindo. A conversa está guardada.</p>{x.motivo && <p className="erro">{x.motivo}</p>}<div className="acoes"><button className="botao principal" onClick={() => acordar(x)}><Icone n="retomar" />Retomar</button><button className="botao" onClick={() => fechar(x)}><Icone n="fechar" />Tirar da lista</button></div></div>
                  : provisorio(x) || acordando.includes(x.id) ? <div className="vazia abrindo" role="status"><Icone n="iniciando" /><p>{provisorio(x) ? 'Abrindo' : 'Retomando a conversa'}</p></div>
                  : !caiu && <Tela t={x} foco={x.id === atual && !janela && !noCentro} letra={prefs.letra} aparencia={prefs.tema} aoErro={erro} />}
              </article>
            ))}
          </div>
        )}</div>}
        {modo === 'dividido' && <div className="divisa" role="separator" tabIndex={0} aria-label="Largura do quadro" title="Arraste, ou use as setas" aria-orientation="vertical" aria-valuemin={20} aria-valuemax={80} aria-valuenow={divisa} onKeyDown={(e) => {
          const passo = { ArrowLeft: -2, ArrowRight: 2, Home: -60, End: 60 }[e.key]; if (!passo) return
          e.preventDefault(); const n = Math.min(80, Math.max(20, divisa + passo)); setDivisa(n); localStorage.setItem('fay.divisa', String(n))
        }} onPointerDown={(e) => {
          const el = e.currentTarget, r = el.parentElement!.getBoundingClientRect(); el.setPointerCapture(e.pointerId)
          el.onpointermove = (g) => { const n = Math.round(Math.min(80, Math.max(20, ((g.clientX - r.x) / r.width) * 100))); setDivisa(n); localStorage.setItem('fay.divisa', String(n)) }
          el.onpointerup = () => { el.onpointermove = null }
        }} />}
        {modo === 'imagens' && <Imagens dados={imagens} falta={semImagens} avisar={avisar} dispensar={tirarAviso} aoErro={erro} lugarDoAviso={setLugarDoAviso} />}
        {modo === 'vozes' && <Vozes dados={vozes} falta={semVozes} avisar={avisar} dispensar={tirarAviso} aoErro={erro} lugarDoAviso={setLugarDoAviso} />}
        {modo === 'cardapio' && <Cardapio ts={ts} atual={atual} avisar={avisar} aoErro={erro} />}
        {(modo === 'dividido' || modo === 'quadro') && <SempreVivas.Provider value={prefs.paginasVivas}><Quadro cores={inicio?.cores ?? []} ditando={ditando} ditar={ditar} avisar={avisar} cartoes={cartoes} ts={ts} atual={atual} aoErro={erro} recado={setRecado} irAo={irAo} /></SempreVivas.Provider>}
        </div>
        {conversando && <Conversa calada={repouso} aoUsar={usarConversa} aoLado={conversaAoLado} mudarLado={setConversaAoLado} prefs={prefs} controle={controle} ouvido={naConversa} aoPedido={aoPedido} aoFechar={fecharConversa} />}
        </div>
        {mosaico && (lado ? aoLado : acordados).length > NO_MOSAICO && <p className="faixa">O mosaico mostra {NO_MOSAICO} de {(lado ? aoLado : acordados).length}. Os outros estão na lista ao lado.</p>}
      </main>

      <Avisos avisos={avisos} tirar={tirarAviso} onde={(modo === 'imagens' || modo === 'vozes') && !noCentro ? lugarDoAviso : null} />
      {!janela && inicio?.dono && !inicio.dono.respondeu && <BoasVindas dono={inicio.dono} aoMudar={mudarDono} />}
      {janela?.qual === 'novo' && <NovoTerminal comeco={janela.comeco} projeto={janela.projeto} aoAbrir={abrirDaqui} aoFechar={() => setJanela(null)} />}
      {janela?.qual === 'parceria' && <Parceria t={janela.t} modo={janela.modo} uso={uso} aoAbrir={(n) => { setAtual(n.id); setJanela(null); if (semTerminal(modo)) setModo('terminais') }} aoFechar={() => setJanela(null)} />}
      {janela?.qual === 'versao' && versao && <AtualizarJanela v={versao} ts={ts} ler={lerVersao} aoErro={erro} aoFechar={() => setJanela(null)} />}
      {janela?.qual === 'agentes' && <AgentesJanela ts={ts} uso={uso} somem={prefs.somem} aoFechar={() => setJanela(null)} />}
      {janela?.qual === 'computador' && <ComputadorJanela aoErro={erro} avisar={avisar} aoFechar={() => setJanela(null)} />}
      {janela?.qual === 'uso' && <UsoJanela agentes={uso} ts={ts} aoErro={erro} aoFechar={() => setJanela(null)} />}
      {janela?.qual === 'memoria' && <Memoria aba={janela.aba ?? 'busca'} ts={ts} treino={treino} p={prefs} mudar={setPrefs} aoAbrir={abrirDaqui} aoFechar={() => setJanela(null)} />}
      {janela?.qual === 'preferencias' && <PreferenciasJanela dono={inicio?.dono} aoMudarDono={mudarDono} perde={ts.filter(naoVolta)} p={prefs} mudar={setPrefs} copia={inicio?.copia} versao={inicio?.codigo ? 'de ' + new Date(inicio.codigo.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'desconhecida'} aoReiniciar={reiniciar} aoFechar={() => setJanela(null)} aoAbrirFay={() => setJanela({ qual: 'memoria', aba: 'dentro' })} />}
      {janela?.qual === 'projeto' && <EditarProjeto projeto={janela.projeto} cores={inicio?.cores ?? []} aoFechar={() => setJanela(null)} mudar={(a) => mudarProjeto(janela.projeto, a)} />}
      {janela?.qual === 'renomear' && <Janela titulo="Renomear" aoFechar={() => setJanela(null)}>
        <form onSubmit={(e) => { e.preventDefault(); const titulo = String(new FormData(e.currentTarget).get('titulo')).trim(); naHora((x) => x.id === janela.t.id, { titulo }, pedir('renomear', { t: janela.t.id, titulo })); setJanela(null) }}>
          <label className="rotulo">Nome do terminal<input className="campo" name="titulo" defaultValue={nomeDe(janela.t)} maxLength={120} data-foco onFocus={(e) => e.target.select()} /></label>
          <div className="acoes"><button className="botao principal"><Icone n="aprovar" />Salvar</button></div>
        </form>
      </Janela>}
    </div>
  )
}
