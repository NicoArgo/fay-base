// A lista de terminais ao abrir a janela. A foto pedida ao núcleo e os avisos dele chegam misturados, e a foto pode chegar depois de um
// aviso mais novo que ela: a lateral perdia terminal, ou ficava em "Abrindo" para sempre (24/12/2026: 2 de 6 recargas com terminais abrindo).
/** `vieram`: o último aviso de cada terminal desde o pedido da foto, null se ele sumiu. Toda mudança tem aviso, então nenhum é mais velho que ela. */
export function juntarFoto<T extends { id: string }>(foto: T[], vieram: Map<string, T | null>): T[] {
  const daFoto = foto.flatMap((t) => { const v = vieram.get(t.id); return v === null ? [] : [v ?? t] })
  return [...daFoto, ...[...vieram.values()].filter((v): v is T => !!v && !foto.some((t) => t.id === v.id))]
}
