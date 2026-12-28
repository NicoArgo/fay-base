import type { Mudancas } from './comando'
import { destaqueEm, tintaSobre } from './contraste.ts'
export type Preferencias = { v: number; tema: string; destaque: string; letra: number; avisos: boolean; fala: 'resposta' | 'tudo' | 'nada'; voz: string; velocidade: number; conferir: boolean; global: boolean; anel: boolean; silencio: number; tecla: boolean; responder: boolean; vozConversa: string; sombra: boolean; baiano: boolean; paginasVivas: boolean; volta: number; monitores: string[]; somem: number; anelTreino: boolean; aoAbrir: 'conversa' | 'terminal' | 'antes'; inicioTipo: string; inicioPasta: string; poderes: Mudancas; segurar: number }
export const PADRAO: Preferencias = { v: 9, tema: 'taverna', destaque: '#ff4fb8', letra: 14, avisos: true, fala: 'tudo', voz: 'fay_leve', velocidade: 1, conferir: false, global: true, anel: true, silencio: 4, tecla: true, responder: true, vozConversa: 'fay_leve', sombra: true, baiano: true, paginasVivas: false, volta: 5, monitores: ['memoria', 'placa', 'discos'], somem: 10, anelTreino: true, aoAbrir: 'conversa', inicioTipo: 'claude', inicioPasta: '', poderes: {}, segurar: 0.8 }
/** A Fay é a voz 7 (docs/VOZ-PROPRIA.md). A leve é ela num modelo treinado, sem placa, e a de fábrica desde 23/12/2026; a original, do
    OmniVoice, segue como opção. A Dora fica de reserva. Só as duas dela e a Dora são brasileiras; as outras são vozes femininas de outros idiomas lendo em português, com sotaque. */
