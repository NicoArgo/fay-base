// Tudo o que o aplicativo sabe: os computadores pareados, a ligação com cada um e o que eles contaram. A tela só lê daqui.
import { useSyncExternalStore } from 'react'
import type { Agente, Cartao as CartaoDaJanela, TerminalDados } from '../../web/src/nucleo'
import { novaChave, idDe, de64 } from '../../nucleo/fio.mjs'
import { Ligacao } from './ligacao.mjs'
import { demonstracao } from './demonstracao'
import { subir } from './anexos'
import { criarPrazo, soltar } from './entrega'
import { recadoDoCelular } from '../../web/src/recado'

export type Pergunta = { pergunta: string; varias: boolean; opcoes: { nome: string; dica: string }[] }
export type Permissao = { id: string; ferramenta: string; sobre?: string; texto?: string; cortado?: boolean; perguntas?: Pergunta[] }
export type Terminal = Omit<TerminalDados, 'cwd' | 'conversa' | 'criado'> & { par?: { modo: string; de: string; devolvido?: boolean }; permissoes?: Permissao[]; pc: string }
export type Cartao = Omit<CartaoDaJanela, 'x' | 'y' | 'w' | 'h' | 'arquivo' | 'arquivo2' | 'pagina'> & { temArquivo: boolean; temOutro: boolean; viva: boolean; pc: string }
export type Projeto = { pasta: string; nome: string; cor: string | null }
export type Dados = { terminais: Terminal[]; cartoes: Cartao[]; uso: Agente[]; projetos: Projeto[]; agentes: { id: string; nome: string }[]; permite: boolean; /** o computador reconhece o número do recado, e insistir não o entrega duas vezes */ numera?: boolean; convidado?: { nome: string; projeto: string; entrou: boolean } }
export type EstadoDoFio = 'conectando' | 'ligado' | 'longe' | 'sem-rede' | 'recusado' | 'desligado'
export type Computador = { id: string; nome: string; publica: string; codigo: string; estado: EstadoDoFio; desde: number | null; nucleo: boolean; dados: Dados | null; lido: number }
export type Fala = { quem: 'dono' | 'agente' | 'passo'; texto: string; icone?: string; quando?: number }
/** `n`: o número do recado. O computador guarda os últimos, e o mesmo número de novo não entra duas vezes. `erro`: por que ele não aceitou. */
export type NaFila = { n: string; pc: string; t: string; texto: string; quando: number; arquivos?: File[]; falado?: boolean; erro?: string }
type Situacao = { pronto: boolean; pcs: Computador[]; demo: boolean; pareando: string | null; fila: NaFila[]; avisoNaTela: { texto: string; ruim: boolean; n: number; acao?: { nome: string; f: () => void } } | null }

export const PALAVRA_DO_FIO: Record<EstadoDoFio, string> = { conectando: 'Ligando', ligado: 'Ligado', longe: 'Desligado ou sem rede', 'sem-rede': 'Sem ligação', recusado: 'Não reconheceu este celular', desligado: 'Este celular foi desligado lá' }

/** Por que não dá para falar com o computador, e o que fazer. A culpa vai a quem é: já se disse "computador fora do ar" com o celular sem rede. */
export function porQueSemFio(c?: Computador) {
  if (!c || c.estado === 'conectando') return 'Ligando ao computador.'
  if (c.estado === 'ligado') return c.nucleo ? '' : `A Fay está fechada no ${c.nome}. Quando ela abrir, você continua daqui.`
  if (c.estado === 'longe') return `O ${c.nome} está desligado ou sem internet. Quando ele voltar, você continua daqui.`
  if (c.estado === 'sem-rede') return `Este celular está sem ligação com o ${c.nome}. Confira a internet daqui; eu tento de novo sozinha.`
  return c.dados?.convidado ? 'Este celular não tem mais acesso. Peça outro convite a quem convidou você.' : `O ${c.nome} não reconhece mais este celular. Pareie de novo com um QR novo.`
}

