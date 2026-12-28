import type { ModoDoDesenho } from './desenho-anel'

/** ms entre a espada e o gato. */
export const TROCA = 200
/** Quanto esperar até o próximo quadro, em ms: 0 é já, Infinity é dormir até algo mudar. `ha`: tempo desde a última mudança.
    Calado, ele só respira, e 12 quadros por segundo bastam, como no treino; com outro programa na frente também, porque a placa é do jogo. */
export function descansoDoAnel(modo: ModoDoDesenho, nivel: number, ha: number, comFoco: boolean) {
  if (ha < TROCA * 2) return 0 // a passagem entre a espada e o gato
  if (modo === 'pausa') return nivel < 0.002 ? Infinity : 0
  return !comFoco || (modo !== 'pensa' && nivel < 0.03) ? 83 : 0
}
