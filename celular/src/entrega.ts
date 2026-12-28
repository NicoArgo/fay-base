// O que ele mandou e ainda não chegou ao computador. Puro e fora das telas: sair de uma tela não pode levar o recado junto.
type Solta<F> = { chave: unknown; fila: () => F[]; tem: (f: F) => boolean; ligado: () => boolean; entregar: (f: F) => Promise<unknown>; tirar: (f: F) => void; /** O computador respondeu que não: tentar igual não adianta, e os de trás seguem. */ recusado?: (f: F, e: Error) => void }
const soltando = new Map<unknown, Promise<unknown>>()
/** Entrega os recados guardados, em ordem. Só sai da fila o que o computador recebeu. O de terminal fechado fica, para ele escolher outro. */
export async function soltar<F extends { t: string }>(o: Solta<F>): Promise<{ foram: number; semTerminal: number }> {
  // Duas religações seguidas mandariam o mesmo recado duas vezes: a segunda espera e vê o que sobrou.
  const antes = soltando.get(o.chave), vez = (async () => { await antes?.catch(() => {}); return passar(o) })()
  soltando.set(o.chave, vez)
  try { return await vez } finally { if (soltando.get(o.chave) === vez) soltando.delete(o.chave) }
}
async function passar<F extends { t: string }>({ fila, tem, ligado, entregar, tirar, recusado }: Solta<F>) {
  const presos = new Set<string>(); let foram = 0, semTerminal = 0, erro: unknown = null
  for (const f of fila()) {
    if (!tem(f)) { semTerminal++; continue }
    if (presos.has(f.t)) continue // o que vem depois não passa na frente do que falhou
    try { await entregar(f); tirar(f); foram++ } catch (e) {
      if (recusado && (e as { recusou?: boolean }).recusou) { recusado(f, e as Error); continue }
      erro ??= e; presos.add(f.t); if (!ligado()) break
    }
  }
  if (erro) throw erro
  return { foram, semTerminal }
}

/** Os segundos de Desfazer. Só o Desfazer cancela; um envio novo, ou guardar o telefone, manda na hora o que esperava. */
export function criarPrazo() {
  let relogio: ReturnType<typeof setTimeout> | undefined, vai: (() => void) | null = null
  const largar = () => { clearTimeout(relogio); const f = vai; vai = null; return f }
  const ja = () => { largar()?.() }
  return { ja, por(f: () => void, ms: number) { ja(); vai = f; relogio = setTimeout(ja, ms) }, desfazer: () => !!largar(), get pendente() { return !!vai } }
}