// ---------- o que fica guardado no aparelho ----------
const banco = new Promise<IDBDatabase>((ok, nao) => { const p = indexedDB.open('fay', 1); p.onupgradeneeded = () => p.result.createObjectStore('v'); p.onsuccess = () => ok(p.result); p.onerror = () => nao(p.error) })
const ler = async <T,>(k: string) => { const b = await banco; return new Promise<T | undefined>((ok, nao) => { const p = b.transaction('v').objectStore('v').get(k); p.onsuccess = () => ok(p.result); p.onerror = () => nao(p.error) }) }
const gravar = async (k: string, v: unknown) => { const b = await banco; return new Promise<void>((ok, nao) => { const t = b.transaction('v', 'readwrite'); t.objectStore('v').put(v, k); t.oncomplete = () => ok(); t.onerror = () => nao(t.error) }) }

let s: Situacao = { pronto: false, pcs: [], demo: false, pareando: null, fila: [], avisoNaTela: null }
const quem = new Set<() => void>()
const por = (p: Partial<Situacao>) => { s = { ...s, ...p }; for (const f of quem) f() }
const noPc = (id: string, f: (c: Computador) => Partial<Computador>) => por({ pcs: s.pcs.map((c) => (c.id === id ? { ...c, ...f(c) } : c)) })
export const useCentral = () => useSyncExternalStore((f) => { quem.add(f); return () => quem.delete(f) }, () => s)
export const agora = () => s
/** Este celular é de alguém convidado para um projeto só? O computador é quem recusa; aqui só não se mostra o que ele recusaria. */
export const souConvidado = () => !s.demo && s.pcs.some((c) => c.dados?.convidado) && s.pcs.every((c) => !c.dados || c.dados.convidado)

let nAviso = 0
export function dizerNaTela(texto: string, ruim = false) { const n = ++nAviso; por({ avisoNaTela: { texto, ruim, n } }); setTimeout(() => { if (s.avisoNaTela?.n === n) por({ avisoNaTela: null }) }, ruim ? 6000 : 3000) }
/** Aviso com um botão, que some quando o prazo dele acaba. */
export function naTelaCom(texto: string, nome: string, f: () => void, ms: number) { const n = ++nAviso, some = () => { if (s.avisoNaTela?.n === n) por({ avisoNaTela: null }) }; por({ avisoNaTela: { texto, ruim: false, n, acao: { nome, f: () => { some(); f() } } } }); setTimeout(some, ms) }
export const falhou = (e: unknown) => dizerNaTela((e as Error).message, true)

type Ouvinte = (m: { ev: string } & Record<string, unknown>, pc: string) => void
const ouvintes = new Set<Ouvinte>()
export const aoEvento = (f: Ouvinte) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }
const espalhar = (m: { ev: string } & Record<string, unknown>, pc: string) => { for (const f of ouvintes) f(m, pc) }

const ligacoes = new Map<string, Ligacao>()
let fixa: CryptoKeyPair
const guardarPcs = () => gravar('pcs', s.pcs.map(({ id, nome, publica, codigo }) => ({ id, nome, publica, codigo })))
let guardando: ReturnType<typeof setTimeout> | undefined
/** A última situação, para abrir mostrando algo mesmo com os dois desligados. */
const guardarDados = () => { clearTimeout(guardando); guardando = setTimeout(() => { gravar('dados', s.pcs.map(({ id, dados, lido }) => ({ id, lido, dados: dados && { ...dados, cartoes: dados.cartoes.slice(0, 20) } }))).catch(() => {}) }, 1500) }

