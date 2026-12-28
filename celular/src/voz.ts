// O microfone e a fala no celular. Quem transcreve e quem faz a voz é o computador; aqui só se grava, corta e toca.
import { emPedacos, montarFala, type Fim } from '../../web/src/comando'
import { criarEscuta } from '../../web/src/escuta'
import { criarGravador } from '../../web/src/gravador'
import { agora, pedir, quemAtende } from './central'
import { prefs } from './preferencias'

let ctx: AudioContext | null = null, medindo: AnalyserNode | null = null
/** Só um toque libera o som no celular: chamado em todo toque que vai acabar em fala. */
export function acordarSom() { ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx }
/** As 36 faixas que o anel desenha, do microfone ou dela. */
export function faixas() { const an = medindo; if (!an) return []; const f = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(f); return Array.from({ length: 36 }, (_, i) => f[6 + i * 3] / 255) }
const analisar = (c: AudioContext) => { const an = c.createAnalyser(); an.fftSize = 4096; return an }
const paraB64 = async (b: Blob) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s) }

/** `trechos`: o que se ouviu, frase a frase, para `fecharFala`. `falhou`: um pedaço da fala se perdeu, e o texto não está inteiro. */
export type Ouvida = { texto: string; certeza: number; fim: Fim; trechos: string[]; falhou?: string }
/** Toda a fala se perdeu no caminho, mas o som ainda está aqui: `denovo` tenta outra vez, com o computador que atender. */
export class SemTexto extends Error { denovo: () => Promise<Ouvida>; constructor(m: string, denovo: () => Promise<Ouvida>) { super(m); this.denovo = denovo } }
/** A ligação que cai no meio costuma voltar em segundos. */
const voltar = async (pc: string | null) => { for (let i = 0; i < 40; i++) { const x = quemAtende(pc); if (x) return x; await new Promise((ok) => setTimeout(ok, 500)) } throw new Error('Nenhum computador ligado para entender você.') }
export type Escuta = { parar: () => void; cancelar: () => void; fim: Promise<Ouvida | null> }
let ouvindo: Escuta | null = null

/** Cada frase é uma gravação própria, e já vira texto enquanto ele fala a próxima. Para sozinha no silêncio. */
export async function ouvir({ pc, nomes, antes = '', aoTexto, aoTranscrever }: { pc: string | null; nomes: string[]; antes?: string; aoTexto: (t: string) => void; aoTranscrever: () => void }): Promise<Escuta> {
  const alvo = quemAtende(pc); if (!alvo) throw new Error('Nenhum computador ligado para ouvir você.')
  ouvindo?.cancelar(); calar(); const c = acordarSom()
  let fonte: MediaStream
  try { fonte = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) } catch { throw new Error('O microfone está bloqueado para a Fay. Libere nas permissões do aplicativo.') }
  pedir(alvo, 'prepararVoz', undefined, 60000).catch(() => {})
  const an = analisar(c), entrada = c.createMediaStreamSource(fonte); entrada.connect(an); medindo = an
  const gravar = () => criarGravador(fonte, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 32000 })
  let atual = gravar(), fila: Promise<unknown> = Promise.resolve(), falhou: Error | null = null, acabou = false, certeza = 1
  const sons: Blob[] = [], textos: string[] = [], escuta = criarEscuta(prefs().silencio * 1000, performance.now()), onda = new Float32Array(an.fftSize)
  let resolver: (o: Ouvida | null) => void = () => {}; const fim = new Promise<Ouvida | null>((ok) => { resolver = ok })
  // Tela apagada no meio da fala cortaria o microfone.
  const acesa = navigator.wakeLock?.request('screen').catch(() => null)
  const cortar = () => {
    if (!acabou && !fonte.active) return parar() // o microfone caiu: nada mais entra
    const parte = atual; if (!acabou) atual = gravar()
    const som = parte.som()
    fila = fila.then(async () => {
      const b = await som; sons.push(b)
      const r = await entender(b, alvo).catch(async (e) => { if ((e as { recusou?: boolean }).recusou || agora().demo) throw e; return entender(b, await voltar(alvo)) }) // a rede caiu no meio: mais uma vez, quando ela voltar
      escuta.soube(!!r.texto); if (r.texto) { textos.push(r.texto); certeza = Math.min(certeza, r.certeza ?? 1); aoTexto(montarFala(textos).texto) }
      if (r.texto && !acabou && montarFala(textos).fim) parar()
    }).catch((e) => { falhou = e as Error })
  }
  const entender = async (b: Blob, pc: string) => pedir<{ texto: string; certeza: number }>(pc, 'ouvir', { som: await paraB64(b), nomes, antes: textos.join(' ') || antes }, 90000)
  const denovo = async (): Promise<Ouvida> => {
    textos.length = 0; certeza = 1
    try { for (const b of sons) { const r = await entender(b, await voltar(pc)); if (r.texto) { textos.push(r.texto); certeza = Math.min(certeza, r.certeza ?? 1); aoTexto(montarFala(textos).texto) } } } catch (e) { throw new SemTexto((e as Error).message, denovo) }
    return { ...montarFala(textos), certeza, trechos: textos }
  }
  const largar = () => { acabou = true; clearInterval(relogio); entrada.disconnect(); for (const t of fonte.getTracks()) t.stop(); if (medindo === an) medindo = null; acesa?.then((a) => a?.release()).catch(() => {}); if (ouvindo === eu) ouvindo = null }
  const parar = () => {
    if (acabou) return
    acabou = true; clearInterval(relogio)
    if (escuta.temFala || !textos.length) cortar(); else atual.parar()
    aoTranscrever(); const f = fila; largar()
    f.then(() => { if (falhou && !textos.length) throw sons.length ? new SemTexto(falhou.message, denovo) : falhou; resolver({ ...montarFala(textos), certeza, trechos: textos, ...(falhou && { falhou: falhou.message }) }) }).catch((e) => { erro = e as Error; resolver(null) })
  }
  let erro: Error | null = null
  const relogio = setInterval(() => {
    an.getFloatTimeDomainData(onda); let q = 0; for (const v of onda) q += v * v
    const que = escuta.passo(Math.sqrt(q / onda.length), performance.now()); if (que === 'cortar') cortar(); else if (que === 'fim') parar()
  }, 60)
  const eu: Escuta = { parar, cancelar: () => { if (acabou) return; acabou = true; atual.parar(); largar(); resolver(null) }, fim: fim.then((r) => { if (erro) throw erro; return r }) }
  for (const t of fonte.getTracks()) t.onended = () => { falhou ??= new Error('O microfone parou no meio.'); parar() }
  ouvindo = eu; return eu
}

