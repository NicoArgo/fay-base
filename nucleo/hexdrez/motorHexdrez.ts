import { chave, aplicarLance, type Lance, type Posicao } from './hexdrez.ts'
import { tabuleiro, type Estilo, type Tabuleiro, type Tipo } from './tabuleiros.ts'

/**
 * Quem pensa os lances da Fay (22/12/2026) e, no Worker, os da Morgana e da Hecate (24/12/2026; `mestres.ts`). La o
 * limite e de posicoes, e nao de tempo: o relogio do Worker nao anda enquanto ele calcula. A FAY leva uma copia deste arquivo, do `hexdrez.ts` e
 * do `tabuleiros.ts`, e calcula no computador do dono. Mora aqui para o teste comparar com o juiz os lances legais de
 * cada tabuleiro (`test/motorHexdrez.test.ts`). O juiz continua sendo so um: o que sai daqui passa por ele.
 *
 * E uma busca comum de xadrez (alfa-beta que aprofunda ate acabar o tempo, com as tomadas vistas ate o fim). O tabuleiro
 * vira numeros porque copiar o objeto do juiz a cada lance custa uns 100 ms so para olhar dois meios lances no Gliński.
 * Com tres na mesa, supoe que os outros dois jogam contra ela; em dupla, soma o parceiro.
 */
const TIPOS: Tipo[] = ['p', 'c', 'b', 't', 'd', 'r']
const [PEAO, GATO, BISPO, TORRE, DAMA, REI] = [1, 2, 3, 4, 5, 6]
const VALE = [0, 100, 300, 320, 500, 900, 0]
const MATE = 100_000
/** Afogar vale 3/4 de ponto: bom para quem esta atras, pior que ganhar para quem esta na frente. */
const AFOGA = 400
const MAX_FUNDO = 40
const TAB = 1 << 18

type Mapa = {
  t: Tabuleiro
  n: number
  de: Map<string, number>
  retas: number[][][]
  diagonais: number[][][]
  saltos: number[][]
  /** Por lado. */
  anda: number[][][][]
  toma: number[][][]
  tomadores: number[][][]
  ultima: boolean[][]
  promove: number
  roques: { l: number; de: number; para: number; torre: number; pousa: number; livres: number[]; passa: number[] }[]
  inimigos: number[][]
  /** O valor de cada peca em cada casa: `peca * n + casa`. */
  valor: Int16Array
  sorteA: Int32Array
  sorteB: Int32Array
}
const mapas = new Map<Estilo, Mapa>()

function mapa(estilo: Estilo): Mapa {
  let m = mapas.get(estilo)
  if (m) return m
  const t = tabuleiro(estilo)
  const n = t.casas.length
  const de = new Map(t.casas.map((c, i) => [c, i]))
  const i = (c: string) => de.get(c)!
  const porCasa = <T>(f: (c: string) => T) => t.casas.map(f)
  const toma = t.lados.map((l) => porCasa((c) => t.toma[l]![c]!.map(i)))
  const longe = Math.max(...t.casas.map((c) => Math.hypot(...t.centro[c]!)))
  const valor = new Int16Array(4 * 8 * n)
  t.lados.forEach((l, k) => {
    const g = (t.giro[l]! * Math.PI) / 180
    const alturas = t.casas.map((c) => t.centro[c]![0] * Math.sin(g) + t.centro[c]![1] * Math.cos(g))
    const [baixo, cima] = [Math.min(...alturas), Math.max(...alturas)]
    t.casas.forEach((c, x) => {
      const miolo = 1 - Math.hypot(...t.centro[c]!) / longe
      const adiante = (alturas[x]! - baixo) / (cima - baixo)
      for (let p = PEAO; p <= REI; p++) {
        // O peao cresce perto do fim; as pecas gostam do miolo; o rei, do fundo.
        const casa = p === PEAO ? 90 * adiante ** 3 + 12 * miolo : p === REI ? -30 * adiante : (p === GATO ? 40 : p === BISPO ? 25 : 12) * miolo
        valor[(k * 8 + p) * n + x] = VALE[p]! + Math.round(casa)
      }
    })
  })
  const acaso = () => Int32Array.from({ length: 4 * 8 * n + n + 40 }, () => (Math.random() * 2 ** 32) | 0)
  m = {
    t, n, de,
    retas: porCasa((c) => t.retas[c]!.map((l) => l.map(i))),
    diagonais: porCasa((c) => t.diagonais[c]!.map((l) => l.map(i))),
    saltos: porCasa((c) => t.saltos[c]!.map(i)),
    anda: t.lados.map((l) => porCasa((c) => t.anda[l]![c]!.map((x) => x.map(i)))),
    toma,
    tomadores: t.lados.map((_, k) => t.casas.map((_c, alvo) => t.casas.flatMap((_d, x) => (toma[k]![x]!.includes(alvo) ? [x] : [])))),
    ultima: t.lados.map((l) => porCasa((c) => !!t.ultima[l]?.has(c))),
    promove: TIPOS.indexOf(t.promocoes[0]!) + 1,
    roques: t.roques.map((r) => ({ l: t.lados.indexOf(r.l), de: i(r.de), para: i(r.para), torre: i(r.torre), pousa: i(r.pousa), livres: r.livres.map(i), passa: r.passa.map(i) })),
    inimigos: t.lados.map((a) => t.lados.flatMap((b, k) => (t.time[a] !== t.time[b] ? [k] : []))),
    valor, sorteA: acaso(), sorteB: acaso(),
  }
  mapas.set(estilo, m)
  return m
}

