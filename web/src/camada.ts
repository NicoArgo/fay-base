import { useSyncExternalStore } from 'react'
/** As janelas modais abertas, na ordem em que abriram. A de cima deixa o resto da tela inerte e atrás do véu: aviso que não mora dentro dela não se lê nem se clica. */
let abertas: HTMLElement[] = []
const quem = new Set<() => void>(), avisar = () => { for (const f of quem) f() }
export function empilhar(d: HTMLElement) { abertas = [...abertas, d]; avisar(); return () => { abertas = abertas.filter((x) => x !== d); avisar() } }
export const useJanelaDeCima = () => useSyncExternalStore((f) => { quem.add(f); return () => { quem.delete(f) } }, () => abertas.at(-1) ?? null)
