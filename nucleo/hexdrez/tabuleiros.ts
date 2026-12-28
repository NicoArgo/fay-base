/**
 * Os tabuleiros do Hexdrez (pedido do dono, 22/12/2026): dez estilos do greenchess.net, em tabelas.
 *
 * Cada estilo diz as casas, as linhas que saem de cada uma, o que o peao faz, os roques, os lados e os times. O juiz
 * (`hexdrez.ts`) so percorre estas tabelas, e a tela importa este mesmo arquivo para desenhar: a geometria mora num
 * lugar so. Tudo aqui e puro e sem dependencia.
 *
 * As malhas:
 * - hexagonos em colunas (Gliński, McCooey, Mini, Shafran): (q, y), coluna e altura em meias casas;
 * - hexagonos em fileiras (Brusky, De Vasa, Hexagonal a Tres): (u, v), fileira e posicao em meias casas. E a mesma malha
 *   deitada, por isso as direcoes sao as mesmas;
 * - quadrados (Quatro Maos I e II): (x, y);
 * - tres meios tabuleiros dobrados (A Tres): lado, coluna e fileira, com a vizinhanca feita aresta por aresta.
 */

export type Lado = 'osso' | 'obsidiana' | 'rubi' | 'jade'
/** rei, dama, bispo, torre, cavalo (o gato), peao */
export type Tipo = 'r' | 'd' | 'b' | 't' | 'c' | 'p'
export type Peca = { t: Tipo; l: Lado }
export type Casa = string
export type Cor = 'escura' | 'cinza' | 'clara'
export type XY = readonly [number, number]
export type Estilo =
  | 'glinski' | 'mccooey' | 'mini' | 'shafran' | 'brusky' | 'de-vasa'
  | 'a-tres' | 'hexagonal-a-tres' | 'quatro-maos' | 'quatro-maos-ii'
export type Malha = 'colunas' | 'fileiras' | 'quadrada' | 'dobrada'

/** O rei vai de `de` a `para`, a torre de `torre` a `pousa`; `livres` precisam estar vazias e `passa` sem ataque. */
export type Roque = { id: string; l: Lado; de: Casa; para: Casa; torre: Casa; pousa: Casa; livres: Casa[]; passa: Casa[] }

export type Tabuleiro = {
  estilo: Estilo
  malha: Malha
  /** Na ordem da vez. */
  lados: Lado[]
  /** O time de cada lado. Todos contra todos: um time por lado. */
  time: Partial<Record<Lado, number>>
  casas: Casa[]
  cor: Record<Casa, Cor>
  /** O centro e o contorno de cada casa, com o y para cima e o meio do tabuleiro em (0, 0). */
  centro: Record<Casa, XY>
  contorno: Record<Casa, XY[]>
  /** Do centro ate a borda mais perto, na mesma unidade: da o tamanho das pecas. */
  folga: number
  /** Quantos graus girar (sentido anti-horario) para o lado ficar embaixo. */
  giro: Partial<Record<Lado, number>>
  /** As linhas que saem de cada casa, na ordem em que a peca as percorre. */
  retas: Record<Casa, Casa[][]>
  diagonais: Record<Casa, Casa[][]>
  saltos: Record<Casa, Casa[]>
  /** Cada direcao do peao com as casas que ele pode andar dali, e as casas onde ele toma. */
  anda: Partial<Record<Lado, Record<Casa, Casa[][]>>>
  toma: Partial<Record<Lado, Record<Casa, Casa[]>>>
  ultima: Partial<Record<Lado, Set<Casa>>>
  inicio: Record<Casa, Peca>
  promocoes: Exclude<Tipo, 'r' | 'p'>[]
  roques: Roque[]
}

const RAIZ3 = Math.sqrt(3)
const HEX = {
  retas: [[0, 2], [1, 1], [1, -1], [0, -2], [-1, -1], [-1, 1]],
  diagonais: [[1, 3], [2, 0], [1, -3], [-1, -3], [-2, 0], [-1, 3]],
  saltos: [[1, 5], [-1, 5], [1, -5], [-1, -5], [2, 4], [-2, 4], [2, -4], [-2, -4], [3, 1], [-3, 1], [3, -1], [-3, -1]],
} satisfies Record<string, XY[]>
const QUADRO = {
  retas: [[0, 1], [1, 0], [0, -1], [-1, 0]],
  diagonais: [[1, 1], [1, -1], [-1, -1], [-1, 1]],
  saltos: [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]],
} satisfies Record<string, XY[]>