const comPc = <T,>(l: T[], pc: string) => l.map((x) => ({ ...x, pc }))
async function reler(id: string) {
  const l = ligacoes.get(id); if (l?.estado !== 'ligado') return
  try {
    const d = await l.pedir('estado') as Dados
    noPc(id, () => ({ dados: { ...d, terminais: comPc(d.terminais, id), cartoes: comPc(d.cartoes, id) }, lido: Date.now(), nucleo: true })); guardarDados()
  } catch { noPc(id, () => ({ nucleo: false })) }
}
export const relerTudo = () => Promise.all(s.pcs.map((c) => reler(c.id)))
const trocar = <T extends { id: string }>(l: T[], x: T, naFrente = false) => (l.some((y) => y.id === x.id) ? l.map((y) => (y.id === x.id ? x : y)) : naFrente ? [x, ...l] : [...l, x])
function chegou(id: string, m: { ev: string } & Record<string, unknown>) {
  const d = (f: (d: Dados) => Partial<Dados>) => noPc(id, (c) => (c.dados ? { dados: { ...c.dados, ...f(c.dados) }, lido: Date.now() } : {}))
  if (m.ev === 'nucleo') { noPc(id, () => ({ nucleo: !!m.ligado })); if (m.ligado) reler(id).then(() => soltarFila(id)) }
  if (m.ev === 'terminal') d((x) => ({ terminais: trocar(x.terminais, { ...(m.t as Terminal), pc: id }) }))
  if (m.ev === 'sumiu') d((x) => ({ terminais: x.terminais.filter((t) => t.id !== m.t) }))
  if (m.ev === 'cartao') d((x) => ({ cartoes: trocar(x.cartoes, { ...(m.c as Cartao), pc: id }, true) }))
  if (m.ev === 'cartaoSumiu') d((x) => ({ cartoes: x.cartoes.filter((c) => c.id !== m.id) }))
  if (m.ev === 'uso') d(() => ({ uso: m.agentes as Agente[] }))
  if (m.ev === 'recado' && !s.demo) dizerNaTela(String(m.texto))
  guardarDados(); if (!s.demo || m.ev === 'conversa') espalhar(m, id)
}
function ligar(c: { id: string; nome: string; publica: string; codigo: string; segredo?: string }, aoParear?: (c: { publica: string; codigo: string; nome: string }) => void, aoRecusar?: () => void) {
  ligacoes.get(c.id)?.fechar()
  const l = new Ligacao({
    endereco: location.origin, fixa, computador: c, aparelho: nomeDoAparelho(), visivel: () => !document.hidden,
    aoEvento: (m: { ev: string }) => chegou(c.id, m as { ev: string } & Record<string, unknown>),
    aoEstado: (e: EstadoDoFio) => { if (aoRecusar && (e === 'recusado' || e === 'desligado')) aoRecusar(); noPc(c.id, () => ({ estado: e, desde: l.desde, ...(l.nome && { nome: l.nome }), nucleo: l.nucleo ?? false })); if (e === 'ligado') { clearTimeout(denovo.get(c.id)?.relogio); denovo.delete(c.id); guardarPcs(); reler(c.id).then(() => soltarFila(c.id)); religarAvisos(c.id) } },
    aoParear: async (n: { publica: string; codigo: string; nome: string }) => { aoParear?.(n) },
  })
  ligacoes.set(c.id, l); l.ligar(); return l
}
const nomeDoAparelho = () => { const m = navigator.userAgent.match(/Android[^;]*;\s*([^;)]+?)(?: Build|\))/); return m && m[1] !== 'K' ? m[1] : /Android/.test(navigator.userAgent) ? 'Celular Android' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : 'Navegador' }

export async function comecar() {
  fixa = (await ler<CryptoKeyPair>('fixa')) ?? await novaChave()
  await gravar('fixa', fixa); navigator.storage?.persist?.().catch(() => {})
  const pcs = (await ler<Computador[]>('pcs')) ?? [], dados = (await ler<{ id: string; dados: Dados | null; lido: number }[]>('dados')) ?? []
  por({ pronto: true, fila: ((await ler<NaFila[]>('fila')) ?? []).map((f) => ({ ...f, n: f.n ?? crypto.randomUUID() })), pcs: pcs.map((c) => ({ ...c, estado: 'conectando', desde: null, nucleo: false, dados: null, lido: 0, ...dados.find((d) => d.id === c.id) })) })
  for (const c of pcs) ligar(c)
  const olhar = () => { for (const l of ligacoes.values()) { if (!document.hidden) l.acordar(); if (l.estado === 'ligado') l.pedir('visivel', { sim: !document.hidden }).catch(() => {}) } }
  document.addEventListener('visibilitychange', olhar); addEventListener('online', olhar)
  // Guardou o telefone: o Android para os relógios, e o que esperava o Desfazer não iria. Vai já.
  const guardou = () => { if (document.hidden) prazo.ja() }; document.addEventListener('visibilitychange', guardou); addEventListener('pagehide', () => prazo.ja())
}