// ---------- ela fala ----------
let vez = 0, tocando: AudioBufferSourceNode | null = null, filaDaFala: Promise<void> = Promise.resolve(); const falando = new Set<(sim: boolean) => void>()
export const aoFalar = (f: (sim: boolean) => void) => { falando.add(f); return () => { falando.delete(f) } }
const contar = (sim: boolean) => { for (const f of falando) f(sim) }
export function calar() { vez++; try { tocando?.stop() } catch { /* já acabou */ } tocando = null; contar(false) }
/** Um som pronto que veio do computador (uma frase da base da voz): cala o que tocava, toca, e o anel segue. */
export async function tocarSom(som: string): Promise<void> {
  calar(); const minha = vez, c = acordarSom()
  const b = await c.decodeAudioData(Uint8Array.from(atob(som), (x) => x.charCodeAt(0)).buffer); if (minha !== vez) return
  await new Promise<void>((ok) => { const f = c.createBufferSource(), an = analisar(c); f.buffer = b; f.connect(an); an.connect(c.destination); medindo = an; tocando = f; f.onended = () => { if (medindo === an) medindo = null; if (tocando === f) { tocando = null; contar(false) } ok() }; contar(true); f.start() })
}
/** Entra na fila das falas; a próxima frase já se faz enquanto esta toca. */
export function dizer(texto: string, pc: string | null = null): Promise<void> {
  if (prefs().voz === 'muda' || !texto.trim()) return Promise.resolve()
  const minha = vez, c = acordarSom()
  const sons = emPedacos(texto).map((t) => async () => { const { voz, velocidade } = prefs(); const alvo = quemAtende(pc); if (!alvo) throw new Error('sem computador'); const { som } = await pedir<{ som: string }>(alvo, 'dizer', { texto: t, voz, velocidade }, 90000); return c.decodeAudioData(Uint8Array.from(atob(som), (x) => x.charCodeAt(0)).buffer) })
  const primeira = sons[0]?.(); primeira?.catch(() => {})
  return (filaDaFala = filaDaFala.catch(() => {}).then(async () => {
    let pronta = primeira
    for (let i = 0; i < sons.length; i++) {
      if (minha !== vez) return
      const b = await pronta!; if (minha !== vez) return
      pronta = sons[i + 1]?.(); pronta?.catch(() => {})
      await new Promise<void>((ok) => { const f = c.createBufferSource(), an = analisar(c); f.buffer = b; f.connect(an); an.connect(c.destination); medindo = an; tocando = f; f.onended = () => { if (medindo === an) medindo = null; ok() }; contar(true); f.start() })
    }
  }).finally(() => { if (minha === vez) contar(false) }))
}