export const LADOS: readonly Lado[] = ['osso', 'obsidiana', 'rubi', 'jade']
const TODAS: Tabuleiro['promocoes'] = ['d', 't', 'b', 'c']
const resto = (n: number, m: number) => ((n % m) + m) % m

type Peao = {
  anda: XY[]
  toma: XY[]
  /** Quantas casas ele pode andar dali (1 fora do inicio). */
  passos: (p: XY) => number
  ultima: (p: XY) => boolean
}
type Receita = {
  estilo: Estilo
  malha: 'colunas' | 'fileiras' | 'quadrada'
  pontos: XY[]
  nome: (p: XY) => Casa
  pecas: [Lado, Tipo, XY[]][]
  peoes: Partial<Record<Lado, Peao>>
  time?: number[]
  giro: number[]
  promocoes?: Tabuleiro['promocoes']
  /** Por distancia entre o rei e a torre: quanto cada um anda (rei, torre). */
  roques?: Record<number, XY[]>
}

const chaveDe = (p: XY) => `${p[0]},${p[1]}`
const soma = (p: XY, d: XY, k = 1): XY => [p[0] + d[0] * k, p[1] + d[1] * k]

/** Os tabuleiros de malha regular: toda linha e um vetor repetido. */
function montar(r: Receita): Tabuleiro {
  const casaEm = new Map(r.pontos.map((p) => [chaveDe(p), r.nome(p)]))
  const em = (p: XY) => casaEm.get(chaveDe(p)) ?? null
  const dirs = r.malha === 'quadrada' ? QUADRO : HEX
  const linha = (p: XY, d: XY, ate = Infinity): Casa[] => {
    const out: Casa[] = []
    for (let k = 1; k <= ate; k++) {
      const c = em(soma(p, d, k))
      if (!c) break
      out.push(c)
    }
    return out
  }
  const xy = ([a, b]: XY): XY => (r.malha === 'colunas' ? [a * 1.5, (b * RAIZ3) / 2] : r.malha === 'fileiras' ? [(b * RAIZ3) / 2, a * 1.5] : [a, b])
  // Os cantos da casa, a partir do centro: hexagono de lado reto em cima, de ponta em cima, ou quadrado.
  const cantos: XY[] =
    r.malha === 'quadrada'
      ? [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]
      : Array.from({ length: 6 }, (_, i): XY => {
          const g = ((i * 60 + (r.malha === 'fileiras' ? 30 : 0)) * Math.PI) / 180
          return [Math.cos(g), Math.sin(g)]
        })
  const brutos = r.pontos.map(xy)
  const meio = [0, 1].map((i) => (Math.min(...brutos.map((p) => p[i]!)) + Math.max(...brutos.map((p) => p[i]!))) / 2)
  const lados = LADOS.slice(0, r.giro.length)
  const t: Tabuleiro = {
    estilo: r.estilo, malha: r.malha, lados, casas: [], cor: {}, centro: {}, contorno: {}, folga: r.malha === 'quadrada' ? 0.5 : RAIZ3 / 2,
    time: {}, giro: {}, retas: {}, diagonais: {}, saltos: {}, anda: {}, toma: {}, ultima: {}, inicio: {}, promocoes: r.promocoes ?? TODAS, roques: [],
  }
  lados.forEach((l, i) => {
    t.time[l] = r.time?.[i] ?? i
    t.giro[l] = r.giro[i]!
    t.anda[l] = {}
    t.toma[l] = {}
    t.ultima[l] = new Set()
  })
  r.pontos.forEach((p, i) => {
    const c = em(p)!
    const o: XY = [brutos[i]![0] - meio[0]!, brutos[i]![1] - meio[1]!]
    t.casas.push(c)
    t.cor[c] = r.malha === 'quadrada' ? (resto(p[0] + p[1], 2) ? 'clara' : 'escura') : (['cinza', 'clara', 'escura'] as const)[resto(p[1], 3)]!
    t.centro[c] = o
    t.contorno[c] = cantos.map((k) => soma(o, k))
    t.retas[c] = dirs.retas.map((d) => linha(p, d)).filter((l) => l.length)
    t.diagonais[c] = dirs.diagonais.map((d) => linha(p, d)).filter((l) => l.length)
    t.saltos[c] = dirs.saltos.flatMap((d) => linha(p, d, 1))
    for (const l of lados) {
      const peao = r.peoes[l]!
      t.anda[l]![c] = peao.anda.map((d) => linha(p, d, peao.passos(p))).filter((x) => x.length)
      t.toma[l]![c] = peao.toma.flatMap((d) => linha(p, d, 1))
      if (peao.ultima(p)) t.ultima[l]!.add(c)
    }
  })
  for (const [l, tipo, onde] of r.pecas) for (const p of onde) t.inicio[em(p)!] = { t: tipo, l }
  if (r.roques) for (const l of lados) t.roques.push(...roquesDe(t, l, r.roques))
  return t
}

