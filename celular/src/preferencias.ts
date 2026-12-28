// O que se escolhe no próprio aparelho. O que vale por computador (quando avisar) mora lá.
import { destaqueEm, tintaSobre } from '../../web/src/contraste'
import { useSyncExternalStore } from 'react'
import { mostrarQuem, usarVoz } from '../../web/src/comando'
import { TEMAS, VOZES } from '../../web/src/preferencias'
import type { Aba } from './rota'

export type DaEspada = 'fay' | 'ultimo' | 'novo' | 'prontos'
export type DoGesto = 'nada' | 'falar' | 'fixar' | 'visto' | 'revisar' | 'fechar'
export type Bloco = 'resumo' | 'esperam' | 'quadro' | 'trabalhando' | 'terminais'
export type Pronto = { nome: string; texto: string }
export type Preferencias = {
  /** A versão do que está guardado. */ v: 3
  tema: string; destaque: string | null; letra: number; espaco: number
  barra: Aba[]; inicial: Aba; blocos: Bloco[]; fixos: string[]
  toque: DaEspada; segurar: DaEspada; direita: DoGesto; esquerda: DoGesto
  prontos: Pronto[]
  voz: string; velocidade: number
  /** O que ela diz sozinha com o aplicativo aberto: só o que pedi daqui, tudo, ou nada. */
  falar: 'meus' | 'tudo' | 'nada'
  silencio: number; desfazer: number; continua: boolean
  vibra: boolean; semConvite: boolean
  trava: string | null; travaDepois: number
}
export const ABAS_TODAS: Aba[] = ['agora', 'terminais', 'quadro', 'painel', 'memoria', 'agentes']
export const BLOCOS: [Bloco, string][] = [['resumo', 'Como está tudo'], ['esperam', 'Esperam você'], ['quadro', 'Cartões novos'], ['trabalhando', 'Trabalhando'], ['terminais', 'Projetos fixos']]
export const ESPADAS: [DaEspada, string][] = [['fay', 'Falar com a Fay'], ['ultimo', 'Falar com o último terminal'], ['novo', 'Novo pedido falado'], ['prontos', 'Pedidos prontos']]
export const GESTOS: [DoGesto, string][] = [['falar', 'Falar'], ['fixar', 'Fixar o projeto'], ['visto', 'Marcar como visto'], ['revisar', 'Segunda opinião'], ['fechar', 'Fechar'], ['nada', 'Nada']]
export const PADRAO: Preferencias = {
  tema: 'taverna', destaque: null, letra: 1, espaco: 1,
  barra: ['agora', 'terminais', 'quadro', 'painel'], inicial: 'agora', blocos: BLOCOS.map(([b]) => b), fixos: [],
  toque: 'fay', segurar: 'ultimo', direita: 'falar', esquerda: 'fixar',
  prontos: [{ nome: 'Resumir', texto: 'Resuma em poucas frases o que você fez e o que falta.' }, { nome: 'Rodar os testes', texto: 'Rode os testes e diga o que passou e o que falhou.' }, { nome: 'Continuar', texto: 'Continue de onde parou.' }],
  v: 3, voz: 'fay', velocidade: 1, falar: 'meus', silencio: 2.5, desfazer: 3, continua: true, vibra: true, semConvite: false, trava: null, travaDepois: 5,
}
const um = <T,>(v: unknown, l: readonly T[], p: T) => (l.includes(v as T) ? (v as T) : p)
const numero = (v: unknown, min: number, max: number, p: number) => (typeof v === 'number' && v >= min && v <= max ? v : p)
const varios = <T,>(v: unknown, l: readonly T[], p: T[]) => (Array.isArray(v) ? [...new Set(v.filter((x) => l.includes(x)))] as T[] : p)
/** Campo a campo: valor velho ou estranho vira o padrão, sem derrubar a tela. O Painel não sai da barra: é por ele que se chega aqui. */
function conferir(g: Record<string, unknown>): Preferencias {
  let barra = varios(g.barra, ABAS_TODAS, PADRAO.barra).slice(0, 4); if (!barra.includes('painel')) barra = [...barra.slice(0, 3), 'painel']; if (barra.length < 2) barra = PADRAO.barra
  const esp = ESPADAS.map(([x]) => x), ges = GESTOS.map(([x]) => x)
  return {
    tema: um(g.tema, TEMAS.map(([t]) => t), PADRAO.tema), destaque: /^#[0-9a-f]{6}$/i.test(String(g.destaque)) ? String(g.destaque) : null, letra: numero(g.letra, 0.85, 1.4, 1), espaco: numero(g.espaco, 0.5, 1.6, 1),
    barra, inicial: um(g.inicial, barra, barra[0]), blocos: ((l) => (l.includes('esperam') ? l : ['esperam' as Bloco, ...l]))(varios(g.blocos, PADRAO.blocos, PADRAO.blocos)), fixos: Array.isArray(g.fixos) ? g.fixos.filter((x) => typeof x === 'string').slice(0, 30) : [],
    toque: um(g.toque, esp, PADRAO.toque), segurar: um(g.segurar, esp, PADRAO.segurar), direita: um(g.direita, ges, PADRAO.direita), esquerda: um(g.esquerda, ges, PADRAO.esquerda),
    prontos: Array.isArray(g.prontos) ? g.prontos.filter((x) => typeof x?.nome === 'string' && typeof x?.texto === 'string').slice(0, 20) : PADRAO.prontos,
    // "dora" e "muda" são os nomes da primeira versão. A 2 passou a original para a leve e durou uma tarde: o dono quis a original (27/12/2026), e
    // quem abriu o aplicativo nesse meio volta a ela. Escolhida a leve depois disso, fica.
    v: 3, voz: g.voz === 'dora' ? 'pf_dora' : g.voz === 'fay_leve' && g.v === 2 ? PADRAO.voz : um(g.voz, ['muda', ...VOZES.map(([v]) => v)], PADRAO.voz), velocidade: numero(g.velocidade, 0.7, 1.5, 1),
    falar: um(g.falar, ['meus', 'tudo', 'nada'] as const, 'meus'), silencio: numero(g.silencio, 0, 10, 2.5), desfazer: numero(g.desfazer, 0, 10, 3), continua: g.continua !== false, vibra: g.vibra !== false, semConvite: g.semConvite === true,
    trava: typeof g.trava === 'string' ? g.trava : null, travaDepois: numero(g.travaDepois, 0, 120, 5),
  }
}
let p = PADRAO; try { p = conferir(JSON.parse(localStorage.getItem('preferencias') ?? '{}')) } catch { /* primeira vez */ }
const quem = new Set<() => void>()
function vestir() {
  usarVoz(p.voz); mostrarQuem(p.voz)
  const h = document.documentElement; h.dataset.tema = p.tema; h.style.setProperty('--letra', String(p.letra)); h.style.setProperty('--ar', String(p.espaco))
  if (p.destaque) { h.dataset.destaque = ''; const cor = destaqueEm(p.tema, p.destaque); h.style.setProperty('--accent', cor); h.style.setProperty('--accent-ink', tintaSobre(cor)) } else { delete h.dataset.destaque; h.style.removeProperty('--accent'); h.style.removeProperty('--accent-ink') }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(h).getPropertyValue('--surface').trim() || '#100820')
}
export const prefs = () => p
export function ajustar(x: Partial<Preferencias>) { p = conferir({ ...p, ...x }); localStorage.setItem('preferencias', JSON.stringify(p)); vestir(); for (const f of quem) f() }
export const usePrefs = () => useSyncExternalStore((f) => { quem.add(f); return () => quem.delete(f) }, () => p)
export const comecarCores = vestir

// ---------- a trava do celular ----------
const paraB64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))), de = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const acaso = (n: number) => crypto.getRandomValues(new Uint8Array(n))
export const temTrava = async () => !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false)
/** Usa a digital, o rosto ou o PIN do aparelho. Serve para quem pega o celular já desbloqueado; não troca a trava do Android. */
export async function ligarTrava() {
  const c = await navigator.credentials.create({ publicKey: { rp: { name: 'Fay' }, user: { id: acaso(16), name: 'dono', displayName: 'Dono' }, challenge: acaso(32), pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000 } }) as PublicKeyCredential | null
  if (!c) throw new Error('A trava não foi criada.'); ajustar({ trava: paraB64(c.rawId) })
}
export async function destravar() {
  if (!p.trava) return true
  try { return !!(await navigator.credentials.get({ publicKey: { challenge: acaso(32), allowCredentials: [{ type: 'public-key', id: de(p.trava), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } })) } catch { return false }
}