/** O que veio no QR: chave do computador, código de uma vez só, segredo e o resumo com que ele se apresenta ao ponto. */
export async function parear(qr: string) {
  const [publica, codigo, segredo, resumo] = qr.split('.')
  if (![[publica, 87], [codigo, 43], [segredo, 22], [resumo, 43]].every(([v, n]) => typeof v === 'string' && v.length === n && /^[\w-]+$/.test(v as string)) || de64(publica).length !== 65) return dizerNaTela('Esse QR não é da Fay, ou veio cortado. Gere outro no computador.', true)
  const id = await idDe(publica); por({ pareando: 'Ligando ao computador' })
  // Um computador já pareado apresenta o novo ao ponto de encontro. Com o primeiro isso não é preciso.
  for (const c of s.pcs) if (c.id !== id) await fetch('/api/matricular', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ computador: id, resumo, por: { computador: c.id, codigo: c.codigo } }) }).catch(() => {})
  let feito = false
  const desistir = (porque: string) => {
    // Outra leitura do mesmo computador já tomou o lugar: esta não pode derrubá-la.
    if (feito || ligacoes.get(id) !== minha) return
    feito = true; minha.fechar(); ligacoes.delete(id); const antigo = s.pcs.find((c) => c.id === id); if (antigo) ligar(antigo); por({ pareando: null }); dizerNaTela(porque, true)
  }
  const minha = ligar({ id, nome: '', publica, codigo, segredo }, (n) => {
    feito = true
    const novo: Computador = { id, nome: n.nome, publica, codigo: n.codigo, estado: 'conectando', desde: null, nucleo: false, dados: null, lido: 0 }
    por({ pareando: null, pcs: [...s.pcs.filter((c) => c.id !== id), novo] }); guardarPcs(); dizerNaTela(`Pareado com o ${n.nome}.`)
  }, () => setTimeout(() => desistir('Esse link já foi usado ou venceu. Cada um serve para um celular só: gere outro no computador, ou peça a quem mandou.')))
  setTimeout(() => desistir('O computador não atendeu. Veja se ele está ligado, com a Fay aberta, e tente com um QR novo.'), 45000)
}
export async function esquecer(id: string) { ligacoes.get(id)?.fechar(); ligacoes.delete(id); por({ pcs: s.pcs.filter((c) => c.id !== id), fila: s.fila.filter((f) => f.pc !== id) }); await guardarPcs(); guardarDados() }

// ---------- pedir ----------
const NA_DEMO = new Set(['ouvir', 'prepararVoz', 'dizer', 'demonstrar'])
export function pedir<T = null>(pc: string, op: string, a?: unknown, prazo?: number): Promise<T> {
  // Na demonstração nada alcança os terminais, seja qual for a tela que peça.
  if (s.demo && !NA_DEMO.has(op)) return demonstracao.pedir(op, a) as Promise<T>
  const l = ligacoes.get(pc); if (!l) return Promise.reject(new Error('Esse computador não está pareado.'))
  return (l.pedir(op, a, prazo) as Promise<T>).catch((e: Error) => { throw /não se faz pelo celular/.test(e.message) ? new Error(`A FAY do ${l.nome} é de antes desta função. Atualize lá e reabra a janela.`) : e })
}
/** Quem ouve e fala: o computador do assunto, se estiver ligado; senão, qualquer um. */
export const quemAtende = (preferido?: string | null) => { const l = s.pcs.filter((c) => c.estado === 'ligado' && c.nucleo); return (l.find((c) => c.id === preferido) ?? l[0])?.id ?? null }