function roquesDe(t: Tabuleiro, l: Lado, medidas: Record<number, XY[]>): Roque[] {
  const rei = t.casas.find((c) => t.inicio[c]?.l === l && t.inicio[c]!.t === 'r')!
  const out: Roque[] = []
  for (const linha of t.retas[rei]!) {
    const d = linha.findIndex((c) => t.inicio[c]?.l === l && t.inicio[c]!.t === 't')
    // So a torre da mesma base: nos de varios lados, a reta do rei pode achar outra torre longe.
    if (d < 0) continue
    for (const [anda, torre] of medidas[d + 1] ?? []) {
      const para = linha[anda - 1]!
      out.push({ id: `${rei}${para}`, l, de: rei, para, torre: linha[d]!, pousa: linha[d - torre]!, livres: linha.slice(0, d), passa: [rei, ...linha.slice(0, anda)] })
    }
  }
  return out
}

const LETRAS = 'abcdefghiklmnopqr'
const faixa = (a: number, b: number, passo = 1) => Array.from({ length: Math.floor((b - a) / passo) + 1 }, (_, i) => a + i * passo)

/** Hexagonos em colunas: `teto(q)` e a altura maxima; o chao e o simetrico. Os nomes contam de baixo, como em Gliński. */
function emColunas(raio: number, teto: (q: number) => number) {
  const pontos = faixa(-raio, raio).flatMap((q) => faixa(-teto(q), teto(q), 2).map((y): XY => [q, y]))
  const nome = ([q, y]: XY) => `${LETRAS[q + raio]}${(y + teto(q)) / 2 + 1}`
  return { malha: 'colunas' as const, pontos, nome, giro: [0, 180] }
}

/** O peao que anda reto pela coluna (Gliński, McCooey, Mini e Shafran). */
function peoesRetos(teto: (q: number) => number, alturaDaToma: 1 | 3, passos: (q: number, y: number) => number): Receita['peoes'] {
  const de = (f: 1 | -1): Peao => ({
    anda: [[0, 2 * f]],
    toma: [[-1, alturaDaToma * f], [1, alturaDaToma * f]],
    passos: ([q, y]) => passos(q, y * f),
    ultima: ([q, y]) => y * f === teto(q),
  })
  return { osso: de(1), obsidiana: de(-1) }
}

/** O exercito do Osso e o mesmo de cabeca para baixo. `espelha` troca tambem esquerda e direita. */
function doisLados(osso: [Tipo, XY[]][], espelha: boolean): Receita['pecas'] {
  return [
    ...osso.map(([t, p]): Receita['pecas'][number] => ['osso', t, p]),
    ...osso.map(([t, p]): Receita['pecas'][number] => ['obsidiana', t, p.map(([a, b]): XY => [espelha ? -a : a, -b])]),
  ]
}

const hex5 = (q: number) => 10 - Math.abs(q)

