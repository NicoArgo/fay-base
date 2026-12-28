import { ehEstilo, emDupla, inimigos, proximo, quemAceita, tabuleiro, type Casa, type Estilo, type Lado, type Peca, type Roque, type Tabuleiro, type Tipo } from './tabuleiros.ts'

/**
 * Hexdrez: o xadrez da mesa de jogos (pedido do dono, 16/12/2026).
 *
 * Nasceu com as regras de Gliński, como no video "Can Chess, with Hexagons?" (CGP Grey); o que o video nao diz segue
 * o xadrez comum (docs/proposta-hexdrez-2026-12-16.md). Desde 22/12/2026 joga dez estilos do greenchess.net, de dois,
 * tres e quatro lados: o que muda de um para o outro mora nas tabelas de `tabuleiros.ts`, e aqui so ha uma regra.
 *
 * Tudo aqui e puro, como o Feitico: recebe a mesa, devolve a mesa nova e o que aconteceu. O tabuleiro e publico, entao
 * todos recebem o mesmo estado.
 */
export type { Casa, Estilo, Lado, Peca, Tipo }

/** O outro lado nos estilos de dois. */
export const outro = (l: Lado): Lado => (l === 'osso' ? 'obsidiana' : 'osso')

export const posicaoInicial = (estilo?: Estilo): Record<Casa, Peca> => ({ ...tabuleiro(estilo).inicio })

/** A casa onde o peao promove. */
export const ehUltima = (casa: Casa, l: Lado, estilo?: Estilo): boolean => !!tabuleiro(estilo).ultima[l]?.has(casa)

/** Um peao que pulou casas: quem toma em `casa` leva o que esta em `vitima`. Vale ate a vez de `de` voltar. */
export type Passagem = { casa: Casa; vitima: Casa; de: Lado }
export type Posicao = {
  tab: Record<Casa, Peca>
  vez: Lado
  ep: Passagem[]
  /** Os roques que ainda podem acontecer (o rei e a torre nao sairam do lugar). */
  roques?: string[]
  /** Sem estilo e Gliński: as mesas de antes de 22/12/2026. */
  estilo?: Estilo
}
export type Lance = { de: Casa; para: Casa; promove?: Exclude<Tipo, 'r' | 'p'> }

const amigos = (t: Tabuleiro, a: Lado, b: Lado) => t.time[a] === t.time[b]

/** Lances sem olhar se o proprio rei fica em xeque. */
function brutos(pos: Posicao, de: Casa): Casa[] {
  const t = tabuleiro(pos.estilo)
  const peca = pos.tab[de]
  if (!peca) return []
  const out = new Set<Casa>()
  const podeTomar = (c: Casa) => !!pos.tab[c] && !amigos(t, pos.tab[c]!.l, peca.l)
  const deslizar = (linhas: Casa[][], ate = Infinity) => {
    for (const linha of linhas) {
      for (let i = 0; i < linha.length && i < ate; i++) {
        const c = linha[i]!
        if (!pos.tab[c]) {
          out.add(c)
          continue
        }
        if (podeTomar(c)) out.add(c)
        break
      }
    }
  }
  switch (peca.t) {
    case 't': deslizar(t.retas[de]!); break
    case 'b': deslizar(t.diagonais[de]!); break
    case 'd': deslizar(t.retas[de]!); deslizar(t.diagonais[de]!); break
    case 'r':
      deslizar(t.retas[de]!, 1)
      deslizar(t.diagonais[de]!, 1)
      for (const r of roquesDaqui(pos, de)) out.add(r.para)
      break
    case 'c':
      for (const c of t.saltos[de]!) if (!pos.tab[c] || podeTomar(c)) out.add(c)
      break
    case 'p':
      for (const linha of t.anda[peca.l]![de]!) {
        for (const c of linha) {
          if (pos.tab[c]) break
          out.add(c)
        }
      }
      for (const c of t.toma[peca.l]![de]!) if (podeTomar(c) || (!pos.tab[c] && pos.ep.some((e) => e.casa === c && !amigos(t, e.de, peca.l)))) out.add(c)
      break
  }
  return [...out]
}

/** Os roques que valem agora: rei e torre no lugar, caminho livre, e nenhuma casa do rei sob ataque. */
function roquesDaqui(pos: Posicao, de: Casa): Roque[] {
  if (!pos.roques?.length) return []
  const t = tabuleiro(pos.estilo)
  return t.roques.filter((r) => {
    if (r.de !== de || !pos.roques!.includes(r.id) || pos.tab[de]?.l !== r.l) return false
    if (r.livres.some((c) => pos.tab[c])) return false
    return !r.passa.some((c) => inimigos(t, r.l).some((i) => atacada(pos.tab, c, i, pos.estilo)))
  })
}

/** A casa `alvo` esta sob ataque de alguma peca do lado `por`? */
export function atacada(tab: Record<Casa, Peca>, alvo: Casa, por: Lado, estilo?: Estilo): boolean {
  const t = tabuleiro(estilo)
  for (const c of t.saltos[alvo]!) if (tab[c]?.t === 'c' && tab[c]!.l === por) return true
  for (const [linhas, tipo] of [[t.retas[alvo]!, 't'], [t.diagonais[alvo]!, 'b']] as const) {
    for (const linha of linhas) {
      for (let i = 0; i < linha.length; i++) {
        const p = tab[linha[i]!]
        if (!p) continue
        if (p.l === por && (p.t === tipo || p.t === 'd' || (i === 0 && p.t === 'r'))) return true
        break
      }
    }
  }
  for (const c of tomadores(t, por)[alvo] ?? []) if (tab[c]?.t === 'p' && tab[c]!.l === por) return true
  return false
}