type Ep = { casa: number; vitima: number; de: number }
/** `de | para << 8 | promove << 16 | roque + 1 << 20 | passagem << 24`. */
type L = number
const ROQUE = (l: L) => ((l >> 20) & 15) - 1

export type Pensado = { lance: Lance; fundo: number; nota: number; nos: number }

export class Motor {
  #m: Mapa
  #tab: Uint8Array
  #vez: number
  #ep: Ep[]
  #roques = 0
  #reis: number[]
  /** O que cada time soma, ja com sinal do ponto de vista de quem pensa. */
  #conta = 0
  #sinal: number[]
  #a = 0
  #b = 0
  #desfeitos: { l: L; peca: number; tomada: number; onde: number; ep: Ep[]; roques: number; conta: number; a: number; b: number; rei: number }[] = []
  #nos = 0
  #prazo = Infinity
  #teto = Infinity
  #parou = false
  #chaves = new Int32Array(TAB)
  #notas = new Int32Array(TAB)
  #lances = new Int32Array(TAB)
  /** `fundo << 2 | tipo` (1 exata, 2 no minimo, 3 no maximo). */
  #dados = new Int16Array(TAB)
  #historia: Int32Array
  #matadores = new Int32Array(2 * 128)

  constructor(pos: Posicao) {
    const m = (this.#m = mapa(pos.estilo ?? 'glinski'))
    const { lados, time } = m.t
    this.#tab = new Uint8Array(m.n)
    this.#vez = lados.indexOf(pos.vez)
    this.#reis = lados.map(() => -1)
    this.#sinal = lados.map((l) => (time[l] === time[pos.vez] ? 1 : lados.length === 3 ? -0.5 : -1))
    this.#historia = new Int32Array(m.n * m.n)
    for (const c in pos.tab) this.#por(m.de.get(c)!, lados.indexOf(pos.tab[c]!.l) * 8 + TIPOS.indexOf(pos.tab[c]!.t) + 1)
    this.#ep = pos.ep.map((e) => ({ casa: m.de.get(e.casa)!, vitima: m.de.get(e.vitima)!, de: lados.indexOf(e.de) }))
    m.t.roques.forEach((r, k) => { if (pos.roques?.includes(r.id)) this.#roques |= 1 << k })
  }

  #por(c: number, p: number) {
    const k = p * this.#m.n + c
    this.#tab[c] = p
    this.#conta += this.#m.valor[k]! * this.#sinal[p >> 3]!
    this.#a ^= this.#m.sorteA[k]!
    this.#b ^= this.#m.sorteB[k]!
    if ((p & 7) === REI) this.#reis[p >> 3] = c
  }
  #tirar(c: number) {
    const p = this.#tab[c]!
    const k = p * this.#m.n + c
    this.#tab[c] = 0
    this.#conta -= this.#m.valor[k]! * this.#sinal[p >> 3]!
    this.#a ^= this.#m.sorteA[k]!
    this.#b ^= this.#m.sorteB[k]!
    if ((p & 7) === REI) this.#reis[p >> 3] = -1
  }

  #atacada(alvo: number, por: number): boolean {
    const { saltos, retas, diagonais, tomadores } = this.#m
    const tab = this.#tab
    const base = por * 8
    for (const c of saltos[alvo]!) if (tab[c] === base + GATO) return true
    for (let q = 0; q < 2; q++) {
      const tipo = base + (q ? BISPO : TORRE)
      for (const linha of (q ? diagonais : retas)[alvo]!) {
        for (let i = 0; i < linha.length; i++) {
          const p = tab[linha[i]!]!
          if (!p) continue
          if (p === tipo || p === base + DAMA || (i === 0 && p === base + REI)) return true
          break
        }
      }
    }
    for (const c of tomadores[por]![alvo]!) if (tab[c] === base + PEAO) return true
    return false
  }
  #xeque(l: number): boolean {
    const rei = this.#reis[l]!
    if (rei < 0) return false
    for (const i of this.#m.inimigos[l]!) if (this.#atacada(rei, i)) return true
    return false
  }

