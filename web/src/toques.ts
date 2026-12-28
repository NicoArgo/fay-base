/** Três toques na tecla da FAY (a Nitro): entra no modo treino (dono, 22/12/2026). Puro: a hora vem de fora, carimbada pelo lançador,
 *  porque o comando leva de 0,1 a 1 s para chegar aqui e os toques podem até chegar trocados. */
export const JANELA_DOS_TRES = 1200
/** Tecla segurada repete a cada 30 ms ou 40 ms, e não é toque. */
const REPETICAO = 70
export function contarToques() {
  let horas: number[] = [], fechou = -Infinity
  return (hora: number): 'primeiro' | 'mais' | 'tres' | 'sobra' => {
    if (hora - fechou < 800) return 'sobra' // o quarto toque de quem se empolgou não abre o microfone
    if (horas.some((h) => Math.abs(h - hora) < REPETICAO)) return 'sobra'
    horas = [...horas, hora].filter((h) => Math.abs(h - hora) < JANELA_DOS_TRES).sort((a, b) => a - b)
    if (horas.length < 3) return horas.length === 1 ? 'primeiro' : 'mais'
    fechou = horas[2]; horas = []
    return 'tres'
  }
}