const guardarFila = (fila: NaFila[]) => { por({ fila }); return gravar('fila', fila).catch(() => {}) }
export const tirarDaFila = (f: NaFila) => guardarFila(s.fila.filter((x) => x.n !== f.n))
/** Tirar é na hora, com volta: o texto pode ser longo, e as fotos vão junto. */
export function descartarDaFila(f: NaFila) { tirarDaFila(f); naTelaCom('Recado descartado.', 'Desfazer', () => guardarFila([...s.fila, f].sort((a, b) => a.quando - b.quando)), 8000) }
/** Os guardados cujo terminal foi fechado. Só com o computador à vista: a última situação guardada pode ser velha. */
export const semTerminal = (x: Situacao) => (x.demo ? [] : x.fila.filter((f) => { const c = x.pcs.find((c) => c.id === f.pc); return c?.estado === 'ligado' && c.nucleo && !!c.dados && !c.dados.terminais.some((t) => t.id === f.t) }))
/** Vai para o aparelho antes de ir ao computador, e só sai com a confirmação: o Android encerra o aplicativo no meio do envio, e a ligação
    às vezes já morreu sem se saber (vistoria de 25/12/2026). `guardado`: não deu agora, e vai sozinho. Dá erro só se o computador recusou. */
export async function mandar(t: Terminal, texto: string, arquivos: File[] = [], falado = false) {
  if (s.demo) { if (arquivos.length) throw new Error('Isso não entra na demonstração.'); await demonstracao.pedir('recado', { t: t.id, texto }); return 'foi' as const }
  const c = s.pcs.find((x) => x.id === t.pc), ligado = c?.estado === 'ligado'
  // Computador que ainda não foi atualizado não conhece o número: com ele, uma tentativa só, como sempre foi.
  if (ligado && !c?.dados?.numera) { await entregarJa(t, texto, arquivos, falado); return 'foi' as const }
  const f: NaFila = { n: crypto.randomUUID(), pc: t.pc, t: t.id, texto, quando: Date.now(), ...(arquivos.length && { arquivos }), ...(falado && { falado }) }
  await guardarFila([...s.fila, f])
  if (ligado) await soltarFila(t.pc, f)
  return s.fila.some((x) => x.n === f.n) ? 'guardado' as const : 'foi' as const
}
/** O recado cujo terminal foi fechado vai para outro. É outra entrega: leva outro número. */
export function mudarDestino(f: NaFila, t: Terminal) { const { erro: _e, ...x } = f; guardarFila(s.fila.map((y) => (y.n === f.n ? { ...x, n: crypto.randomUUID(), pc: t.pc, t: t.id } : y))); return soltarFila(t.pc) }
async function entregarJa(t: Terminal, texto: string, arquivos: File[] = [], falado = false, n?: string) {
  if (t.estado === 'dormindo') await pedir(t.pc, 'acordar', { t: t.id }, 60000)
  const anexos = await subir(t.pc, arquivos); await pedir(t.pc, 'recado', recadoDoCelular(t.id, texto, { anexos, n, falado }))
}
const denovo = new Map<string, { relogio: ReturnType<typeof setTimeout>; vezes: number }>()
/** `direto`: o que ele acabou de mandar. Recusado, volta para quem mandou, em vez de ficar na fila com o motivo. */
async function soltarFila(pc: string, direto?: NaFila) {
  const computador = () => s.pcs.find((c) => c.id === pc), terminal = (t: string) => computador()?.dados?.terminais.find((x) => x.id === t), ligado = () => computador()?.estado === 'ligado'
  let recusa: Error | null = null, semDono = 0, parou: unknown = null
  // Cada terminal tem a sua vez: um arquivo grande para um não segura o recado do outro.
  await Promise.all([...new Set(s.fila.filter((f) => f.pc === pc).map((f) => f.t))].map(async (t) => {
    try {
      semDono += (await soltar<NaFila>({ chave: pc + ' ' + t, fila: () => s.fila.filter((x) => x.pc === pc && x.t === t), tem: () => !!terminal(t), ligado, tirar: tirarDaFila,
        entregar: async (f) => { const x = terminal(t); if (!x) throw new Error('Esse terminal foi fechado.'); await entregarJa(x, f.texto, f.arquivos, f.falado, f.n); if (f.n !== direto?.n) dizerNaTela(`O recado guardado foi para ${x.projeto.nome}.`) },
        recusado: (f, e) => { if (f.n === direto?.n) { recusa = e; tirarDaFila(f) } else if (f.erro !== e.message) { guardarFila(s.fila.map((x) => (x.n === f.n ? { ...x, erro: e.message } : x))); dizerNaTela(`O recado guardado não foi para ${terminal(t)?.projeto.nome}: ${e.message}`, true) } } })).semTerminal
    } catch (e) { parou = e }
  }))
  if (semDono && semTerminal(s).length) dizerNaTela('Um recado guardado ficou sem terminal. Escolha outro na tela Agora.', true)
  // Ligado e sem resposta: ninguém tentaria de novo. Quatro vezes, cada vez mais longe, para uma foto grande não gastar a internet dele
  // em laço; depois disso, na próxima ligação.
  const d = denovo.get(pc); clearTimeout(d?.relogio)
  if (!parou) denovo.delete(pc)
  else if (ligado() && computador()?.dados?.numera && (d?.vezes ?? 0) < 4) { const vezes = (d?.vezes ?? 0) + 1; denovo.set(pc, { vezes, relogio: setTimeout(() => soltarFila(pc), 5000 * 3 ** (vezes - 1)) }) }
  if (recusa) throw recusa
}
/** O recado com segundos de Desfazer. O prazo mora aqui, e não na tela: sair dela cancelava o envio, calado (vistoria de 24/12/2026). */
export const prazo = criarPrazo()

