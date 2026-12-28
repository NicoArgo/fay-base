/** Contas de contraste da cor de destaque, as mesmas na janela e no celular. Puro. */
export const luz = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contraste = (a: string, b: string) => { const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
/** O fundo mais escuro do tema Claro (`--raised`): o que se lê nele se lê nos outros dois. */
const NO_CLARO = '#dcdfe4'
/** O destaque escolhido, escurecido no tema Claro só até passar de 3, o mínimo para ícone e borda: o rosa de fábrica dava 2,4 (vistoria de 24/12/2026, B8). */
export function destaqueEm(tema: string, hex: string): string {
  if (tema !== 'cinza-claro') return hex
  for (let f = 1; f > 0; f -= 0.02) {
    const c = '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('')
    if (contraste(c, NO_CLARO) >= 3) return c
  }
  return '#000000'
}
/** Preto ou branco sobre o destaque, o que contrastar mais (0,179 é onde os dois empatam). */
export const tintaSobre = (hex: string) => (luz(hex) > 0.179 ? '#0a0a0a' : '#ffffff')