/** De que casas um peao do lado `l` toma em cada casa: a tabela `toma` ao contrario. */
const avessos = new WeakMap<Tabuleiro, Partial<Record<Lado, Record<Casa, Casa[]>>>>()
function tomadores(t: Tabuleiro, l: Lado): Record<Casa, Casa[]> {
  let a = avessos.get(t)
  if (!a) avessos.set(t, (a = {}))
  if (!a[l]) {
    const mapa: Record<Casa, Casa[]> = {}
    for (const de of t.casas) for (const para of t.toma[l]![de]!) (mapa[para] ??= []).push(de)
    a[l] = mapa
  }
  return a[l]!
}

function reiDe(tab: Record<Casa, Peca>, l: Lado): Casa | null {
  for (const c in tab) if (tab[c]!.t === 'r' && tab[c]!.l === l) return c
  return null
}

export function emXeque(pos: Posicao, l: Lado = pos.vez): boolean {
  const rei = reiDe(pos.tab, l)
  return !!rei && inimigos(tabuleiro(pos.estilo), l).some((i) => atacada(pos.tab, rei, i, pos.estilo))
}

/** Aplica um lance que ja se sabe valido (sem conferir). */
export function aplicarLance(pos: Posicao, lance: Lance): { pos: Posicao; capturou: Peca | null; enPassant: boolean; roque: Roque | null } {
  const t = tabuleiro(pos.estilo)
  const tab = { ...pos.tab }
  const peca = tab[lance.de]!
  let capturou = tab[lance.para] ?? null
  let enPassant = false
  let roque: Roque | null = null
  if (peca.t === 'p' && !capturou && t.toma[peca.l]![lance.de]!.includes(lance.para)) {
    // A captura de passagem tira o peao que pulou, e nao o que esta no destino.
    const e = pos.ep.find((x) => x.casa === lance.para && !amigos(t, x.de, peca.l))
    if (e) {
      capturou = tab[e.vitima] ?? null
      delete tab[e.vitima]
      enPassant = true
    }
  }
  delete tab[lance.de]
  tab[lance.para] = peca.t === 'p' && ehUltima(lance.para, peca.l, pos.estilo) ? { t: lance.promove ?? t.promocoes[0]!, l: peca.l } : peca
  if (peca.t === 'r' && pos.roques?.length) {
    // O destino do roque fica a duas casas ou mais: nenhum passo do rei chega la.
    roque = t.roques.find((r) => r.de === lance.de && r.para === lance.para && pos.roques!.includes(r.id)) ?? null
    if (roque) {
      delete tab[roque.torre]
      tab[roque.pousa] = pos.tab[roque.torre]!
    }
  }
  const vez = proximo(t, pos.vez)
  // Com mais de dois, a passagem aberta por um segue valendo para os outros ate a vez dele voltar.
  const ep = pos.ep.filter((e) => e.de !== vez && tab[e.vitima]?.t === 'p' && tab[e.vitima]!.l === e.de && !tab[e.casa])
  if (peca.t === 'p') {
    const linha = t.anda[peca.l]![lance.de]!.find((l) => l.includes(lance.para))
    if (linha) for (const casa of linha.slice(0, linha.indexOf(lance.para))) ep.push({ casa, vitima: lance.para, de: peca.l })
  }
  const roques = pos.roques?.filter((id) => {
    const r = t.roques.find((x) => x.id === id)!
    return ![r.de, r.torre].some((c) => c === lance.de || c === lance.para)
  })
  return { pos: { tab, vez, ep, ...(roques ? { roques } : {}), ...(pos.estilo ? { estilo: pos.estilo } : {}) }, capturou, enPassant, roque }
}

const legal = (pos: Posicao, de: Casa, para: Casa): boolean => !emXeque(aplicarLance(pos, { de, para }).pos, pos.vez)

/** Os lances legais do lado da vez, por casa de origem. */
export function legais(pos: Posicao): Record<Casa, Casa[]> {
  const out: Record<Casa, Casa[]> = {}
  for (const de in pos.tab) {
    if (pos.tab[de]!.l !== pos.vez) continue
    const bons = brutos(pos, de).filter((para) => legal(pos, de, para))
    if (bons.length > 0) out[de] = bons
  }
  return out
}

/** Para no primeiro: saber se a partida acabou nao pede a lista inteira. */
function temLance(pos: Posicao): boolean {
  for (const de in pos.tab) if (pos.tab[de]!.l === pos.vez && brutos(pos, de).some((para) => legal(pos, de, para))) return true
  return false
}

/** A posicao como texto, para contar repeticoes. A vez vai pelo lugar do lado: pela primeira letra, Osso e Obsidiana eram a mesma, e saia empate falso (24/12/2026). */
export function chave(pos: Posicao): string {
  const t = tabuleiro(pos.estilo)
  const letra = (p: Peca) => p.t + t.lados.indexOf(p.l)
  return `${t.casas.map((c) => (pos.tab[c] ? letra(pos.tab[c]!) : '.')).join('')}${t.lados.indexOf(pos.vez)}${pos.ep.map((e) => e.casa).join('')}${(pos.roques ?? []).join('')}`
}

/** Sem material para dar mate: rei sozinho, ou rei e uma peca menor contra rei. */
export function semMaterial(tab: Record<Casa, Peca>): boolean {
  const resto = Object.values(tab).filter((p) => p.t !== 'r')
  return resto.length === 0 || (resto.length === 1 && (resto[0]!.t === 'b' || resto[0]!.t === 'c'))
}

// ---------------------------------------------------------------------------
// A mesa

