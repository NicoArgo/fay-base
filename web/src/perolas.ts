import { useCallback, useEffect, useRef } from 'react'
import { pedir, type NoCovil, type Perola } from './nucleo'
import type { Aviso } from './Pecas'

type Avisar = (texto: string, tipo?: Aviso['tipo'], desfazer?: Aviso['desfazer'], prazo?: number) => void
/** A tirada de que o dono gostou fica à vista, com Desfazer, antes de ir para o Covil (ok dele, 26/12/2026).
    Uma por vez, e a conta só começa com a FAY na frente: atrás de outro programa, o prazo passaria sem ele ver. */
export function usePerolas(comFoco: boolean, avisar: Avisar, aoErro: (e: Error) => void) {
  const fila = useRef<Perola[]>([]), vistas = useRef(new Set<string>()), aVista = useRef(false), foco = useRef(comFoco); foco.current = comFoco
  const andar = useCallback(async () => {
    if (aVista.current || !foco.current || !fila.current.length) return
    aVista.current = true
    const p = fila.current.shift()!, s = (await pedir<NoCovil>('covil').catch(() => null))?.espera ?? 10
    let segura = false
    avisar(`Vai para as pérolas do Covil: "${p.texto}"`, 'info', () => { segura = true; return pedir('perolaSegurar', { id: p.id }).then(() => avisar('Essa fica só aqui.', 'feito')).catch(aoErro) }, s * 1000)
    // Um pouco depois de o aviso sair, para o clique do último instante valer.
    setTimeout(async () => { if (!segura) await pedir('perolaMandar', { id: p.id }).catch(aoErro); aVista.current = false; andar() }, s * 1000 + 500)
  }, [avisar, aoErro])
  const chegou = useCallback((l: Perola[]) => { for (const p of l) if (!vistas.current.has(p.id)) { vistas.current.add(p.id); fila.current.push(p) } andar() }, [andar])
  useEffect(() => {
    // Núcleo de antes não conhece o pedido, e nele a pérola ainda vai direto.
    pedir<Perola[]>('perolas').then(chegou).catch(() => {})
    return window.fay.aoEvento((m) => { if (m.ev === 'perola') chegou([m.p]) })
  }, [chegou])
  useEffect(() => { if (comFoco) andar() }, [comFoco, andar])
}
