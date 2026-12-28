// Para onde vai a fala que acabou, e a quem ele está respondendo. Puro: a tela (Voz.tsx) só executa o que sai daqui, e o teste cobre a
// decisão, que é o meio do núcleo do produto (vistoria de 24/12/2026: morava dentro do componente, e nenhum teste a alcançava).
import { CERTEZA_DO_SIM, fecharFala, interpretar, lerConfirmacao, montarFala, respostaDuvidosa, type Alvo, type Comando, type Contexto } from './comando.ts'

/** O que espera um "pode enviar". `campo`: já está na fila do terminal, e falta saber se vai junto com o que ele digitou. */
export type Pendente = { texto: string; t: string; por: 'duvida' | 'sempre' | 'destino' | 'campo' | 'manual' | 'pedido'; falhou?: string; vezes: number; fica?: boolean }
/** Por que o microfone abriu, no que interessa ao destino. A nota não passa por aqui: vai direto ao quadro. */
export type Escutado = { m: 'livre' } | { m: 'resposta'; t: string } | { m: 'confirma'; p: Pendente } | { m: 'conversa' }
export type Fala = { textos: string[]; certeza: number; modo: Escutado; /** um pedaço se perdeu */ falhou?: string; /** os terminais e o destino de quando ele acabou de falar */ c: Contexto; /** "sempre conferir", nas Preferências */ conferir: boolean }
export type Decisao =
  | { q: 'mandar'; p: Pendente } | { q: 'perguntar'; p: Pendente; repita?: boolean } | { q: 'conferir'; p: Pendente } | { q: 'descartar'; p: Pendente }
  | { q: 'conversa'; texto: string } | { q: 'comando'; comando: Comando } | { q: 'quadro'; texto: string } | { q: 'ditar' } | { q: 'parar' } | { q: 'erro'; texto: string }

const MUDO = 'Não ouvi nada. Confira se o microfone certo está escolhido no sistema.', DUVIDA = 'Não tenho certeza de que foi você. Se foi, é só enviar.'

function daConfirmacao(cru: string, p: Pendente, f: Fala): Decisao {
  const { textos, certeza, c, conferir } = f
  let r = lerConfirmacao(cru)
  if (r.r === 'sim' && p.t && certeza >= CERTEZA_DO_SIM) return { q: 'mandar', p }
  const fecho = r.r === 'troca' ? fecharFala(textos) : null
  if (p.por === 'campo') {
    // O recado já está na fila, com o aviso em cima do terminal. O que não é sim nem não é outra fala, e vai pelo caminho de sempre.
    if (!fecho || fecho.q === 'cancela' || fecho.q === 'nada') return { q: 'parar' }
    const d = decidirFala({ ...f, modo: { m: 'livre' }, c: { ...c, destino: p.t } })
    return d.q === 'mandar' && respostaDuvidosa(certeza) ? { q: 'conferir', p: { ...d.p, falhou: DUVIDA } } : d
  }
  // "Cancela", "pode enviar" e "joga no quadro" no fim da correção são ordens, e não texto dela (vistoria de 25/12/2026).
  if (fecho) {
    if (fecho.q === 'cancela') return { q: 'descartar', p: { ...p, texto: p.por === 'destino' || p.por === 'pedido' ? p.texto : fecho.texto, por: 'manual' } }
    const soIsso = fecharFala(['x', cru]); if (soIsso.q === 'quadro' && soIsso.texto === 'x') return { q: 'quadro', texto: p.texto }
    if (fecho.q === 'quadro' && p.por !== 'destino' && p.por !== 'pedido') return { q: 'quadro', texto: fecho.texto }
    if (fecho.q !== 'texto') return { q: 'conferir', p }
    r = lerConfirmacao(fecho.texto)
  }
  if (r.r === 'cancela') return { q: 'descartar', p: { ...p, por: 'manual' } }
  if (r.r === 'repete') return { q: 'perguntar', p, repita: true }
  if (r.r !== 'troca' || p.por === 'pedido') return { q: 'conferir', p }
  if (p.por === 'destino') {
    const x = interpretar(r.texto.replace(/^(?:para|pra|pro|no|na)(?: [oa])? /i, '').replace(/[.!?]+$/, '') + ', x', { ...c, atual: null, destino: null })
    return x.acao === 'escrever' ? { q: 'mandar', p: { ...p, t: x.t } } : { q: 'conferir', p }
  }
  const novo = { ...p, texto: r.texto }
  return conferir ? { q: 'perguntar', p: { ...novo, por: 'sempre' } } : { q: 'mandar', p: novo }
}