  /** Lances sem olhar o proprio rei. `tomadas`: so o que toma ou promove. */
  #gerar(tomadas: boolean): L[] {
    const m = this.#m
    const tab = this.#tab
    const eu = this.#vez
    const contra = m.inimigos[eu]!
    const out: L[] = []
    const inimiga = (p: number) => contra.includes(p >> 3)
    const deslizar = (de: number, linhas: number[][], ate: number) => {
      for (const linha of linhas) {
        for (let i = 0; i < linha.length && i < ate; i++) {
          const p = tab[linha[i]!]!
          if (!p) { if (!tomadas) out.push(de | (linha[i]! << 8)); continue }
          if (inimiga(p)) out.push(de | (linha[i]! << 8))
          break
        }
      }
    }
    for (let de = 0; de < m.n; de++) {
      const p = tab[de]!
      if (!p || p >> 3 !== eu) continue
      switch (p & 7) {
        case TORRE: deslizar(de, m.retas[de]!, 99); break
        case BISPO: deslizar(de, m.diagonais[de]!, 99); break
        case DAMA: deslizar(de, m.retas[de]!, 99); deslizar(de, m.diagonais[de]!, 99); break
        case REI:
          deslizar(de, m.retas[de]!, 1)
          deslizar(de, m.diagonais[de]!, 1)
          if (tomadas || !this.#roques) break
          m.roques.forEach((r, k) => {
            if (!(this.#roques & (1 << k)) || r.de !== de || r.l !== eu || r.livres.some((c) => tab[c])) return
            if (!r.passa.some((c) => contra.some((i) => this.#atacada(c, i)))) out.push(de | (r.para << 8) | ((k + 1) << 20))
          })
          break
        case GATO:
          for (const c of m.saltos[de]!) if (tab[c] ? inimiga(tab[c]!) : !tomadas) out.push(de | (c << 8))
          break
        case PEAO: {
          const ultima = m.ultima[eu]!
          for (const linha of m.anda[eu]![de]!) {
            for (const c of linha) {
              if (tab[c]) break
              if (ultima[c]) out.push(de | (c << 8) | (m.promove << 16))
              else if (!tomadas) out.push(de | (c << 8))
            }
          }
          for (const c of m.toma[eu]![de]!) {
            if (tab[c] ? inimiga(tab[c]!) : false) out.push(de | (c << 8) | (ultima[c] ? m.promove << 16 : 0))
            else if (!tab[c] && this.#ep.some((e) => e.casa === c && contra.includes(e.de))) out.push(de | (c << 8) | (ultima[c] ? m.promove << 16 : 0) | (1 << 24))
          }
        }
      }
    }
    return out
  }

  #fazer(l: L) {
    const m = this.#m
    const de = l & 255
    const para = (l >> 8) & 255
    const peca = this.#tab[de]!
    let onde = para
    if (l >> 24) onde = this.#ep.find((e) => e.casa === para && m.inimigos[this.#vez]!.includes(e.de))!.vitima
    const tomada = this.#tab[onde]!
    this.#desfeitos.push({ l, peca, tomada, onde, ep: this.#ep, roques: this.#roques, conta: this.#conta, a: this.#a, b: this.#b, rei: tomada ? this.#reis[tomada >> 3]! : -1 })
    if (tomada) this.#tirar(onde)
    this.#tirar(de)
    this.#por(para, (l >> 16) & 15 ? (peca & 24) + ((l >> 16) & 15) : peca)
    const r = m.roques[ROQUE(l)]
    if (r) {
      const torre = this.#tab[r.torre]!
      this.#tirar(r.torre)
      this.#por(r.pousa, torre)
    }
    const vez = (this.#vez + 1) % m.t.lados.length
    let ep = this.#ep
    if (ep.length) ep = ep.filter((e) => e.de !== vez && this.#tab[e.vitima] === e.de * 8 + PEAO && !this.#tab[e.casa])
    if ((peca & 7) === PEAO) {
      const linha = m.anda[this.#vez]![de]!.find((x) => x.includes(para))
      const k = linha ? linha.indexOf(para) : 0
      if (k > 0) ep = [...ep, ...linha!.slice(0, k).map((casa) => ({ casa, vitima: para, de: this.#vez }))]
    }
    this.#ep = ep
    if (this.#roques) m.roques.forEach((x, k) => { if (x.de === de || x.torre === de || x.de === para || x.torre === para) this.#roques &= ~(1 << k) })
    this.#vez = vez
  }
  #desfazer() {
    const d = this.#desfeitos.pop()!
    const m = this.#m
    this.#vez = (this.#vez + m.t.lados.length - 1) % m.t.lados.length
    const r = m.roques[ROQUE(d.l)]
    if (r) { this.#tab[r.torre] = this.#tab[r.pousa]!; this.#tab[r.pousa] = 0 }
    this.#tab[(d.l >> 8) & 255] = 0
    this.#tab[d.l & 255] = d.peca
    if ((d.peca & 7) === REI) this.#reis[d.peca >> 3] = d.l & 255
    if (d.tomada) { this.#tab[d.onde] = d.tomada; this.#reis[d.tomada >> 3] = d.rei }
    this.#ep = d.ep
    this.#roques = d.roques
    this.#conta = d.conta
    this.#a = d.a
    this.#b = d.b
  }
  /** A posicao em dois numeros, para reconhecer a que ja foi olhada. */
  #chave(): [number, number] {
    const { n, sorteA, sorteB } = this.#m
    const base = 32 * n
    let [a, b] = [this.#a ^ sorteA[base + n + this.#vez]!, this.#b ^ sorteB[base + n + this.#vez]!]
    for (const e of this.#ep) { a ^= sorteA[base + e.casa]!; b ^= sorteB[base + e.casa]! }
    a ^= Math.imul(this.#roques, 0x9e3779b1)
    b ^= Math.imul(this.#roques, 0x85ebca6b)
    return [a, b]
  }

  /** Os lances legais, como o juiz os escreve. */
  legais(): Record<string, string[]> {
    const { casas } = this.#m.t
    const out: Record<string, string[]> = {}
    for (const l of this.#limpos(this.#gerar(false))) (out[casas[l & 255]!] ??= []).push(casas[(l >> 8) & 255]!)
    return out
  }
  #limpos(ls: L[]): L[] {
    const eu = this.#vez
    return ls.filter((l) => {
      this.#fazer(l)
      const ruim = this.#xeque(eu)
      this.#desfazer()
      return !ruim
    })
  }

  #ordenar(ls: L[], primeiro: L, altura: number): L[] {
    const n = this.#m.n
    const peso = (l: L) => {
      if (l === primeiro) return 1e9
      const tomada = this.#tab[(l >> 8) & 255]!
      if (tomada || l >> 24) return 1e7 + (tomada ? VALE[tomada & 7]! : 100) * 16 - VALE[this.#tab[l & 255]! & 7]!
      if ((l >> 16) & 15) return 9e6
      if (l === this.#matadores[altura * 2] || l === this.#matadores[altura * 2 + 1]) return 8e6
      return this.#historia[(l & 255) * n + ((l >> 8) & 255)]!
    }
    const pesos = new Map(ls.map((l) => [l, peso(l)]))
    return ls.sort((x, y) => pesos.get(y)! - pesos.get(x)!)
  }

  #acabou(): boolean {
    if (++this.#nos >= this.#teto || ((this.#nos & 1023) === 0 && performance.now() > this.#prazo)) this.#parou = true
    return this.#parou
  }
  /** Com mais de dois, um lance pode ter aberto o rei de um terceiro para quem joga agora: e vitoria na hora. */
  #reiSolto(altura: number): number | null {
    if (this.#sinal.length === 2) return null
    for (const i of this.#m.inimigos[this.#vez]!) {
      if (this.#reis[i]! >= 0 && this.#atacada(this.#reis[i]!, this.#vez)) return this.#fim(this.#vez, i, altura)
    }
    return null
  }
  #fim(vence: number, perde: number, altura: number): number {
    if (this.#sinal[vence]! > 0) return MATE - altura
    if (this.#sinal[perde]! > 0) return altura - MATE
    // Tres na mesa, e a partida acabou entre os outros dois: meio ponto.
    return -50
  }

  /** So as tomadas, ate a poeira baixar: sem isto ela para a conta no meio de uma troca. */
  #tomadas(alfa: number, beta: number, altura: number): number {
    if (this.#acabou()) return 0
    const solto = this.#reiSolto(altura)
    if (solto !== null) return solto
    const eu = this.#vez
    const maior = this.#sinal[eu]! > 0
    let melhor = this.#conta
    if (altura > 60) return melhor
    if (maior) { if (melhor >= beta) return melhor; if (melhor > alfa) alfa = melhor } else { if (melhor <= alfa) return melhor; if (melhor < beta) beta = melhor }
    for (const l of this.#ordenar(this.#gerar(true), 0, 0)) {
      this.#fazer(l)
      if (this.#xeque(eu)) { this.#desfazer(); continue }
      const v = this.#tomadas(alfa, beta, altura + 1)
      this.#desfazer()
      if (this.#parou) return 0
      if (maior) { if (v > melhor) melhor = v; if (v > alfa) alfa = v } else { if (v < melhor) melhor = v; if (v < beta) beta = v }
      if (alfa >= beta) break
    }
    return melhor
  }

  #buscar(fundo: number, alfa: number, beta: number, altura: number, vistas: string[]): number {
    if (this.#acabou()) return 0
    const solto = this.#reiSolto(altura)
    if (solto !== null) return solto
    const eu = this.#vez
    const emXeque = this.#xeque(eu)
    if (emXeque && altura < 40) fundo++
    if (fundo <= 0) return this.#tomadas(alfa, beta, altura)
    const [a, b] = this.#chave()
    const eco = a + ':' + b
    if (vistas.includes(eco)) return 0
    const k = a & (TAB - 1)
    const guardado = this.#chaves[k] === b && this.#dados[k] ? this.#dados[k]! : 0
    if (guardado && guardado >> 2 >= fundo) {
      const v = this.#notas[k]!
      const tipo = guardado & 3
      if (tipo === 1 || (tipo === 2 && v >= beta) || (tipo === 3 && v <= alfa)) return v
    }
    const maior = this.#sinal[eu]! > 0
    const [a0, b0] = [alfa, beta]
    let melhor = maior ? -Infinity : Infinity
    let qual = 0
    let feitos = 0
    vistas.push(eco)
    for (const l of this.#ordenar(this.#gerar(false), guardado ? this.#lances[k]! : 0, altura)) {
      const quieto = !this.#tab[(l >> 8) & 255] && !(l >> 16)
      this.#fazer(l)
      if (this.#xeque(eu)) { this.#desfazer(); continue }
      feitos++
      // Lance sossegado do fim da fila: olha mais raso, e so refaz inteiro se surpreender.
      const raso = quieto && !emXeque && fundo >= 3 && feitos > 6 ? (feitos > 20 ? 2 : 1) : 0
      let v: number
      if (feitos === 1) v = this.#buscar(fundo - 1, alfa, beta, altura + 1, vistas)
      else {
        const surpreende = (x: number) => (maior ? x > alfa : x < beta)
        const estreita = (f: number) => (maior ? this.#buscar(f, alfa, alfa + 1, altura + 1, vistas) : this.#buscar(f, beta - 1, beta, altura + 1, vistas))
        v = estreita(fundo - 1 - raso)
        if (raso && surpreende(v) && !this.#parou) v = estreita(fundo - 1)
        if (surpreende(v) && v > alfa && v < beta && !this.#parou) v = this.#buscar(fundo - 1, alfa, beta, altura + 1, vistas)
      }
      this.#desfazer()
      if (this.#parou) break
      if (maior ? v > melhor : v < melhor) { melhor = v; qual = l }
      if (maior) { if (v > alfa) alfa = v } else if (v < beta) beta = v
      if (alfa >= beta) {
        if (quieto) {
          this.#historia[(l & 255) * this.#m.n + ((l >> 8) & 255)]! += fundo * fundo
          if (this.#matadores[altura * 2] !== l) { this.#matadores[altura * 2 + 1] = this.#matadores[altura * 2]!; this.#matadores[altura * 2] = l }
        }
        break
      }
    }
    vistas.pop()
    if (this.#parou) return 0
    if (!feitos) {
      if (emXeque) {
        const n = this.#sinal.length
        for (let i = 1; i < n; i++) {
          const x = (eu + i) % n
          if (this.#m.inimigos[eu]!.includes(x) && this.#atacada(this.#reis[eu]!, x)) return this.#fim(x, eu, altura)
        }
      }
      return this.#sinal.length === 2 ? (maior ? -AFOGA : AFOGA) : 0
    }
    // Nota de mate depende da altura em que apareceu: guardada, mentiria em outro ramo.
    if (Math.abs(melhor) < MATE - 200) {
      this.#chaves[k] = b
      this.#notas[k] = Math.round(melhor)
      this.#lances[k] = qual
      this.#dados[k] = (Math.max(fundo, 0) << 2) | (melhor >= b0 ? 2 : melhor <= a0 ? 3 : 1)
    }
    return melhor
  }

  /** `vistas`: as posicoes que a partida ja teve, para nao cair em empate por repeticao sem querer. */
  pensar(pos: Posicao, vistas: Record<string, number>, ms: number, sorte: (n: number) => number, teto = Infinity): Pensado | null {
    this.#prazo = performance.now() + ms
    this.#teto = teto
    const { casas } = this.#m.t
    let raiz = this.#limpos(this.#gerar(false))
    if (!raiz.length) return null
    for (let i = raiz.length - 1; i > 0; i--) { const j = sorte(i + 1); [raiz[i], raiz[j]] = [raiz[j]!, raiz[i]!] }
    const escrito = (l: L): Lance => ({ de: casas[l & 255]!, para: casas[(l >> 8) & 255]!, ...((l >> 16) & 15 ? { promove: TIPOS[((l >> 16) & 15) - 1] as 'd' } : {}) })
    const repete = new Set(raiz.filter((l) => (vistas[chave(aplicarLance(pos, escrito(l)).pos)] ?? 0) >= 2))
    raiz = this.#ordenar(raiz, 0, 0)
    let resposta = { lance: escrito(raiz[0]!), fundo: 0, nota: 0, nos: 0 }
    if (raiz.length === 1) return resposta
    for (let fundo = 1; fundo <= MAX_FUNDO; fundo++) {
      let alfa = -Infinity
      let melhor: L | null = null
      for (const l of raiz) {
        let v = 0
        if (!repete.has(l)) {
          this.#fazer(l)
          v = alfa === -Infinity ? this.#buscar(fundo - 1, -Infinity, Infinity, 1, []) : this.#buscar(fundo - 1, alfa, alfa + 1, 1, [])
          if (v > alfa && alfa !== -Infinity && !this.#parou) v = this.#buscar(fundo - 1, alfa, Infinity, 1, [])
          this.#desfazer()
        }
        if (this.#parou) break
        if (v > alfa) { alfa = v; melhor = l }
      }
      // Fundo interrompido ainda serve: o primeiro da fila e o melhor do fundo anterior, e so um melhor que ele o troca.
      if (melhor !== null) {
        resposta = { lance: escrito(melhor), fundo, nota: alfa, nos: this.#nos }
        raiz = [melhor, ...raiz.filter((l) => l !== melhor)]
      }
      if (this.#parou || Math.abs(alfa) > MATE - 200) break
    }
    return resposta
  }
}

export const pensar = (pos: Posicao, vistas: Record<string, number>, ms: number, sorte = (n: number) => Math.floor(Math.random() * n), teto = Infinity): Pensado | null =>
  new Motor(pos).pensar(pos, vistas, ms, sorte, teto)

