import type { NomeDeIcone } from './icones'
export type Estado = 'iniciando' | 'pronto' | 'trabalhando' | 'espera' | 'terminou' | 'erro' | 'dormindo'
export type Projeto = { pasta: string; nome: string; cor: string }
export type ProjetoListado = { pasta: string; nome: string; cor: string | null; usado: number; mexido: number }
export type TerminalDados = {
  id: string; tipo: string; convidado?: string; agente?: string; avisa?: boolean; puro?: boolean; projeto: Projeto; cwd: string; conversa: string | null; titulo: string
  /** o título foi dado pelo dono, e não pela conversa */
  nomeado?: boolean
  par?: { modo: 'revisar' | 'passar'; de: string; nome: string; devolvido?: boolean }; parou?: string | null
  estado: Estado; motivo: string; pedido: string; desde: number; criado: number; recados?: string[]; fala?: string; dita?: string | null; modelo?: string | null; cheio?: number | null
  /** O que o Git disse ao abrir ou ao terminar, entre os dois computadores. */
  git?: string | null
}
export type Cota = { grupo: string; sobre?: string; nome: string; usado: number | null; volta: number | null }
export type Agente = { id: string; nome: string; cotas: Cota[]; lido: number | null; erro: string | null; semCota?: boolean; semConta?: boolean; modelos: { nome: string; respostas: number; novo: number; relido: number; escrito: number }[] | null }
export type Externa = { conversa: string; nome: string; cwd: string; status: string }
export type Conversa = { id: string; titulo: string; cwd: string; projeto: string | null; mexido: number; aberta: boolean }
export type Veredito = 'aprovado' | 'rejeitado' | null
export type Cartao = {
  id: string; tipo: 'imagem' | 'pagina' | 'comparacao' | 'link' | 'paleta' | 'texto' | 'nota' | 'video' | 'audio' | 'pilha'; titulo: string; nota: string
  terminal: string | null; projeto: Projeto | null; versao: number; veredito: Veredito; criado: number
  respostas: { quando: number; veredito: Veredito; comentario: string; versao: number; risco?: string; por?: 'fay' }[]
  x: number; y: number; w: number; h: number; z?: number
  arquivo?: string; arquivo2?: string; pagina?: string; endereco?: string; cores?: string[]; texto?: string
  /** Só nas notas: o cartão a que o balão está preso, e a cor. */
  preso?: string | null; cor?: string | null
  liga?: { para: string; rotulo: string }[]
  /** O cartão colapsado em que este está guardado: enquanto houver, ele não se desenha. */
  pilha?: string
  /** Quando foi arquivado: fora da tela, com tudo guardado. */
  arquivado?: number
  /** A versão que o dono compartilhou com o Covil. */
  covil?: number
}
export type VersaoDeImagem = { arquivo: string; quando: number; ms?: number; prompt: string; formato: string | null; mudou?: boolean; salvo?: string; custo?: number; certo?: boolean }
export type PromptDeImagem = { id: string; projeto: { pasta: string; nome: string; cor: string | null }; lista: string; titulo: string; prompt: string; formato: string | null; nota: string; opcional: boolean; refs: string[]; estado: 'parado' | 'fila' | 'gerando' | 'falha'; tamanho?: '1K' | '2K'; preco?: number; pagar?: number; /** a vez na fila */ pediu?: number; erro: string | null; versoes: VersaoDeImagem[]; escolhida: string | null; /** o que um terminal mandou depois, sem passar por cima do que o dono mudou */ sugestao?: { prompt: string; formato: string | null; refs: string[]; quando: number } }
export type VersaoDeFala = { arquivo: string; quando: number; texto: string; voz: string; /** null: o ElevenLabs não disse */ creditos: number | null; salvo?: string }
export type Fala = { id: string; personagem: string; lista: string; titulo: string; texto: string; nota: string; custa: number; estado: 'parado' | 'fila' | 'gerando' | 'falha'; erro: string | null; versoes: VersaoDeFala[]; escolhida: string | null }
export type Personagem = { id: string; nome: string; projeto: { pasta: string; nome: string; cor: string | null }; voz: { id: string; nome: string } | null; /** 0 solta, 1 firme */ estabilidade: number; candidatas: { nome: string; nota: string; descricao: string }[]; amostra: string; provas: { arquivo: string; descricao: string }[] }
/** O que não se leu é null, nunca zero. */
export type ContaDeVoz = { plano: string | null; usado: number | null; limite: number | null; volta: number | null; vozes: number | null; cabem: number | null; cobraExtra: boolean; lida: number }
export type NasVozes = { temChave: boolean; conta: ContaDeVoz | null; parou: string | null; criando: boolean; personagens: Personagem[]; itens: Fala[] }
export type VozDaConta = { id: string; nome: string; minha: boolean; diz: string; temAmostra: boolean }
export type NasImagens = { itens: PromptDeImagem[]; pausa: { motivo: string; ate: number | null } | null; sozinha: boolean; pronto: boolean; cota?: { usadas: number; limite: number; volta: number | null; acabou: boolean }; paga?: ImagemPaga }
/** Em dólar. `pode`: há chave e a cota do plano acabou. */
export type ImagemPaga = { temChave: boolean; teto: number; mes: number; ilegivel: boolean; preco: string; pode: boolean }
export type NoTermux = { existe: boolean; sozinho: boolean; estado: 'sem' | 'desligado' | 'fora' | 'longe' | 'fechado' | 'ligado' }
export type NoCelular = { endereco?: string; situacao: 'desligado' | 'conectando' | 'conectado' | 'sem-rede'; erro: string; avisar: 'longe' | 'sempre' | 'nunca'; minutos: number; nomes: boolean; pareando: number | null; convidando?: string | null; aparelhos: { id: string; nome: string; criado: number; visto: number | null; avisa: boolean; ligado: boolean; convidado?: { id: string; nome: string; projeto: string } | null }[] }
export type NoCovil = { temEndereco?: boolean; ligado: boolean; temChave: boolean; memoria: boolean; outros: boolean; situacao: 'desligado' | 'conectando' | 'conectado' | 'sem-rede' | 'chave' | 'desligado-la' | 'outro-lugar'; hoje: number; teto: number; /** segundos que a pérola fica à vista antes de ir; núcleo antigo não diz */ espera?: number }
/** A tirada que espera o dono vê-la antes de ir ao Covil. */
export type Perola = { id: string; texto: string }
export type Licao = { id: string; tipo: 'jeito' | 'humor' | 'preferencia'; licao: string; dias: number; provas: { quando: number; onde: string | null; trecho: string }[]; fixo: boolean; mudou: number; vale: boolean }
export type Aprendizado = { ligado: boolean; ultima: number; erro: string | null; ocupado: boolean; itens: Licao[] }
/** Os três passos de uma fala: quantos rodam agora, quanto levou o último e com que modelo. Sem medida é null, nunca zero. */
export type Passo = { agora: number; ms: number | null; quando: number | null; como: string | null }
export type Passos = { ouvir: Passo; pensar: Passo; falar: Passo }
export type Evento =
  | { ev: 'vozes'; v: NasVozes } | { ev: 'imagens'; i: NasImagens } | { ev: 'cartao'; c: Cartao } | { ev: 'cartaoSumiu'; id: string }
  | { ev: 'dados'; t: string; d: string } | { ev: 'terminal'; t: TerminalDados } | { ev: 'sumiu'; t: string }
  | { ev: 'uso'; agentes: Agente[]; avisos: string[] }
  | { ev: 'perola'; p: Perola } | { ev: 'externas'; externas: Externa[] } | { ev: 'caiu' } | { ev: 'atualizacao'; erro: string | null } | { ev: 'covil'; c: NoCovil } | { ev: 'termux'; m: NoTermux } | { ev: 'celular'; c: NoCelular } | { ev: 'aprendizado'; a: Aprendizado } | { ev: 'passos'; passos: Passos } | { ev: 'atalho'; qual: 'voz' | 'gravar' | 'treino'; hora?: number } | { ev: 'treino'; treino: import('./frases-treino').Treino } | { ev: 'recado'; texto: string } | { ev: 'fala'; t: string; texto: string } | { ev: 'conversa'; n: number; frase: string } | { ev: 'ir'; t: string } | { ev: 'tecla'; qual: 'toque' | 'segurou' | 'soltou' | 'junto' }

