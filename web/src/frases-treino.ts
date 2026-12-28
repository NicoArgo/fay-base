// O que o anel diz enquanto a voz treina: o passo de verdade, alternado com uma explicação do que está acontecendo (puro).
export type Treino = { modo: boolean; espera: number; instalado: boolean; fase: 'base' | 'espera' | 'treinando' | 'parou' | 'outro' | 'pronto' | 'desligado'; motivo: string | null; volta: number | null; voltas: number | null; porVolta: number | null; salvo: number | null; quando: number }
export type Legenda = { quem: string; texto: string; progresso: number; ativo: boolean }

/** Cada frase fica este tempo na tela: dá para ler de longe, sem virar letreiro. */
export const TROCA = 20e3
/** Ele voltou e o treino parou: o anel ainda diz onde parou por este tempo, e some. */
export const DESPEDIDA = 10e3

const SEMPRE = [
  'Uma volta é ouvir todas as frases uma vez e corrigir um pouco o jeito de falar.',
  'Salvo o ponto de 10 em 10 voltas. Se a luz cair, perco no máximo dez.',
  'A placa está toda aqui. Eu falo sem ela, então nem se nota.',
  'Não aprendo palavra nova. Aprendo a soar como eu mesma, só que mais leve.',
  'Cada frase é comparada com a gravação original. A diferença é o que eu corrijo.',
  'Desta vez tem pergunta de sobra. Antes eu perguntava como quem afirma.',
  'Gravei tudo de novo, com calma. A pressa era herança.',
]
const COMECO = [
  'No começo eu soo como outra pessoa imitando a minha voz. Melhora.',
  'As primeiras voltas acertam o timbre. A entonação vem depois.',
]
const MEIO = [
  'Agora é a parte lenta: a melhora de cada volta já não se ouve, mas soma.',
  'O meio do caminho é onde ninguém aplaude.',
]
const FIM = [
  'Daqui em diante é acabamento: chiado, respiração, fim de frase.',
  'Falta pouco. Tente não abrir um jogo agora.',
]

export const progressoDe = (t: Treino) => (t.volta && t.voltas ? Math.min(1, t.volta / t.voltas) : 0)
/** "13 h", "40 min": sem fingir precisão que o ritmo de uma volta não dá. */
export function falta(t: Treino): string | null {
  if (!t.volta || !t.voltas || !t.porVolta) return null
  const s = (t.voltas - t.volta) * t.porVolta
  return s >= 5400 ? `${Math.round(s / 3600)} h` : s >= 60 ? `${Math.max(1, Math.round(s / 60))} min` : 'menos de um minuto'
}
function passo(t: Treino, n: number): string {
  if (!t.volta) return 'Carregando o que já aprendi até aqui.'
  const f = falta(t), l = [
    `Volta ${t.volta} de ${t.voltas}` + (t.porVolta ? `, ${Math.round(t.porVolta)} s cada.` : '.'),
    ...(f ? [`Faltam umas ${f} nesse ritmo.`] : []),
    ...(t.salvo ? [`Último ponto salvo: volta ${t.salvo}.`] : []),
  ]
  return l[n % l.length]
}
function explica(t: Treino, n: number): string {
  const p = progressoDe(t), l = [...(p < 0.15 ? COMECO : p > 0.8 ? FIM : p > 0.4 && p < 0.6 ? MEIO : []), ...SEMPRE]
  return l[n % l.length]
}

/** O que o anel mostra agora, ou null quando não é hora dele. Fora do modo treino só aparece treinando, e na despedida. */
export function legendaDoTreino(t: Treino | null, agora: number): Legenda | null {
  if (!t || !t.instalado) return null
  const progresso = progressoDe(t), vez = Math.floor(agora / TROCA)
  if (t.fase === 'treinando') return { quem: t.modo ? 'Modo treino' : 'Treinando a voz', texto: vez % 2 ? explica(t, vez >> 1) : passo(t, vez >> 1), progresso, ativo: true }
  if (t.fase === 'parou' && t.motivo === 'voltou' && !t.modo) {
    if (agora - t.quando > DESPEDIDA) return null
    return { quem: 'Treino parado', texto: 'Você voltou e eu larguei a placa' + (t.volta ? ` na volta ${t.volta}` : '') + '.' + (t.salvo ? ` Sigo da volta ${t.salvo}, que está salva.` : ''), progresso, ativo: false }
  }
  if (!t.modo) return null
  const texto = t.fase === 'pronto' ? 'O treino terminou.' : t.fase === 'outro' ? 'O treino está com o outro computador.' : t.fase === 'base' ? 'Ainda preparando as frases da base.'
    : t.fase === 'parou' ? 'Tropecei e tento de novo em instantes.' : t.fase === 'desligado' ? 'Ligando o treino.' : 'Esperando a placa livrar para começar.'
  return { quem: 'Modo treino', texto, progresso, ativo: false }
}
