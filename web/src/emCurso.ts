import { pedir } from './nucleo'

/** O que um reinício cortaria nesta janela. O núcleo guarda, e quem atualiza espera (vistoria de 25/12/2026: a gravação em curso ia junto). */
type Qual = 'gravacao' | 'microfone' | 'fala'
const agora = new Set<Qual>()
/** Também ao religar: núcleo que acabou de subir não sabe de nada. O de antes deste pedido não conhece, e tudo bem. */
export const contarEmCurso = () => { pedir('janelaEmUso', { quais: [...agora] }).catch(() => {}) }
export function emCurso(qual: Qual, sim: boolean) {
  if (agora.has(qual) === sim) return
  if (sim) agora.add(qual); else agora.delete(qual)
  contarEmCurso()
}