export const VOZES: [string, string][] = [['fay_leve', 'Fay'], ['pf_dora', 'Dora'], ['if_sara', 'Sara, sotaque italiano'], ['ef_dora', 'Dora, sotaque espanhol'], ['ff_siwis', 'Siwis, sotaque francês'], ['af_heart', 'Heart, sotaque inglês'], ['af_bella', 'Bella, sotaque inglês']]
export const TEMAS: [string, string][] = [
  ['taverna', 'Taverna'], ['preto-roxo', 'Preto'], ['marinho', 'Marinho'], ['neon', 'Neon'], ['original', 'Original'], ['cinza-escuro', 'Cinza escuro'], ['cinza-medio', 'Cinza médio'],
  ['rosa', 'Rosa'], ['vinho', 'Vinho'], ['roxo', 'Roxo'], ['synthwave', 'Synthwave'], ['cinza-claro', 'Claro'],
]
type Campo = keyof Preferencias
const entre = (min: number, max: number) => (v: unknown) => typeof v === 'number' && v >= min && v <= max
const umDe = (...l: string[]) => (v: unknown) => l.includes(v as string)
const chave = (v: unknown) => typeof v === 'boolean', texto = (v: unknown) => typeof v === 'string', voz = umDe(...VOZES.map(([id]) => id))
/** O que cada campo aceita, nos limites da tela. As palavras de poder se conferem uma a uma em `poderesDe`. */
const SERVE: Record<Exclude<Campo, 'v'>, (v: unknown) => boolean> = {
  tema: umDe(...TEMAS.map(([id]) => id)), destaque: (v) => /^#[0-9a-f]{6}$/i.test(String(v)), letra: entre(10, 22), avisos: chave, fala: umDe('resposta', 'tudo', 'nada'), voz, velocidade: entre(0.7, 1.5), conferir: chave, global: chave, anel: chave,
  silencio: entre(0, 10), tecla: chave, responder: chave, vozConversa: voz, sombra: chave, baiano: chave, paginasVivas: chave, volta: entre(0, 30), monitores: (v) => Array.isArray(v) && v.every(texto), somem: entre(0, 60), anelTreino: chave,
  aoAbrir: umDe('conversa', 'terminal', 'antes'), inicioTipo: texto, inicioPasta: texto, poderes: (v) => !!v && typeof v === 'object' && !Array.isArray(v), segurar: entre(0.4, 2),
}
/** Lido campo a campo: um valor estranho volta ao de fábrica sozinho. Antes, um só apagava todas, com as palavras de poder junto (vistoria de 26/12/2026, M7). */
export function lidas(guardado: unknown): { p: Preferencias; ruins: Campo[] } {
  const s = (guardado && typeof guardado === 'object' ? { ...guardado } : {}) as Record<string, unknown> & { v?: number }
  // Quem ainda está nas cores de fábrica antigas passa para as novas; escolha feita à mão fica.
  if (!s.v && s.tema === 'preto-roxo' && s.destaque === '#00cfb5') { delete s.tema; delete s.destaque }
  // O dono quis a voz 7 de volta em todos os lugares, e a versão 5 tinha gravado a Dora. Escolhida outra depois disso, fica.
  if ((s.v ?? 0) < 6) { delete s.voz; delete s.vozConversa }
  // Calada no que não foi pedido por voz, ela parecia muda: o dono quer ouvir sempre que algo termina (22/12/2026).
  if ((s.v ?? 0) < 4 && s.fala === 'resposta') delete s.fala
  // "Eu já falei, cê envia, e aí eu confiro lá no terminal" (dono, 23/12/2026): quem tinha ligado a conferência volta ao direto.
  if ((s.v ?? 0) < 7) delete s.conferir
  // A voz sete leve entrou no lugar da original (dono, 23/12/2026). Quem escolheu outra voz, ou voltar à original depois, fica.
  if ((s.v ?? 0) < 8) { if (s.voz === 'fay') delete s.voz; if (s.vozConversa === 'fay') delete s.vozConversa }
  // O 1,05 era o de fábrica, e soava apressado (dono, 23/12/2026). Outra velocidade é escolha dele, e fica.
  if ((s.v ?? 0) < 9 && s.velocidade === 1.05) delete s.velocidade
  const ruins = (Object.keys(SERVE) as Exclude<Campo, 'v'>[]).filter((c) => s[c] !== undefined && !SERVE[c](s[c]))
  for (const c of ruins) delete s[c]
  return { p: { ...PADRAO, ...s, v: PADRAO.v }, ruins }
}
const ONDE = 'fay.preferencias', FALTA = 'fay.preferencias.falta'
/** O que se perdeu e ainda não se procurou na cópia do núcleo: '*' é tudo. Fica guardado porque o núcleo pode não responder nesta abertura. */
export const falta = (): string[] => { try { const l = JSON.parse(localStorage.getItem(FALTA) ?? '[]'); return Array.isArray(l) ? l : [] } catch { return [] } }
export const procurado = () => localStorage.removeItem(FALTA)
export function ler(): Preferencias {
  let s: unknown = null
  try { s = JSON.parse(localStorage.getItem(ONDE) ?? 'null') } catch { /* ilegível: conta como perdida */ }
  const { p, ruins } = lidas(s), some = s && typeof s === 'object' ? ruins : ['*']
  if (some.length) localStorage.setItem(FALTA, JSON.stringify([...new Set([...falta(), ...some])]))
  return p
}
/** Põe de volta, da cópia, só o que se perdeu. O que ele já escolheu depois da perda fica como está. */
export function recuperar(p: Preferencias, copia: unknown, perdidas: string[]): { p: Preferencias; voltaram: Campo[] } {
  const c = lidas(copia).p, difere = (x: unknown, y: unknown) => JSON.stringify(x) !== JSON.stringify(y)
  const voltaram = (Object.keys(SERVE) as Campo[]).filter((k) => (perdidas.includes('*') || perdidas.includes(k)) && !difere(p[k], PADRAO[k]) && difere(c[k], p[k]))
  return { p: voltaram.length ? { ...p, ...Object.fromEntries(voltaram.map((k) => [k, c[k]])) } : p, voltaram }
}
/** Em ms, o quanto se segura um botão do que não tem volta. Quem aplica é `aplicar`, para as peças não carregarem as preferências. */
export const tempoDeSegurar = () => (Number(document.documentElement.dataset.segurar) || PADRAO.segurar) * 1000
export function aplicar(p: Preferencias) {
  localStorage.setItem(ONDE, JSON.stringify(p))
  const h = document.documentElement
  h.dataset.tema = p.tema
  h.dataset.segurar = String(p.segurar)
  h.dataset.sombra = p.sombra ? 'dura' : 'nenhuma'
  const cor = destaqueEm(p.tema, p.destaque)
  h.style.setProperty('--accent', cor); h.style.setProperty('--accent-ink', tintaSobre(cor))
}
