// Quando cortar uma frase para transcrever e quando parar de ouvir. Puro: recebe o volume e a hora, diz o que fazer.
/** Pausa que fecha uma frase. Menos que isso picota quem pensa falando; frase curtinha espera um pouco mais. */
const PAUSA = 900, PAUSA_CURTA = 1200
/** Sem pausa clara, corta num respiro a partir de 12 s, e aos 25 s de qualquer jeito: o texto não pode ficar para trás. */
const LONGO = 12000, LIMITE = 25000, RESPIRO = 240
/** Ligou e não falou nada. */
export const SEM_FALA = 12000

export function criarEscuta(silencio: number, inicio: number) {
  let piso = 0.01, seguidas = 0, desde = inicio, ultima = inicio, antes = inicio, ditos = 0, algumaVez = false, noCorte = inicio, confirmada = inicio
  return {
    get temFala() { return ditos > 0 },
    /** O que a transcrição achou no trecho cortado. Sem palavra nenhuma era barulho, e o silêncio conta desde a última fala de verdade. */
    soube(temTexto: boolean) { if (temTexto) confirmada = noCorte; else if (!ditos) { ultima = confirmada; algumaVez = confirmada > inicio } },
    passo(volume: number, agora: number): 'nada' | 'cortar' | 'fim' {
      // O piso é o barulho do lugar: desce logo e sobe devagar, para a fala não virar piso.
      piso = volume < piso ? piso * 0.7 + volume * 0.3 : Math.min(piso * 1.008, 0.06)
      const voz = volume > Math.max(0.01, piso * 3)
      seguidas = voz ? seguidas + 1 : 0
      if (seguidas >= 2) { ultima = agora; ditos += agora - antes; algumaVez = true } // uma medida só é estalo
      antes = agora
      const quieto = agora - ultima, trecho = agora - desde
      if (ditos && (quieto >= (ditos < 1000 ? PAUSA_CURTA : PAUSA) || (trecho >= LONGO && quieto >= RESPIRO) || trecho >= LIMITE)) { desde = agora; ditos = 0; noCorte = ultima; return 'cortar' }
      if (!algumaVez) return agora - inicio >= SEM_FALA ? 'fim' : 'nada'
      return silencio && !ditos && quieto >= silencio ? 'fim' : 'nada'
    },
  }
}