function glinski(): Tabuleiro {
  const peoes = faixa(-4, 4).map((q): XY => [q, -2 - Math.abs(q)])
  return montar({
    estilo: 'glinski', ...emColunas(5, hex5),
    pecas: doisLados([['r', [[1, -9]]], ['d', [[-1, -9]]], ['b', [[0, -10], [0, -8], [0, -6]]], ['c', [[-2, -8], [2, -8]]], ['t', [[-3, -7], [3, -7]]], ['p', peoes]], false),
    // O passo duplo vale em qualquer casa inicial de peao, mesmo na de outro.
    peoes: peoesRetos(hex5, 1, (q, y) => (Math.abs(q) <= 4 && y === -2 - Math.abs(q) ? 2 : 1)),
  })
}

function mccooey(): Tabuleiro {
  return montar({
    estilo: 'mccooey', ...emColunas(5, hex5),
    pecas: doisLados([['r', [[1, -9]]], ['d', [[-1, -9]]], ['b', [[0, -10], [0, -8], [0, -6]]], ['c', [[-1, -7], [1, -7]]], ['t', [[-2, -8], [2, -8]]], ['p', faixa(-3, 3).map((q): XY => [q, -4 - Math.abs(q)])]], false),
    // O peao do meio nao tem passo duplo.
    peoes: peoesRetos(hex5, 3, (q, y) => (q !== 0 && Math.abs(q) <= 3 && y === -4 - Math.abs(q) ? 2 : 1)),
  })
}

function mini(): Tabuleiro {
  const teto = (q: number) => 6 - Math.abs(q)
  return montar({
    estilo: 'mini', ...emColunas(3, teto),
    // Cada torre olha para o gato do outro lado: o exercito gira, sem espelhar.
    pecas: doisLados([['r', [[0, -4]]], ['b', [[0, -6]]], ['c', [[-1, -5]]], ['t', [[1, -5]]], ['p', faixa(-2, 2).map((q): XY => [q, -2 - Math.abs(q)])]], true),
    peoes: peoesRetos(teto, 3, () => 1),
    promocoes: ['t', 'b', 'c'],
  })
}

function shafran(): Tabuleiro {
  const teto = (q: number) => 9 - Math.abs(q)
  return montar({
    estilo: 'shafran', ...emColunas(4, teto),
    pecas: doisLados([['r', [[0, -9]]], ['d', [[-1, -8]]], ['b', [[-2, -7], [1, -8], [3, -6]]], ['c', [[-3, -6], [2, -7]]], ['t', [[-4, -5], [4, -5]]], ['p', faixa(-4, 4).map((q): XY => [q, -7 + Math.abs(q)])]], true),
    // Do inicio, o peao vai ate o meio do tabuleiro: tres casas no centro, uma na ponta.
    peoes: peoesRetos(teto, 3, (q, y) => (y === -7 + Math.abs(q) ? [3, 3, 2, 2, 1][Math.abs(q)]! : 1)),
    roques: { 4: [[2, 3], [3, 2]] },
  })
}

/** Hexagonos em fileiras: `de(u)` e `ate(u)` sao as pontas de cada fileira. */
function emFileiras(alturas: number, de: (u: number) => number, ate: (u: number) => number) {
  const pontos = faixa(0, alturas - 1).flatMap((u) => faixa(de(u), ate(u), 2).map((v): XY => [u, v]))
  const nome = ([u, v]: XY) => `${LETRAS[(v - de(u)) / 2]}${u + 1}`
  return { malha: 'fileiras' as const, pontos, nome }
}
/** O peao que anda para as duas casas da frente e toma nas duas diagonais. */
const peaoDuplo = (anda: XY[], toma: XY[], inicio: (p: XY) => boolean, ultima: (p: XY) => boolean): Peao => ({ anda, toma, passos: (p) => (inicio(p) ? 2 : 1), ultima })
/** Nove casas de base: torre, gato, bispo, dama, bispo, rei, bispo, gato, torre. */
const BASE_NOVE: [Tipo, number[]][] = [['t', [0, 8]], ['c', [1, 7]], ['b', [2, 4, 6]], ['d', [3]], ['r', [5]]]
const ROQUE_NOVE: Receita['roques'] = { 3: [[2, 2]], 5: [[3, 3]] }