declare global {
  interface Window {
    fay: { mac?: boolean; pedir(op: string, a?: unknown): Promise<{ r?: unknown; erro?: string }>; aoEvento(f: (m: Evento) => void): () => void; caminhoDe(f: File): string }
  }
}

export async function pedir<T = null>(op: string, a?: unknown): Promise<T> {
  const { r, erro } = await window.fay.pedir(op, a)
  if (erro) throw new Error(erro === 'Pedido desconhecido.' ? NUCLEO_ANTIGO : erro)
  return r as T
}
/** Janela nova com núcleo de antes. Dito uma vez só, aqui: tela a tela, uma esqueceu e ficou preta (dono, 25/12/2026). O botão Atualizar vem junto,
    em `Falha` (Pecas.tsx) e nos recados. */
export const NUCLEO_ANTIGO = 'A janela é nova, mas o núcleo ainda é o de antes e não conhece isto. Falta atualizar.'
export const PEDIR_ATUALIZACAO = 'fay-atualizar'
export const abrirAtualizacao = () => window.dispatchEvent(new Event(PEDIR_ATUALIZACAO))

export const PALAVRA: Record<Estado, string> = {
  iniciando: 'Abrindo', pronto: 'Pronto', trabalhando: 'Trabalhando', espera: 'Espera você', terminou: 'Terminou', erro: 'Parou com erro', dormindo: 'Dormindo',
}
export const ICONE_DO_ESTADO: Record<Estado, NomeDeIcone> = { iniciando: 'iniciando', pronto: 'pronto', trabalhando: 'trabalhando', espera: 'espera', terminou: 'terminou', erro: 'erro', dormindo: 'dormindo' }
export const iconeDoTipo = (t: { tipo: string; puro?: boolean; convidado?: string }): NomeDeIcone => (t.tipo === 'claude' || t.convidado ? (t.puro ? 'puro' : 'claude') : t.tipo === 'agy' ? 'antigravity' : t.tipo === 'opencode' ? 'opencode' : 'shell')
/** Quem está parado por sua causa vem antes de quem só terminou; empate, quem espera há mais tempo. */
const PESO: Partial<Record<Estado, number>> = { espera: 0, erro: 1, terminou: 2 }
export const precisaDeVoce = (t: TerminalDados) => t.estado in PESO && (!t.convidado || (t.estado === 'espera' && t.motivo.startsWith('Abriu e espera')))
export const naFila = (ts: TerminalDados[]) => ts.filter(precisaDeVoce).sort((a, b) => PESO[a.estado]! - PESO[b.estado]! || a.desde - b.desde)
/** Sem conversa guardada não há o que reabrir depois de reiniciar. A mesma regra do núcleo (`em_uso.mjs`), e um teste compara as duas. */
export const naoVolta = (t: Pick<TerminalDados, 'estado' | 'conversa'>) => t.estado !== 'dormindo' && !t.conversa
export const nomeDe = (t: TerminalDados) => t.titulo || t.pedido || (t.convidado ? 'Convidado' : t.tipo !== 'claude' ? t.agente ?? t.tipo : t.puro ? 'Claude puro' : 'Conversa nova')

export function haQuanto(ms: number, agora = Date.now()) {
  const m = Math.floor((agora - ms) / 60000)
  if (m < 1) return 'agora'
  if (m < 60) return `há ${m} min`
  if (m < 60 * 24) return `há ${Math.floor(m / 60)} h`
  const d = Math.floor(m / 1440)
  return d === 1 ? 'há 1 dia' : `há ${d} dias`
}
