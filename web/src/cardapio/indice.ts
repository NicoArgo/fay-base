// O cardápio visual: junta as prateleiras, escolhe o que mostrar e escreve o pedido que vai ao terminal. Puro, para o teste cobrir.
// Cada demonstração mora na prateleira dela; o que todas usam, em kit.ts. Para conferir uma sem abrir a FAY: `node tools/ver-cardapio.mjs <prateleira>`.
import { ABAS } from './abas.ts'
import { BOTOES } from './botoes.ts'
import { CAMPOS } from './campos.ts'
import { ESPERA } from './espera.ts'
import { GESTOS } from './gestos.ts'
import { JOGO } from './jogo.ts'
import { FONTES, type Prateleira, type Recurso } from './kit.ts'
import { LAYOUTS } from './layouts.ts'
import { MENUS } from './menus.ts'
import { PRINCIPIOS } from './principios.ts'
import { ROLAGEM } from './rolagem.ts'
import { TOQUES } from './toques.ts'

export { BASE, vestir, type Prateleira, type Recurso } from './kit.ts'
export const RECURSOS: Recurso[] = [...BOTOES, ...ESPERA, ...MENUS, ...ABAS, ...CAMPOS, ...TOQUES, ...GESTOS, ...ROLAGEM, ...LAYOUTS, ...PRINCIPIOS, ...JOGO]
export const NOMES: Record<Prateleira, string> = { botoes: 'Botões', espera: 'Carregamentos', menus: 'Menus', abas: 'Abas', campos: 'Campos', toques: 'Interações', gestos: 'Gestos', rolagem: 'Rolagem', layouts: 'Layouts de site', principios: 'Princípios', jogo: 'Jogo' }

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** Os recusados só aparecem na prateleira deles: ali é para ninguém propor de novo. A busca olha tudo. */
export function escolher(l: Recurso[], prateleira: Prateleira | 'todos' | 'recusados', busca = '') {
  const p = semAcento(busca).split(/\s+/).filter(Boolean)
  if (p.length) return l.filter((r) => { const t = semAcento([r.nome, r.resumo, r.serve, r.situacao, NOMES[r.prateleira], ...r.onde].join(' ')); return p.every((x) => t.includes(x)) })
  return l.filter((r) => (prateleira === 'recusados' ? r.situacao === 'recusado' : r.situacao !== 'recusado' && (prateleira === 'todos' || r.prateleira === prateleira)))
}
/** Em grupos, na ordem das prateleiras. */
export const emGrupos = (l: Recurso[]) => (Object.keys(NOMES) as Prateleira[]).flatMap((p) => { const d = l.filter((r) => r.prateleira === p); return d.length ? [{ p, d }] : [] })
export const fonteDe = (r: Recurso) => (r.fonte ? { nome: FONTES[r.fonte][0], endereco: `https://www.instagram.com/p/${FONTES[r.fonte][1]}/` } : null)
/** O que o terminal recebe. Numa linha só, com o lugar do código da demonstração, e pedindo o lugar antes da mudança: quem escolhe onde entra é o dono. */
export const pedidoDe = (r: Recurso, nota = '') => `[Cardápio da FAY] Quero "${r.nome}" neste projeto. ${r.resumo} Serve para: ${r.serve} Evite: ${r.evite}${r.peca ? ` Já existe pronto em ${r.peca}.` : ''} A demonstração está em ~/github/fay, web/src/cardapio/${r.prateleira}.ts, \`${r.id}\`: siga o movimento, e não as cores.${nota.trim() ? ` Meu recado: ${nota.trim().replace(/\s+/g, ' ')}` : ''} Antes de mudar, diga em uma frase onde entra, e siga a identidade deste projeto.`