function brusky(): Tabuleiro {
  const de = (u: number) => (u < 4 ? -7 - u : -15 + u)
  const ate = (u: number) => (u < 4 ? 9 + u : 15 - u)
  return montar({
    estilo: 'brusky', ...emFileiras(8, de, ate), giro: [0, 180],
    pecas: [
      ...BASE_NOVE.map(([t, n]): Receita['pecas'][number] => ['osso', t, n.map((i): XY => [0, -7 + 2 * i])]),
      ['osso', 'p', faixa(0, 9).map((i): XY => [1, -8 + 2 * i])],
      ...BASE_NOVE.map(([t, n]): Receita['pecas'][number] => ['obsidiana', t, n.map((i): XY => [7, 8 - 2 * i])]),
      ['obsidiana', 'p', faixa(0, 9).map((i): XY => [6, 9 - 2 * i])],
    ],
    peoes: {
      osso: peaoDuplo([[1, -1], [1, 1]], [[1, -3], [1, 3]], (p) => p[0] === 1, (p) => p[0] === 7),
      obsidiana: peaoDuplo([[-1, -1], [-1, 1]], [[-1, -3], [-1, 3]], (p) => p[0] === 6, (p) => p[0] === 0),
    },
    roques: ROQUE_NOVE,
  })
}

function deVasa(): Tabuleiro {
  return montar({
    estilo: 'de-vasa', ...emFileiras(9, (u) => -4 - u, (u) => 12 - u), giro: [0, 180],
    pecas: [
      ...BASE_NOVE.map(([t, n]): Receita['pecas'][number] => ['osso', t, n.map((i): XY => [0, -4 + 2 * i])]),
      ['osso', 'p', faixa(0, 8).map((i): XY => [2, -6 + 2 * i])],
      ...BASE_NOVE.map(([t, n]): Receita['pecas'][number] => ['obsidiana', t, n.map((i): XY => [8, 4 - 2 * i])]),
      ['obsidiana', 'p', faixa(0, 8).map((i): XY => [6, 6 - 2 * i])],
    ],
    peoes: {
      osso: peaoDuplo([[1, -1], [1, 1]], [[1, -3], [1, 3]], (p) => p[0] === 2, (p) => p[0] === 8),
      obsidiana: peaoDuplo([[-1, -1], [-1, 1]], [[-1, -3], [-1, 3]], (p) => p[0] === 6, (p) => p[0] === 0),
    },
    roques: ROQUE_NOVE,
  })
}

/** Three Hexagonal: um hexagono de 217 casas e tres exercitos em lados alternados. */
function hexagonalATres(): Tabuleiro {
  const ponta = (u: number) => 16 - Math.abs(u - 8)
  // A fileira `f` de cada exercito, a partir da base, e a casa `i` nela, da esquerda de quem senta ali.
  const lugar: ((f: number, i: number) => XY)[] = [
    (f, i) => [f, -8 - f + 2 * i],
    (f, i) => [8 - f + i, 16 - f - i],
    (f, i) => [16 - i, -8 + 2 * f - i],
  ]
  const lados = LADOS.slice(0, 3)
  const inicio = (n: number) => new Set([...faixa(0, 9).map((i) => chaveDe(lugar[n]!(1, i))), ...faixa(1, 9).map((i) => chaveDe(lugar[n]!(2, i)))])
  const inicios = [0, 1, 2].map(inicio)
  return montar({
    estilo: 'hexagonal-a-tres', ...emFileiras(17, (u) => -ponta(u), ponta), giro: [0, -120, 120],
    pecas: lados.flatMap((l, n): Receita['pecas'] => [
      ...BASE_NOVE.map(([t, casas]): Receita['pecas'][number] => [l, t, casas.map((i) => lugar[n]!(0, i))]),
      [l, 'p', [...inicios[n]!].map((c) => c.split(',').map(Number) as unknown as XY)],
    ]),
    peoes: {
      osso: peaoDuplo([[1, -1], [1, 1]], [[1, -3], [1, 3]], (p) => inicios[0]!.has(chaveDe(p)), (p) => p[0] === 16),
      obsidiana: peaoDuplo([[0, -2], [-1, -1]], [[1, -3], [-2, 0]], (p) => inicios[1]!.has(chaveDe(p)), ([u, v]) => u <= 8 && v === -8 - u),
      rubi: peaoDuplo([[-1, 1], [0, 2]], [[-2, 0], [1, 3]], (p) => inicios[2]!.has(chaveDe(p)), ([u, v]) => u <= 8 && v === 8 + u),
    },
    roques: ROQUE_NOVE,
  })
}