/** `bot`: jogador da casa, o servidor joga por ele (ver `respostaDoBot`). */
export type Lugar = { userId: string; nome: string; bot?: boolean }
/** `vencedor` e quem deu o fim; `venceram` e o time dele. Quem nao esta em nenhuma das listas leva meio ponto. */
export type Vitoria = {
  tipo: 'mate' | 'afogamento' | 'desistencia'
  vencedor: Lado
  venceram: Lado[]
  perderam: Lado[]
  /** O rei ficou a mercê sem a vez dele voltar: so acontece com tres ou quatro na mesa. */
  exposto?: true
}
export type Fim =
  | Vitoria
  | { tipo: 'empate'; motivo: 'acordo' | 'repeticao' | '50 lances' | 'material' | 'afogamento' }
  | { tipo: 'encerrada' }

export type Mesa = {
  fase: 'mesa' | 'jogo' | 'fim'
  estilo: Estilo
  /** So os lados do estilo tem lugar. */
  lugares: Partial<Record<Lado, Lugar | null>>
  pos: Posicao
  /** Meios lances desde a ultima captura ou lance de peao (50 lances = 100). */
  semCaptura: number
  /** As posicoes ja vistas na partida, para a repeticao tripla. */
  vistas: Record<string, number>
  /** Os lances da partida em notacao curta ("Gd1-e3"). */
  lances: string[]
  ultimo: { de: Casa; para: Casa } | null
  /** O que cada lado tomou, com o dono de cada peca. */
  capturadas: Partial<Record<Lado, Peca[]>>
  fim: Fim | null
  /** Pontos de cada pessoa nesta mesa: 1 a vitoria, 1/2 o empate, 3/4 e 1/4 o afogamento. */
  placar: Record<string, number>
  /** Quem propos empate e espera a resposta. */
  empate: Lado | null
  /** Quem ja disse sim a proposta em aberto. Com dois, basta um; com mais, todos menos quem propos. */
  aceitaram: Lado[]
  /**
   * Desistir com tres ou quatro pede um sim (regra do site): com tres, quem desiste diz quem venceu e o terceiro
   * aceita; em dupla, o parceiro aceita.
   */
  desiste: { de: Lado; vencedor: Lado } | null
  seq: number
  /** Quem e esta partida no placar, e quando comecou (a sala escreve os dois ao comecar). */
  partida?: string
  comecou?: number
}

export type MesaPublica = Omit<Mesa, 'vistas'> & {
  legais: Record<Casa, Casa[]>
  xeque: boolean
  /** Todos os lados com o rei atacado agora: com mais de dois, nem sempre e o da vez. */
  xeques: Lado[]
  /**
   * Para onde cada peca do tabuleiro poderia ir, dos dois lados (pedido do dono, 17/12/2026): passar o mouse em
   * qualquer peca mostra o movimento dela. O lado da vez sao os legais; o outro, os legais como se fosse a vez dele.
   * Sai tambem fora de partida, para quem so olha o tabuleiro.
   */
  alcance: Record<Casa, Casa[]>
}

export type Evento =
  | { k: 'sentou'; u: string; lado: Lado }
  | { k: 'levantou'; u: string }
  | { k: 'comecou' }
  | { k: 'moveu'; u: string; lado: Lado; de: Casa; para: Casa; peca: Tipo; capturou?: Tipo; capturouDe?: Lado; promoveu?: Tipo; enPassant?: true; roque?: { de: Casa; para: Casa }; xeque?: true; xeques?: Lado[] }
  | { k: 'estilo'; u: string; estilo: Estilo }
  | { k: 'desiste'; u: string; vencedor: Lado }
  | { k: 'fim'; fim: Fim }
  | { k: 'propos'; u: string }
  | { k: 'recusou'; u: string }
  | { k: 'encerrou'; u: string }

export type Acao =
  | { acao: 'sentar'; lado?: Lado }
  | { acao: 'levantar' }
  | { acao: 'comecar' }
  | { acao: 'mover'; de: Casa; para: Casa; promove?: Exclude<Tipo, 'r' | 'p'> }
  /** Troca o tabuleiro, so fora de partida e so quem esta sentado. */
  | { acao: 'estilo'; estilo: Estilo }
  /** `vencedor` so conta com tres na mesa: por quem se desiste. */
  | { acao: 'desistir'; vencedor?: Lado }
  | { acao: 'empate' }
  | { acao: 'recusar' }
  | { acao: 'encerrar' }
  /** Chama um bot para o lugar vazio, ou manda o bot embora. So fora de partida. */
  /** `conta`: em vez de um da casa, a conta de bot de quem pediu (a Fay); quem diz qual e o servidor, em `Quem`. */
  | { acao: 'bot'; lado?: Lado; conta?: boolean; qual?: string }
  | { acao: 'tirarBot'; lado?: Lado }

/** `convidada`: a conta de bot desta pessoa, conferida pelo servidor. Nunca vem do navegador. */
export type Quem = { userId: string; nome: string; naChamada?: boolean; convidada?: { userId: string; nome: string } | null }
export type Resultado = { mesa: Mesa | null; eventos: Evento[] } | { erro: string }

/** Os bots da casa (os mesmos do Feitico). O id e `bot:<nome>`, que nunca bate com o de uma conta. */
export const NOMES_BOT = ['Salem', 'Morgana', 'Hécate', 'Circe', 'Fuligem', 'Breu', 'Mandrágora', 'Pandora'] as const
/** Quanto o bot "pensa" antes de mover: da para ver o lance de quem jogou antes. */
export const BOT_MS = 900

export const NOME_PECA: Record<Tipo, string> = { r: 'rei', d: 'dama', b: 'bispo', t: 'torre', c: 'gato', p: 'peão' }
const LETRA: Record<Tipo, string> = { r: 'R', d: 'D', b: 'B', t: 'T', c: 'G', p: '' }