export function decidirFala(f: Fala): Decisao {
  const { textos, certeza, modo, falhou, c, conferir } = f, cru = textos.filter(Boolean).join(' ')
  if (modo.m === 'conversa') { const { texto, fim } = montarFala(textos); return { q: 'conversa', texto: fim === 'cancela' ? '' : texto || cru } }
  if (modo.m === 'confirma') return daConfirmacao(cru, modo.p, f)
  const r = fecharFala(textos, modo.m === 'resposta')
  if (r.q === 'ditar') return { q: 'ditar' }
  if (r.q === 'quadro') return { q: 'quadro', texto: r.texto }
  if (r.q === 'nada') return r.disse || modo.m === 'resposta' && !falhou ? { q: 'parar' } : { q: 'erro', texto: falhou ?? MUDO }
  const x = interpretar(r.texto, c)
  const p: Pendente = { texto: 'texto' in x ? x.texto : r.texto, t: x.acao === 'escrever' ? x.t : '', por: 'manual', vezes: 0, fica: x.acao === 'escrever' && x.t === c.destino && x.t !== c.atual }
  if (r.q === 'cancela') return { q: 'descartar', p }
  if (x.acao !== 'escrever' && x.acao !== 'semDestino') return { q: 'comando', comando: x }
  if (falhou) return { q: 'perguntar', p: { ...p, por: p.t ? 'duvida' : 'destino', falhou: 'Um pedaço da fala se perdeu. Confira antes de enviar.' } }
  if (!p.t) return { q: 'perguntar', p: { ...p, por: c.terminais.length ? 'destino' : 'manual' } }
  if (modo.m === 'resposta' && respostaDuvidosa(certeza)) return { q: 'conferir', p: { ...p, falhou: DUVIDA } }
  return conferir ? { q: 'perguntar', p: { ...p, por: 'sempre' } } : { q: 'mandar', p }
}

/** Ele já está falando de novo: o pedido claro vai agora, sem mexer na tela. Null: precisa de pergunta, e espera a fala de agora acabar. */
export function vaiJa(f: Fala): Pendente | null {
  if (f.modo.m !== 'livre' && f.modo.m !== 'resposta') return null
  const d = decidirFala(f)
  return d.q === 'mandar' ? { ...d.p, fica: true } : null
}

/** A quem ele responde ao começar a falar: por quem ela fala agora (falar por cima também é responder), ou quem acabou de falar, no prazo. */
export function aQuemResponde(modo: string, x: { t?: string; volta: number; falando: { t: string; semVolta?: boolean } | null; convite: { t: string; ate: number } | null; agora: number }): string | null {
  if (modo === 'resposta') return x.t ?? null
  if (modo !== 'livre') return null
  if (x.volta && x.falando && !x.falando.semVolta) return x.falando.t
  return x.convite && x.convite.ate > x.agora ? x.convite.t : null
}

/** Ele falou por cima dela: cala a fala `atual` e as dela mesma, que a dele já responde. Aviso de outro terminal espera a vez, em vez de
    sumir (vistoria de 25/12/2026). `comecou`: a atual já se ouvia; aviso que ainda não soou espera também (26/12/2026, B6). */
export function calarSo<F extends { fala: number; de?: unknown }>(fila: F[], atual: number, comecou = true): { ficam: F[]; saem: F[] } {
  const fica = (x: F) => !!x.de && (x.fala !== atual || !comecou)
  return { ficam: fila.filter(fica), saem: fila.filter((x) => !fica(x)) }
}

/** O terminal que vai receber, já contando o nome que ele disser. Comando da FAY e nota não têm destino. */
export function alvoDe(dito: string, c: Contexto): Alvo | undefined {
  const x = interpretar(dito || 'x', c)
  return x.acao === 'escrever' ? c.terminais.find((t) => t.id === x.t) : undefined
}
