/** O que pesa no quadro e o que já dá para arquivar. Puro. */
type C = { id: string; tipo: string; veredito: unknown; criado: number; endereco?: string; pagina?: string }
export type Pesos = { cartoes: Record<string, number>; total: number; outros: number }
export type Viva = { url: string; cpu: number | null; mb: number }
export const DIAS_PARADO = 7
/** Passou disto, o botão do quadro acende: 97 à vista já era cartão demais para achar alguma coisa (dono, 27/12/2026). */
export const MUITOS = 60
export const cheio = (n: number) => n > MUITOS
export const resolvidos = <T extends C>(l: T[]) => l.filter((c) => c.veredito)
/** Nota do dono não entra: é dele, e não espera resposta. */
export const velhos = <T extends C>(l: T[], agora: number) => l.filter((c) => !c.veredito && c.tipo !== 'nota' && agora - c.criado > DIAS_PARADO * 864e5)
export const pesados = <T extends C>(l: T[], p: Pesos, n: number) => l.filter((c) => p.cartoes[c.id]).sort((a, b) => p.cartoes[b.id] - p.cartoes[a.id]).slice(0, n)
/** De qual cartão é a página que está rodando: a de arquivo traz o número dele no endereço; a de servidor, o próprio endereço. */
export const daPaginaViva = <T extends C>(v: Viva, l: T[]) => { const id = /^fay-pagina:\/\/([\w-]+)/.exec(v.url)?.[1]; return l.find((c) => (id ? c.id === id : !!c.endereco && c.tipo === 'pagina' && v.url.startsWith(new URL(c.endereco).origin))) }