const porLado = <T>(estilo: Estilo, v: () => T): Partial<Record<Lado, T>> => Object.fromEntries(tabuleiro(estilo).lados.map((l) => [l, v()]))
const comeco = (estilo: Estilo): Posicao => ({ tab: posicaoInicial(estilo), vez: 'osso', ep: [], roques: tabuleiro(estilo).roques.map((r) => r.id), estilo })

export function mesaVazia(estilo: Estilo = 'glinski'): Mesa {
  return { fase: 'mesa', estilo, lugares: porLado<Lugar | null>(estilo, () => null), pos: comeco(estilo), semCaptura: 0, vistas: {}, lances: [], ultimo: null, capturadas: porLado<Peca[]>(estilo, () => []), fim: null, placar: {}, empate: null, aceitaram: [], desiste: null, seq: 0 }
}

/**
 * Uma mesa gravada antes dos estilos (22/12/2026), no formato de agora: a partida que estava aberta na hora da troca
 * segue de onde parou. A mesa morre com a chamada, entao isto so serve aos primeiros dias.
 */
export function atualizar(velha: unknown): Mesa | null {
  const m = velha as (Omit<Mesa, 'pos'> & { pos: Omit<Posicao, 'ep'> & { ep: unknown } }) | null | undefined
  if (!m) return null
  if (m.estilo) return m as Mesa
  const capturadas = Object.fromEntries(Object.entries(m.capturadas).map(([l, tipos]) => [l, (tipos as unknown as Tipo[]).map((t): Peca => ({ t, l: outro(l as Lado) }))]))
  const fim = m.fim && 'vencedor' in m.fim ? { ...m.fim, venceram: [m.fim.vencedor], perderam: [outro(m.fim.vencedor)] } : m.fim
  return { ...m, estilo: 'glinski', pos: { ...m.pos, ep: [], roques: [], estilo: 'glinski' }, capturadas, fim, aceitaram: [], desiste: null }
}

export const lugaresDe = (mesa: Mesa): [Lado, Lugar | null][] => tabuleiro(mesa.estilo).lados.map((l) => [l, mesa.lugares[l] ?? null])

export function ladoDe(mesa: Mesa | null, userId: string): Lado | null {
  return (mesa && lugaresDe(mesa).find(([, u]) => u?.userId === userId)?.[0]) || null
}

export function publica(mesa: Mesa): MesaPublica {
  const { vistas: _v, ...resto } = mesa
  const emJogo = mesa.fase === 'jogo'
  const lados = tabuleiro(mesa.estilo).lados
  const daVez = legais(mesa.pos)
  const alcance = Object.assign({}, ...lados.filter((l) => l !== mesa.pos.vez).map((vez) => legais({ ...mesa.pos, vez, ep: [] })), daVez) as Record<Casa, Casa[]>
  const xeques = emJogo ? lados.filter((l) => emXeque(mesa.pos, l)) : []
  return { ...resto, legais: emJogo ? daVez : {}, xeque: xeques.includes(mesa.pos.vez), xeques, alcance }
}

/** Quanto cada lado leva: vitoria 1, derrota 0, empate e quem ficou de fora 1/2; afogamento entre dois, 3/4 e 1/4. */
export function pontosDoFim(fim: Fim, lados: readonly Lado[]): Partial<Record<Lado, number>> {
  const pontos = (l: Lado) => {
    if (fim.tipo === 'encerrada') return 0
    if (fim.tipo === 'empate') return 0.5
    const [ganha, perde] = fim.tipo === 'afogamento' ? [0.75, 0.25] : [1, 0]
    return fim.venceram.includes(l) ? ganha! : fim.perderam.includes(l) ? perde! : 0.5
  }
  return Object.fromEntries(lados.map((l) => [l, pontos(l)]))
}

function pontuar(mesa: Mesa, fim: Fim): Record<string, number> {
  const placar = { ...mesa.placar }
  const pontos = pontosDoFim(fim, tabuleiro(mesa.estilo).lados)
  for (const [l, u] of lugaresDe(mesa)) if (u && pontos[l]! > 0) placar[u.userId] = (placar[u.userId] ?? 0) + pontos[l]!
  return placar
}

function acabar(mesa: Mesa, fim: Fim): Mesa {
  return { ...mesa, fase: 'fim', fim, placar: pontuar(mesa, fim), empate: null, aceitaram: [], desiste: null }
}

function vitoria(estilo: Estilo | undefined, tipo: Vitoria['tipo'], vencedor: Lado, perdedor: Lado, exposto = false): Vitoria {
  const t = tabuleiro(estilo)
  const time = (l: Lado) => t.lados.filter((x) => amigos(t, x, l))
  return { tipo, vencedor, venceram: time(vencedor), perderam: time(perdedor), ...(exposto ? { exposto: true as const } : {}) }
}

/**
 * O fim que a posicao traz, com a vez ja passada. So o lado da vez e julgado (regra do site): quem parece em mate
 * pode ser salvo antes de a vez chegar nele.
 */
export function desfecho(pos: Posicao): Vitoria | Extract<Fim, { tipo: 'empate' }> | null {
  const t = tabuleiro(pos.estilo)
  const vez = pos.vez
  // Com mais de dois, um lance pode abrir o rei de um terceiro para quem joga agora.
  if (t.lados.length > 2) {
    for (const l of inimigos(t, vez)) {
      const rei = reiDe(pos.tab, l)
      if (rei && atacada(pos.tab, rei, vez, pos.estilo)) return vitoria(pos.estilo, 'mate', vez, l, true)
    }
  }
  if (temLance(pos)) return null
  const i = t.lados.indexOf(vez)
  const ordem = [...t.lados.slice(i + 1), ...t.lados.slice(0, i)]
  const rei = reiDe(pos.tab, vez)
  // Dois dando xeque: vence quem jogaria primeiro.
  const algoz = rei ? ordem.find((l) => !amigos(t, l, vez) && atacada(pos.tab, rei, l, pos.estilo)) : undefined
  if (algoz) return vitoria(pos.estilo, 'mate', algoz, vez)
  return t.lados.length === 2 ? vitoria(pos.estilo, 'afogamento', outro(vez), vez) : { tipo: 'empate', motivo: 'afogamento' }
}