/** Four-Handed: cruz de 14 por 14 sem os cantos de 3 por 3. Na I a dupla senta frente a frente; na II, lado a lado. */
function quatroMaos(segundo: boolean): Tabuleiro {
  const pontos = faixa(0, 13).flatMap((x) => faixa(0, 13).map((y): XY => [x, y])).filter(([x, y]) => (x > 2 && x < 11) || (y > 2 && y < 11))
  const base: [Tipo, number[]][] = [['t', [0, 7]], ['c', [1, 6]], ['b', [2, 5]], ['d', [3]], ['r', [4]], ['p', faixa(0, 7)]]
  // Embaixo, direita, em cima, esquerda: a casa `i` da base, contada da esquerda de quem senta ali.
  const cadeira = {
    baixo: { em: (f: number, i: number): XY => [3 + i, f], frente: [0, 1] as XY, giro: 0, fim: (p: XY) => p[1] === 13 },
    direita: { em: (f: number, i: number): XY => [13 - f, 3 + i], frente: [-1, 0] as XY, giro: -90, fim: (p: XY) => p[0] === 0 },
    cima: { em: (f: number, i: number): XY => [10 - i, 13 - f], frente: [0, -1] as XY, giro: 180, fim: (p: XY) => p[1] === 0 },
    esquerda: { em: (f: number, i: number): XY => [f, 10 - i], frente: [1, 0] as XY, giro: 90, fim: (p: XY) => p[0] === 13 },
  }
  // Na direita e na esquerda a dama troca de casa com o rei, como no site: toda dama fica na casa da mesma cor.
  const ordem = segundo ? (['baixo', 'cima', 'direita', 'esquerda'] as const) : (['baixo', 'direita', 'cima', 'esquerda'] as const)
  const trocada = (o: string) => o === 'direita' || o === 'esquerda'
  const peoes: Receita['peoes'] = {}
  ordem.forEach((o, n) => {
    const { em, frente: f, fim } = cadeira[o]
    const inicio = new Set(faixa(0, 7).map((i) => chaveDe(em(1, i))))
    const deLado: XY = [f[1], f[0]]
    peoes[LADOS[n]!] = peaoDuplo([f], [soma(f, deLado), soma(f, deLado, -1)], (p) => inicio.has(chaveDe(p)), fim)
  })
  return montar({
    estilo: segundo ? 'quatro-maos-ii' : 'quatro-maos', malha: 'quadrada', pontos,
    nome: ([x, y]) => `${LETRAS[x]}${y + 1}`,
    time: [0, 1, 0, 1], giro: ordem.map((o) => cadeira[o].giro),
    pecas: ordem.flatMap((o, n) =>
      base.map(([t, casas]): Receita['pecas'][number] => {
        const troca = trocada(o) && (t === 'd' || t === 'r')
        return [LADOS[n]!, t, casas.map((i) => cadeira[o].em(t === 'p' ? 1 : 0, troca ? 7 - i : i))]
      }),
    ),
    peoes,
    roques: { 3: [[2, 2]], 4: [[2, 3]] },
  })
}

/**
 * Three-Player: tres meios tabuleiros de 4 por 8 dobrados num hexagono. No meio encontram-se seis casas, e ali nao ha
 * vetor que sirva: a vizinhanca vai aresta por aresta. A torre sai pelo lado oposto ao que entrou; o bispo, pelo canto
 * oposto, e no centro o canto da em duas casas da mesma cor (ele escolhe).
 *
 * Cada casa e (lado, coluna 0 a 7 da esquerda do dono, fileira 0 a 3 a partir da base). As arestas, no sentido
 * anti-horario: 0 = tras (a base), 1 = direita, 2 = frente, 3 = esquerda. O canto k fica entre as arestas k e k + 1.
 */
