// Onde se está. Cada tela aberta é uma entrada no histórico: o Voltar do Android sobe um nível, e só sai do aplicativo da inicial.
import { useSyncExternalStore } from 'react'
import { prefs } from './preferencias'
export type Aba = 'agora' | 'terminais' | 'quadro' | 'painel' | 'memoria' | 'agentes'
export type Alvo = { pc: string; t: string }
export type Parte = 'aparencia' | 'barra' | 'gestos' | 'prontos' | 'voz' | 'avisos' | 'trava' | 'computadores'
export type Tela = { q: 'terminal'; pc: string; t: string } | { q: 'cartao'; id: string; risca?: boolean } | { q: 'falar'; alvo: Alvo | null } | { q: 'novo'; pedido?: string; pasta?: string; falar?: boolean } | { q: 'ajustes'; parte?: Parte } | { q: 'ler' } | { q: 'memoria' } | { q: 'agentes' }
  | { q: 'acoes'; pc: string; t: string } | { q: 'revisar'; pc: string; t: string } | { q: 'prontos' } | { q: 'resumo' } | { q: 'enviar' } | { q: 'retomar' } | { q: 'julgar' }
type Rota = { aba: Aba; telas: Tela[] }
const casa = (): Rota => ({ aba: prefs().inicial, telas: [] })
let r: Rota = casa(); const quem = new Set<() => void>(), por = (x: Rota) => { r = x; for (const f of quem) f() }
history.replaceState({ rota: r }, ''); addEventListener('popstate', (e) => por(e.state?.rota ?? casa()))
const ir = (x: Rota, troca = false) => { if (troca) history.replaceState({ rota: x }, ''); else history.pushState({ rota: x }, ''); por(x) }
export const abrir = (t: Tela) => ir({ ...r, telas: [...r.telas, t] })
export const trocar = (t: Tela) => ir({ ...r, telas: [...r.telas.slice(0, -1), t] }, true)
export const irPara = (aba: Aba) => { if (aba !== r.aba || r.telas.length) ir({ aba, telas: [] }, r.aba !== prefs().inicial || !!r.telas.length) }
export const voltar = () => history.back()
export const useRota = () => useSyncExternalStore((f) => { quem.add(f); return () => quem.delete(f) }, () => r)
