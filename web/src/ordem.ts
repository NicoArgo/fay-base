/** Onde uma linha começa e quanto ocupa, medido ao pegar: pela posição de agora, a vizinha que sai do lugar faria o destino piscar. */
export type Faixa = { topo: number; altura: number }

/** Para onde vai a linha `de`, com o alto dela em `topo`, e quanto cada uma se afasta para abrir o lugar. A vizinha cede quando a borda
    da que vem passa do meio dela: pelo meio das duas, o primeiro e o último lugar pediam mira de meio pixel. */
export function abrirEspaco(faixas: readonly Faixa[], de: number, topo: number): { para: number; desloca: number[] } {
  const eu = faixas[de]!, para = faixas.filter((f, i) => i !== de && f.topo + f.altura / 2 < (i < de ? topo : topo + eu.altura)).length
  return { para, desloca: faixas.map((_, i) => (i === de ? 0 : i > de && i <= para ? -eu.altura : i < de && i >= para ? eu.altura : 0)) }
}
export function mover<T>(lista: readonly T[], de: number, para: number): T[] {
  const l = [...lista], [x] = l.splice(de, 1)
  l.splice(Math.max(0, Math.min(l.length, para)), 0, x!)
  return l
}