/** O juiz: cada acao de cada pessoa passa por aqui. */
export function aplicar(atual: Mesa | null, a: Acao, quem: Quem): Resultado {
  const mesa = atual ?? mesaVazia()
  const meu = ladoDe(mesa, quem.userId)
  const seq = mesa.seq + 1
  const t = tabuleiro(mesa.estilo)
  const vago = t.lados.find((l) => !mesa.lugares[l]) ?? null
  switch (a.acao) {
    case 'sentar': {
      if (mesa.fase === 'jogo') return { erro: 'a partida já começou' }
      if (meu) return { erro: 'você já está na mesa' }
      const lado = a.lado && t.lados.includes(a.lado) ? a.lado : vago
      if (!lado || mesa.lugares[lado]) return { erro: 'esse lugar já está ocupado' }
      return { mesa: { ...mesa, lugares: { ...mesa.lugares, [lado]: { userId: quem.userId, nome: quem.nome } }, seq }, eventos: [{ k: 'sentou', u: quem.userId, lado }] }
    }
    case 'levantar': {
      if (!meu) return { erro: 'você não está na mesa' }
      if (mesa.fase === 'jogo') return { erro: 'no meio da partida, desista em vez de levantar' }
      const lugares = { ...mesa.lugares, [meu]: null }
      // Bot nao joga sozinho: saindo a ultima pessoa, a mesa acaba.
      const gente = t.lados.some((l) => lugares[l] && !lugares[l]!.bot)
      const vazia = !gente
      return { mesa: vazia ? null : { ...mesa, lugares, seq }, eventos: [{ k: 'levantou', u: quem.userId }] }
    }
    case 'comecar': {
      if (mesa.fase === 'jogo') return { erro: 'a partida já começou' }
      if (!meu) return { erro: 'sente-se para começar' }
      if (vago) return { erro: t.lados.length === 2 ? 'faltam dois na mesa' : `este tabuleiro é para ${t.lados.length}: falta gente ou bot` }
      // Jogar de novo roda os lugares: a cada partida outro abre, e a dupla segue a mesma.
      const lugares = mesa.fase === 'fim' ? Object.fromEntries(t.lados.map((l) => [l, mesa.lugares[proximo(t, l)]])) : mesa.lugares
      const pos = comeco(mesa.estilo)
      return {
        mesa: { ...mesaVazia(mesa.estilo), fase: 'jogo', lugares, pos, vistas: { [chave(pos)]: 1 }, placar: mesa.placar, seq },
        eventos: [{ k: 'comecou' }],
      }
    }
    case 'estilo': {
      if (mesa.fase === 'jogo') return { erro: 'o estilo se escolhe antes de começar' }
      if (!meu) return { erro: 'sente-se para escolher o estilo' }
      if (!ehEstilo(a.estilo)) return { erro: 'esse estilo não existe' }
      if (a.estilo === mesa.estilo && mesa.fase === 'mesa') return { erro: 'já é esse o estilo' }
      const novos = tabuleiro(a.estilo).lados
      const lugares = Object.fromEntries(novos.map((l) => [l, mesa.lugares[l] ?? null])) as Mesa['lugares']
      const eventos: Evento[] = [{ k: 'estilo', u: quem.userId, estilo: a.estilo }]
      // Quem perdeu o lugar pega um vago, ou o de um bot. Sem nenhum, levanta.
      for (const [l, u] of lugaresDe(mesa)) {
        if (!u || novos.includes(l)) continue
        const cabe = u.bot ? undefined : (novos.find((n) => !lugares[n]) ?? novos.find((n) => lugares[n]!.bot))
        if (cabe) {
          if (lugares[cabe]) eventos.push({ k: 'levantou', u: lugares[cabe]!.userId })
          lugares[cabe] = u
        } else eventos.push({ k: 'levantou', u: u.userId })
      }
      return { mesa: { ...mesaVazia(a.estilo), lugares, placar: mesa.placar, seq }, eventos }
    }
    case 'mover': {
      if (mesa.fase !== 'jogo') return { erro: 'não há partida' }
      if (!meu) return { erro: 'você não está jogando' }
      if (mesa.pos.vez !== meu) return { erro: 'não é a sua vez' }
      if (typeof a.de !== 'string' || typeof a.para !== 'string') return { erro: 'lance inválido' }
      const lances = legais(mesa.pos)
      if (!Object.hasOwn(lances, a.de) || !lances[a.de]!.includes(a.para)) return { erro: 'esse lance não vale' }
      const peca = mesa.pos.tab[a.de]!
      const promove = peca.t === 'p' && ehUltima(a.para, peca.l, mesa.estilo) ? (a.promove && t.promocoes.includes(a.promove) ? a.promove : t.promocoes[0]!) : undefined
      const r = aplicarLance(mesa.pos, { de: a.de, para: a.para, promove })
      const zerou = peca.t === 'p' || !!r.capturou
      const k = chave(r.pos)
      const vistas = { ...mesa.vistas, [k]: (mesa.vistas[k] ?? 0) + 1 }
      const xeques = inimigos(t, meu).filter((l) => emXeque(r.pos, l))
      const xeque = xeques.length > 0
      const nota = `${r.roque ? 'roque ' : LETRA[peca.t]}${a.de}${r.capturou ? 'x' : '-'}${a.para}${promove ? '=' + LETRA[promove] : ''}${xeque ? '+' : ''}`
      const capturadas = r.capturou ? { ...mesa.capturadas, [meu]: [...(mesa.capturadas[meu] ?? []), r.capturou] } : mesa.capturadas
      let nova: Mesa = { ...mesa, pos: r.pos, semCaptura: zerou ? 0 : mesa.semCaptura + 1, vistas, lances: [...mesa.lances, nota], ultimo: { de: a.de, para: a.para }, capturadas, empate: null, aceitaram: [], desiste: null, seq }
      const eventos: Evento[] = [{ k: 'moveu', u: quem.userId, lado: meu, de: a.de, para: a.para, peca: peca.t, ...(r.capturou ? { capturou: r.capturou.t, capturouDe: r.capturou.l } : {}), ...(promove ? { promoveu: promove } : {}), ...(r.enPassant ? { enPassant: true as const } : {}), ...(r.roque ? { roque: { de: r.roque.torre, para: r.roque.pousa } } : {}), ...(xeque ? { xeque: true as const, xeques } : {}) }]
      const empate = semMaterial(r.pos.tab) ? 'material' : vistas[k]! >= 3 ? 'repeticao' : nova.semCaptura >= 50 * t.lados.length ? '50 lances' : null
      const fim: Fim | null = desfecho(r.pos) ?? (empate && { tipo: 'empate', motivo: empate })
      if (fim) {
        nova = acabar(nova, fim)
        eventos.push({ k: 'fim', fim })
      }
      return { mesa: nova, eventos }
    }
    case 'desistir': {
      if (mesa.fase !== 'jogo' || !meu) return { erro: 'você não está jogando' }
      const contra = inimigos(t, meu)
      const encerra = (de: Lado, vencedor: Lado): Resultado => {
        const fim = vitoria(mesa.estilo, 'desistencia', vencedor, de)
        return { mesa: { ...acabar(mesa, fim), seq }, eventos: [{ k: 'fim', fim }] }
      }
      if (t.lados.length === 2) return encerra(meu, contra[0]!)
      const d = mesa.desiste
      if (d && quemAceita(t, d) === meu) return encerra(d.de, d.vencedor)
      const vencedor = emDupla(t) ? contra[0]! : a.vencedor
      if (!vencedor || !contra.includes(vencedor)) return { erro: 'diga por quem você desiste' }
      if (d?.de === meu && d.vencedor === vencedor) return { erro: 'você já propôs desistir' }
      return { mesa: { ...mesa, desiste: { de: meu, vencedor }, seq }, eventos: [{ k: 'desiste', u: quem.userId, vencedor }] }
    }
    case 'empate': {
      if (mesa.fase !== 'jogo' || !meu) return { erro: 'você não está jogando' }
      if (mesa.empate === meu || mesa.aceitaram.includes(meu)) return { erro: mesa.empate === meu ? 'você já propôs empate' : 'você já aceitou o empate' }
      if (!mesa.empate) return { mesa: { ...mesa, empate: meu, aceitaram: [], seq }, eventos: [{ k: 'propos', u: quem.userId }] }
      const aceitaram = [...mesa.aceitaram, meu]
      if (aceitaram.length < t.lados.length - 1) return { mesa: { ...mesa, aceitaram, seq }, eventos: [] }
      const fim: Fim = { tipo: 'empate', motivo: 'acordo' }
      return { mesa: { ...acabar(mesa, fim), seq }, eventos: [{ k: 'fim', fim }] }
    }
    case 'recusar': {
      if (mesa.fase !== 'jogo' || !meu) return { erro: 'você não está jogando' }
      if (mesa.desiste && quemAceita(t, mesa.desiste) === meu) return { mesa: { ...mesa, desiste: null, seq }, eventos: [{ k: 'recusou', u: quem.userId }] }
      if (!mesa.empate || mesa.empate === meu) return { erro: 'não há empate proposto' }
      return { mesa: { ...mesa, empate: null, aceitaram: [], seq }, eventos: [{ k: 'recusou', u: quem.userId }] }
    }
    case 'bot': {
      if (mesa.fase === 'jogo') return { erro: 'a partida já começou' }
      if (!meu) return { erro: 'sente na mesa para chamar um bot' }
      const lado = a.lado && t.lados.includes(a.lado) ? a.lado : vago
      if (!lado || mesa.lugares[lado]) return { erro: t.lados.length === 2 ? 'o outro lugar já está ocupado' : 'esse lugar já está ocupado' }
      if (a.conta) {
        if (!quem.convidada) return { erro: 'o seu bot não está conectado: ligue ele no programa e tente de novo' }
        if (ladoDe(mesa, quem.convidada.userId)) return { erro: `${quem.convidada.nome} já está na mesa` }
        const dela: Lugar = { ...quem.convidada, bot: true }
        return { mesa: { ...mesa, lugares: { ...mesa.lugares, [lado]: dela }, seq }, eventos: [{ k: 'sentou', u: dela.userId, lado }] }
      }
      const sentados = lugaresDe(mesa).map(([, u]) => u?.nome)
      const livres = NOMES_BOT.filter((n) => !sentados.includes(n))
      const nome = a.qual === undefined ? livres[seq % livres.length]! : livres.find((n) => n === a.qual)
      if (!nome) return { erro: 'esse bot já está na mesa: escolha outro' }
      const bot: Lugar = { userId: `bot:${nome}`, nome, bot: true }
      return { mesa: { ...mesa, lugares: { ...mesa.lugares, [lado]: bot }, seq }, eventos: [{ k: 'sentou', u: bot.userId, lado }] }
    }
    case 'tirarBot': {
      if (mesa.fase === 'jogo') return { erro: 'no meio da partida, o bot fica' }
      if (!meu) return { erro: 'sente na mesa para mexer no bot' }
      const lado = a.lado ?? t.lados.find((l) => mesa.lugares[l]?.bot)
      const bot = lado && mesa.lugares[lado]
      if (!bot?.bot) return { erro: 'não há bot na mesa' }
      return { mesa: { ...mesa, lugares: { ...mesa.lugares, [lado!]: null }, seq }, eventos: [{ k: 'levantou', u: bot.userId }] }
    }
    case 'encerrar': {
      if (mesa.fase !== 'jogo') return { erro: 'não há partida' }
      if (!meu && !quem.naChamada) return { erro: 'entre na chamada para encerrar' }
      const fim: Fim = { tipo: 'encerrada' }
      return { mesa: { ...mesa, fase: 'fim', fim, empate: null, aceitaram: [], desiste: null, seq }, eventos: [{ k: 'encerrou', u: quem.userId }] }
    }
    default:
      return { erro: 'pedido inválido' }
  }
}