function aTres(): Tabuleiro {
  type C = { n: number; c: number; f: number }
  type Aresta = { casa: C; lado: number }
  const nome = ({ n, c, f }: C) => `${'abcdefghijklmnopqrstuvwx'[n * 8 + c]}${f + 1}`
  const cruzar = ({ n, c, f }: C, a: number): Aresta | null => {
    if (a === 0) return f > 0 ? { casa: { n, c, f: f - 1 }, lado: 2 } : null
    if (a === 1) return c < 7 ? { casa: { n, c: c + 1, f }, lado: 3 } : null
    if (a === 3) return c > 0 ? { casa: { n, c: c - 1, f }, lado: 1 } : null
    if (f < 3) return { casa: { n, c, f: f + 1 }, lado: 0 }
    // A fileira do meio encosta em outro dono: a metade direita no seguinte, a esquerda no anterior.
    return { casa: { n: resto(n + (c >= 4 ? 1 : -1), 3), c: 7 - c, f: 3 }, lado: 2 }
  }
  const reta = (o: C, a: number): C[] => {
    const out: C[] = []
    for (let x = cruzar(o, a); x; x = cruzar(x.casa, resto(x.lado + 2, 4))) out.push(x.casa)
    return out
  }
  /** As casas do outro lado do canto `k`, e por que canto se entra nelas. Fora do centro, as duas voltas dao na mesma. */
  const noCanto = (o: C, k: number): Aresta[] => {
    const out: Aresta[] = []
    const junta = (x: Aresta | null) => {
      if (x && !out.some((y) => nome(y.casa) === nome(x.casa))) out.push(x)
    }
    const a = cruzar(o, k)
    const aa = a && cruzar(a.casa, resto(a.lado - 1, 4))
    junta(aa && { casa: aa.casa, lado: resto(aa.lado - 1, 4) })
    const b = cruzar(o, resto(k + 1, 4))
    const bb = b && cruzar(b.casa, resto(b.lado + 1, 4))
    junta(bb && { casa: bb.casa, lado: bb.lado })
    return out
  }
  const diagonal = (o: C, k: number): C[][] => {
    const daqui = noCanto(o, k)
    return daqui.flatMap(({ casa, lado }) => {
      const segue = diagonal(casa, resto(lado + 2, 4))
      return segue.length ? segue.map((l) => [casa, ...l]) : [[casa]]
    })
  }
  const salto = (o: C): C[] => {
    const out: C[] = []
    for (let a = 0; a < 4; a++) {
      const um = cruzar(o, a)
      if (!um) continue
      const vira = (x: Aresta, passos: number) => {
        for (const g of [1, 3]) {
          const l = reta(x.casa, resto(x.lado + g, 4))
          if (l[passos - 1]) out.push(l[passos - 1]!)
        }
      }
      vira(um, 2)
      const dois = cruzar(um.casa, resto(um.lado + 2, 4))
      if (dois) vira(dois, 1)
    }
    return out
  }

  const lados = LADOS.slice(0, 3)
  const t: Tabuleiro = {
    estilo: 'a-tres', malha: 'dobrada', lados, time: { osso: 0, obsidiana: 1, rubi: 2 }, giro: { osso: 0, obsidiana: -120, rubi: 120 },
    casas: [], cor: {}, centro: {}, contorno: {}, folga: 0.5, retas: {}, diagonais: {}, saltos: {}, anda: {}, toma: {}, ultima: {}, inicio: {}, promocoes: TODAS, roques: [],
  }
  const todas = [0, 1, 2].flatMap((n) => faixa(0, 7).flatMap((c) => faixa(0, 3).map((f): C => ({ n, c, f }))))
  const nomes = (l: C[]) => l.map(nome)
  for (const l of lados) {
    t.anda[l] = {}
    t.toma[l] = {}
    t.ultima[l] = new Set()
  }
  const base: Tipo[] = ['t', 'c', 'b', 'd', 'r', 'b', 'c', 't']
  for (const o of todas) {
    const c = nome(o)
    t.casas.push(c)
    t.cor[c] = resto(o.c + o.f, 2) ? 'clara' : 'escura'
    t.contorno[c] = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([dc, df]) => dobrar(o.n, o.c + dc!, o.f + df!))
    const [p, q, r, s] = t.contorno[c]!
    t.centro[c] = [(p![0] + q![0] + r![0] + s![0]) / 4, (p![1] + q![1] + r![1] + s![1]) / 4]
    t.retas[c] = [0, 1, 2, 3].map((a) => nomes(reta(o, a))).filter((l) => l.length)
    t.diagonais[c] = [0, 1, 2, 3].flatMap((k) => diagonal(o, k).map(nomes))
    t.saltos[c] = [...new Set(nomes(salto(o)))].filter((x) => x !== c)
    lados.forEach((l, n) => {
      // Em casa o peao vai para o centro; na terra dos outros, para a base deles.
      const frente = o.n === n ? 2 : 0
      t.anda[l]![c] = [nomes(reta(o, frente).slice(0, o.n === n && o.f === 1 ? 2 : 1))].filter((x) => x.length)
      t.toma[l]![c] = [...new Set([resto(frente - 1, 4), frente].flatMap((k) => nomes(noCanto(o, k).map((x) => x.casa))))]
      if (o.n !== n && o.f === 0) t.ultima[l]!.add(c)
    })
    if (o.f === 0) t.inicio[c] = { t: base[o.c]!, l: lados[o.n]! }
    if (o.f === 1) t.inicio[c] = { t: 'p', l: lados[o.n]! }
  }
  for (const l of lados) t.roques.push(...roquesDe(t, l, { 3: [[2, 2]], 4: [[2, 3]] }))
  return t
}