// ---------- mostrar a outras pessoas ----------
export const visiveis = (x: Situacao): Computador[] => (x.demo ? demonstracao.pcs() : x.pcs)
export function mostrar(sim: boolean) { if (sim) demonstracao.comecar(() => por({}), espalhar); else demonstracao.parar(); por({ demo: sim }) }

// ---------- aviso com o aplicativo fechado ----------
export const temAviso = () => 'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined'
export async function ligarAvisos() {
  if (!temAviso()) throw new Error('Este navegador não recebe avisos. Use o Chrome.')
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Os avisos estão bloqueados para a Fay nas configurações do Android.')
  const r = await navigator.serviceWorker.ready, { chave } = await fetch('/api/vapid').then((x) => x.json()) as { chave: string }
  await (await r.pushManager.getSubscription())?.unsubscribe()
  // O serviço de avisos do navegador leva uns 25 s na primeira vez, e às vezes não responde nem recusa.
  await Promise.race([r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: de64(chave) as BufferSource }), new Promise((_, nao) => setTimeout(() => nao(new Error('O serviço de avisos do Google não respondeu. Tente de novo daqui a pouco.')), 60000))])
  await Promise.all(s.pcs.map((c) => religarAvisos(c.id)))
}
export async function desligarAvisos() { const r = await navigator.serviceWorker.ready; await (await r.pushManager.getSubscription())?.unsubscribe(); await Promise.allSettled(s.pcs.map((c) => ligacoes.get(c.id)?.pedir('desinscrever'))) }
export const avisosLigados = async () => temAviso() && Notification.permission === 'granted' && !!(await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())
/** O navegador troca o endereço do aviso sem dizer: a cada ligação ele é contado de novo. */
async function religarAvisos(pc: string) { try { const sub = temAviso() && await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (sub) await ligacoes.get(pc)?.pedir('inscrever', { sub: sub.toJSON() }) } catch { /* na próxima ligação tenta de novo */ } }