/**
 * Quem saiu da chamada perde o lugar, mas so fora de partida (no meio dela o
 * lugar fica, e quem esta na chamada pode encerrar). Devolve null se nada mudou.
 */
export function soQuemEsta(mesa: Mesa | null, naChamada: Set<string>): { mesa: Mesa | null; eventos: Evento[] } | null {
  if (!mesa || mesa.fase === 'jogo') return null
  const eventos: Evento[] = []
  const lugares = { ...mesa.lugares }
  const t = tabuleiro(mesa.estilo)
  for (const l of t.lados) {
    const u = lugares[l]
    if (u && !u.bot && !naChamada.has(u.userId)) {
      lugares[l] = null
      eventos.push({ k: 'levantou', u: u.userId })
    }
  }
  if (eventos.length === 0) return null
  const gente = t.lados.some((l) => lugares[l] && !lugares[l]!.bot)
  return { mesa: gente ? { ...mesa, lugares, seq: mesa.seq + 1 } : null, eventos }
}

// ---------------------------------------------------------------------------
// O bot

const VALOR: Record<Tipo, number> = { p: 1, c: 3, b: 3, t: 5, d: 9, r: 0 }

/** Quanto cada casa soma: o miolo do tabuleiro para as pecas, o caminho andado para o peao de cada lado. De 0 a 0,5. */
type Terreno = { miolo: Record<Casa, number>; adiante: Partial<Record<Lado, Record<Casa, number>>> }
const terrenos = new WeakMap<Tabuleiro, Terreno>()
function terreno(t: Tabuleiro): Terreno {
  let x = terrenos.get(t)
  if (x) return x
  const longe = Math.max(...t.casas.map((c) => Math.hypot(...t.centro[c]!)))
  x = { miolo: Object.fromEntries(t.casas.map((c) => [c, 0.2 * (1 - Math.hypot(...t.centro[c]!) / longe)])), adiante: {} }
  for (const l of t.lados) {
    const g = (t.giro[l]! * Math.PI) / 180
    const altura = (c: Casa) => t.centro[c]![0] * Math.sin(g) + t.centro[c]![1] * Math.cos(g)
    const alturas = t.casas.map(altura)
    const [baixo, cima] = [Math.min(...alturas), Math.max(...alturas)]
    x.adiante[l] = Object.fromEntries(t.casas.map((c) => [c, (0.5 * (altura(c) - baixo)) / (cima - baixo)]))
  }
  terrenos.set(t, x)
  return x
}
const valorEm = (x: Terreno, p: Peca, c: Casa) => VALOR[p.t] + (p.t === 'p' ? x.adiante[p.l]![c]! : p.t === 'r' ? 0 : x.miolo[c]!)

