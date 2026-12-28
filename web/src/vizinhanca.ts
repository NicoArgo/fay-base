/** Para onde a seta leva no quadro, em que ordem os cartões ampliados se seguem, e o que a pilha diz dos de dentro. Puro. */
type Bloco = { id: string; x: number; y: number; w: number; h: number }

/** Como se lê: fileira por fileira, da esquerda para a direita. Entra na fileira quem começa acima do meio do primeiro dela. */
export function ordemDeLeitura<T extends Bloco>(l: T[]): T[] {
  const falta = [...l].sort((a, b) => a.y - b.y || a.x - b.x), saida: T[] = []
  while (falta.length) {
    const meio = falta[0].y + falta[0].h / 2, n = falta.findIndex((c) => c.y >= meio)
    saida.push(...falta.splice(0, n < 0 ? falta.length : n || 1).sort((a, b) => a.x - b.x))
  }
  return saida
}
/** O bloco mais perto naquela direção. Sair da faixa do atual pesa três vezes: a seta para o lado prefere quem está ao lado. */
export function vizinho<T extends Bloco>(l: T[], de: Bloco, [dx, dy]: number[]): T | null {
  const vao = (a: number, ta: number, b: number, tb: number) => Math.max(0, a - (b + tb), b - (a + ta))
  let melhor: T | null = null, menor = Infinity
  for (const c of l) {
    if (c.id === de.id) continue
    const frente = (c.x + c.w / 2 - de.x - de.w / 2) * dx + (c.y + c.h / 2 - de.y - de.h / 2) * dy
    if (frente <= 0) continue
    const lado = dx ? vao(c.y, c.h, de.y, de.h) : vao(c.x, c.w, de.x, de.w)
    if (lado > frente) continue // está mais para cima ou para baixo do que para o lado
    const nota = frente + lado * 3
    if (nota < menor) { menor = nota; melhor = c }
  }
  return melhor
}

type Resposta = { veredito: unknown; comentario: string; por?: string }
/** O que o carimbo diz: a resposta dele, ou o que a Fay fechou porque já se resolveu, com o motivo na dica. */
export function carimbo(c: { veredito: unknown; respostas: Resposta[] }): { texto: string; dica?: string } {
  const sim = c.veredito === 'aprovado', r = c.respostas.findLast((x) => x.veredito), dela = r?.por === 'fay' && r.veredito === c.veredito
  return dela ? { texto: sim ? 'Aprovado, já feito' : 'Rejeitado, não entrou', dica: `Marcado pela Fay: ${r.comentario} Para mudar, amplie e responda.` } : { texto: sim ? 'Aprovado' : 'Rejeitado' }
}
/** O que a pilha diz dela no rodapé. Versão nova vem antes: trocada lá dentro, ninguém via (vistoria de 26/12/2026, B5). `criado` do cartão é a hora da versão, e o da pilha, a de quando ele os guardou. */
export function rodapeDaPilha(pilha: { criado: number }, dentro: { criado: number; versao: number; veredito: unknown; terminal: string | null }[]): { novas: boolean; texto: string } | null {
  const espera = dentro.filter((c) => !c.veredito && c.terminal), novas = espera.filter((c) => c.versao > 1 && c.criado > pilha.criado).length
  return novas ? { novas: true, texto: `${novas} com versão nova` } : espera.length ? { novas: false, texto: `${espera.length} sem resposta` } : null
}