/** O canto (coluna 0 a 8, fileira 0 a 4) do meio tabuleiro `n`, dobrado no hexagono de 8 casas de base. */
function dobrar(n: number, c: number, f: number): XY {
  const alto = 4 * RAIZ3
  const direita = c >= 4
  const s = direita ? (c - 4) / 4 : (4 - c) / 4
  const v = 1 - f / 4
  // O quarto entre o centro, o meio da base, a ponta do hexagono e o meio do lado vizinho.
  const x = s * (1 - v) * 6 + s * v * 4
  const y = -(1 - s) * v * alto - s * (1 - v) * (alto / 2) - s * v * alto
  const g = (n * 120 * Math.PI) / 180
  const px = direita ? x : -x
  return [px * Math.cos(g) - y * Math.sin(g), px * Math.sin(g) + y * Math.cos(g)]
}

const FABRICAS: Record<Estilo, () => Tabuleiro> = {
  glinski, mccooey, mini, shafran, brusky, 'de-vasa': deVasa, 'a-tres': aTres, 'hexagonal-a-tres': hexagonalATres,
  'quatro-maos': () => quatroMaos(false), 'quatro-maos-ii': () => quatroMaos(true),
}
export const ESTILOS = Object.keys(FABRICAS) as Estilo[]
export const ehEstilo = (e: unknown): e is Estilo => typeof e === 'string' && Object.hasOwn(FABRICAS, e)

const prontos = new Map<Estilo, Tabuleiro>()
/** O tabuleiro do estilo, montado uma vez so. */
export function tabuleiro(estilo: Estilo = 'glinski'): Tabuleiro {
  let t = prontos.get(estilo)
  if (!t) prontos.set(estilo, (t = FABRICAS[estilo]()))
  return t
}

export const inimigos = (t: Tabuleiro, l: Lado): Lado[] => t.lados.filter((x) => t.time[x] !== t.time[l])
export const proximo = (t: Tabuleiro, l: Lado): Lado => t.lados[(t.lados.indexOf(l) + 1) % t.lados.length]!
export const emDupla = (t: Tabuleiro): boolean => t.lados.some((l) => t.lados.some((x) => x !== l && t.time[x] === t.time[l]))

/** Quem precisa dizer sim a uma desistencia: em dupla, o parceiro; com tres, quem nem desistiu nem venceu. */
export const quemAceita = (t: Tabuleiro, d: { de: Lado; vencedor: Lado }): Lado =>
  t.lados.find((l) => l !== d.de && (emDupla(t) ? t.time[l] === t.time[d.de] : l !== d.vencedor))!