/** Material e posicao, do ponto de vista do time de `l`. Com tres, a forca dos outros dois conta pela metade. */
function avaliar(pos: Posicao, l: Lado): number {
  const t = tabuleiro(pos.estilo)
  const x = terreno(t)
  const contra = t.lados.length === 3 ? 0.5 : 1
  let s = 0
  for (const c in pos.tab) s += valorEm(x, pos.tab[c]!, c) * (amigos(t, pos.tab[c]!.l, l) ? 1 : -contra)
  return s
}

/**
 * O lance do bot: olha os proprios lances e a melhor resposta de quem joga
 * contra (dois meios lances). Pega o que esta solto, nao deixa peca
 * pendurada a toa, da mate em um quando ve, e prefere afogar a perder.
 * O `sorte` desempata, para o bot nao jogar sempre a mesma partida.
 */
export function lanceDoBot(mesa: Mesa, sorte: (n: number) => number): Lance | null {
  if (tabuleiro(mesa.estilo).lados.length > 2) return lanceEntreVarios(mesa, sorte)
  const pos = mesa.pos
  const eu = pos.vez
  const meus = legais(pos)
  const melhorPromocao = tabuleiro(pos.estilo).promocoes[0]!
  let melhor: { lance: Lance; nota: number } | null = null
  for (const de in meus) {
    for (const para of meus[de]!) {
      const promove = pos.tab[de]!.t === 'p' && ehUltima(para, eu, pos.estilo) ? melhorPromocao : undefined
      const depois = aplicarLance(pos, { de, para, promove }).pos
      const respostas = legais(depois)
      let nota: number
      if (Object.keys(respostas).length === 0) {
        nota = emXeque(depois) ? 1000 : 4
      } else {
        nota = Infinity
        for (const rde in respostas) {
          for (const rpara of respostas[rde]!) {
            const rpromove = depois.tab[rde]!.t === 'p' && ehUltima(rpara, outro(eu), pos.estilo) ? melhorPromocao : undefined
            const v = avaliar(aplicarLance(depois, { de: rde, para: rpara, promove: rpromove }).pos, eu)
            if (v < nota) nota = v
          }
        }
        // Repetir a posicao pela terceira vez empata: so quando o bot esta perdendo.
        if ((mesa.vistas[chave(depois)] ?? 0) >= 2) nota = Math.min(nota, 0) + (nota < -2 ? 2 : -2)
      }
      nota += sorte(1000) / 10_000
      if (!melhor || nota > melhor.nota) melhor = { lance: { de, para, ...(promove ? { promove } : {}) }, nota }
    }
  }
  return melhor?.lance ?? null
}

/**
 * Com tres ou quatro: a melhor conta depois do proprio lance, menos a pior tomada que alguem tem na mao. A peca
 * defendida so custa a diferenca da troca. Olhar todas as respostas de todos custaria segundos no tabuleiro de 217.
 */
function lanceEntreVarios(mesa: Mesa, sorte: (n: number) => number): Lance | null {
  const { pos } = mesa
  const t = tabuleiro(pos.estilo)
  const eu = pos.vez
  const x = terreno(t)
  const base = avaliar(pos, eu)
  const contra = t.lados.length === 3 ? 0.5 : 1
  const meus = legais(pos)
  let melhor: { lance: Lance; nota: number } | null = null
  for (const de in meus) {
    for (const para of meus[de]!) {
      const promove = pos.tab[de]!.t === 'p' && ehUltima(para, eu, pos.estilo) ? t.promocoes[0]! : undefined
      const r = aplicarLance(pos, { de, para, promove })
      const depois = r.pos
      const fim = desfecho(depois)
      let nota: number
      if (fim) nota = (pontosDoFim(fim, t.lados)[eu]! - 0.5) * 2000
      else {
        nota = base + valorEm(x, depois.tab[para]!, para) - valorEm(x, pos.tab[de]!, de) + (r.capturou ? VALOR[r.capturou.t] * contra : 0)
        let pior = 0
        for (const c in depois.tab) {
          const p = depois.tab[c]!
          if (p.l !== eu || p.t === 'r' || p.t === 'p') continue
          const quem = inimigos(t, eu).filter((l) => atacada(depois.tab, c, l, pos.estilo))
          if (!quem.length) continue
          const defendida = t.lados.some((l) => amigos(t, l, eu) && atacada(depois.tab, c, l, pos.estilo))
          const maisBarata = defendida ? Math.min(...quem.map((l) => menorAtacante(depois, c, l))) : 0
          pior = Math.max(pior, VALOR[p.t] - maisBarata)
        }
        nota -= pior
        if (inimigos(t, eu).some((l) => emXeque(depois, l))) nota += 0.15
        if ((mesa.vistas[chave(depois)] ?? 0) >= 2) nota -= 2
      }
      nota += sorte(1000) / 5000
      if (!melhor || nota > melhor.nota) melhor = { lance: { de, para, ...(promove ? { promove } : {}) }, nota }
    }
  }
  return melhor?.lance ?? null
}

/** O valor da peca mais barata de `l` que toma em `alvo`. */
function menorAtacante(pos: Posicao, alvo: Casa, l: Lado): number {
  let menor = Infinity
  for (const c in pos.tab) {
    const p = pos.tab[c]!
    if (p.l !== l || VALOR[p.t] >= menor) continue
    if (brutos({ ...pos, roques: [] }, c).includes(alvo)) menor = p.t === 'r' ? 100 : VALOR[p.t]
  }
  return menor === Infinity ? 0 : menor
}

/** Bot que e uma conta (a Fay), e nao um da casa. */
export const ehConta = (u: { userId: string; bot?: boolean } | null | undefined): boolean => u?.bot === true && !u.userId.startsWith('bot:')

/** Quem esta na vez, se for bot. */
export function botDaVez(mesa: Mesa | null): Lugar | null {
  if (!mesa || mesa.fase !== 'jogo') return null
  const u = mesa.lugares[mesa.pos.vez]
  return u?.bot ? u : null
}

/**
 * O que o bot faz agora, se fizer alguma coisa: responde a um empate que a
 * pessoa propos (aceita so se estiver 3 pontos atras) ou joga na vez dele.
 */
export function respostaDoBot(mesa: Mesa | null, sorte: (n: number) => number, pensa = lanceDoBot): { quem: Lugar; acao: Acao } | null {
  const proposta = respostaAProposta(mesa)
  if (proposta) return proposta
  const bot = botDaVez(mesa)
  if (!bot) return null
  const lance = pensa(mesa!, sorte)
  return lance ? { quem: bot, acao: { acao: 'mover', ...lance } } : null
}

/** So a parte do empate e da desistencia: vale antes do lance, para qualquer bot. */
export function respostaAProposta(mesa: Mesa | null): { quem: Lugar; acao: Acao } | null {
  if (!mesa || mesa.fase !== 'jogo') return null
  const t = tabuleiro(mesa.estilo)
  if (mesa.desiste) {
    // A pessoa decide pela mesa: o bot nao segura quem quer parar.
    const u = mesa.lugares[quemAceita(t, mesa.desiste)]
    if (u?.bot) return { quem: u, acao: { acao: 'desistir' } }
  }
  if (mesa.empate) {
    for (const [l, u] of lugaresDe(mesa)) {
      if (!u?.bot || l === mesa.empate || mesa.aceitaram.includes(l)) continue
      return { quem: u, acao: { acao: avaliar(mesa.pos, l) <= -3 ? 'empate' : 'recusar' } }
    }
  }
  return null
}
