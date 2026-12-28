// O que fazer com uma frase falada: um comando da FAY, ou um pedido para um terminal. Puro, para o teste cobrir.
export type Alvo = { id: string; projeto: string; pasta: string; titulo: string; dormindo: boolean; desde: number; cor?: string }
/** `atual`: o que está na tela. `destino`: o que acabou de falar, e a quem ele responde sem precisar dizer o nome. */
export type Contexto = { terminais: Alvo[]; projetos: { pasta: string; nome: string }[]; atual: string | null; destino?: string | null }
/** pasta null: o projeto que está na frente; casa: a pasta pessoal. */
export type Abrir = { acao: 'abrir'; pasta: string | null; nome: string; tipo: 'claude' | 'agy' | 'opencode' | 'shell'; puro: boolean; casa?: boolean }
export type Comando =
  | { acao: 'escrever'; t: string; texto: string } | { acao: 'semDestino'; texto: string } | { acao: 'ir'; t: string } | Abrir | { acao: 'naoAchei'; nome: string }
  | { acao: 'terminais' | 'dividido' | 'quadro' | 'imagens' | 'vozes' | 'cardapio' | 'mosaico' | 'fila' | 'repetir' | 'calar' | 'gravar' | 'memoria' | 'dentro' | 'uso' | 'computador' | 'agentes' | 'conversar' | 'revisar' | 'passar' | 'devagar' }

const limpa = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Distância de até um erro: "Jardim" ouvido "Jardin". Só em nome de 5 letras ou mais, para não confundir curtos. */
export function quase(a: string, b: string) {
  if (a === b) return true
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
}

/** Tira o nome do começo da frase; devolve o resto com a escrita original, ou null se não começa por ele. */
function semNome(frase: string, nome: string): string | null {
  const n = limpa(nome).split(' ').filter(Boolean)
  if (!n.length) return null
  const palavras = [...frase.matchAll(/[\p{L}\p{N}]+/gu)]
  if (palavras.length < n.length || !n.every((p, i) => quase(limpa(palavras[i][0]), p))) return null
  const ultima = palavras[n.length - 1]
  return frase.slice(ultima.index + ultima[0].length).replace(/^[\s,.:;!?-]+/, '')
}

const FIXOS: [RegExp, Comando][] = [
  [/^(mostra|mostrar|abre|abrir|ver)( o| so o)? quadro$/, { acao: 'quadro' }],
  [/^(mostra|mostrar|abre|abrir|ver)( as| so as)? imagens$/, { acao: 'imagens' }],
  [/^(mostra|mostrar|abre|abrir|ver)( o modo| as)? vozes$/, { acao: 'vozes' }],
  [/^(mostra|mostrar|abre|abrir|ver)( o)? cardapio( visual)?$/, { acao: 'cardapio' }],
  [/^(mostra|mostrar|abre|abrir|ver)( os| so os)? terminais$/, { acao: 'terminais' }],
  [/^(tela dividida|divide a tela|dividir a tela|lado a lado)$/, { acao: 'dividido' }],
  [/^((mostra|ver|abre) (tudo|todos|o mosaico)|mosaico)$/, { acao: 'mosaico' }],
  [/^(quem (precisa de mim|esta me esperando|me espera)|o que (precisa de mim|falta))$/, { acao: 'fila' }],
  [/^((repete|repetir|repita|fala de novo|le de novo|de novo)( (que )?(eu )?nao entendi)?|(eu )?nao entendi( nada)?)$/, { acao: 'repetir' }],
  [/^(para|pare|para de falar|silencio|quieta|chega)$/, { acao: 'calar' }],
  [/^((fala|repete|repetir|repita|de novo)( so que| mas)? )?(mais|bem) devagar$/, { acao: 'devagar' }],
  [/^(grava|gravar|comeca a gravar)( a)? tela$/, { acao: 'gravar' }],
  [/^(abre|abrir|mostra)( a)? memoria$/, { acao: 'memoria' }],
  [/^(como (voce|ce) funciona|((abre|abrir|mostra|ver) )?(a fay |voce )?por dentro)$/, { acao: 'dentro' }],
  [/^((pede|pedir|quero|da|chama) )?(uma |a )?segunda opiniao$/, { acao: 'revisar' }],
  [/^(passa|passar|passe)( a| essa| esta)? tarefa( (pra|para) (outro|outro agente))?$/, { acao: 'passar' }],
  [/^((vamos|quero|bora) (conversar|trocar (uma )?ideia)( com voce)?|modo conversa|(abre|comeca|inicia)( a| uma)? conversa)$/, { acao: 'conversar' }],
  [/^(abre|abrir|mostra|ver)( o| os)? (painel )?(de |dos )?(sub)?agentes$/, { acao: 'agentes' }],
  // Por voz só abre a janela: apagar e encerrar pedem o clique, com o comando à vista.
  [/^(abre|abrir|mostra|ver)( o| a| os)? (computador|disco|limpeza( do disco)?|programas abertos)$/, { acao: 'computador' }],
  [/^((abre|abrir|mostra|ver)( o| a)? (uso|cotas?)|quanto (resta|sobrou|falta)( da| de)?( minha)? cota)$/, { acao: 'uso' }],
]

/** Só dentro do modo conversa. */
export function comandoDaConversa(frase: string): 'pedido' | 'encerrar' | null {
  const d = limpa(frase).replace(/^fay | fay$/g, '')
  if (/^(?:(?:pode )?(?:virar?|faz(?:er)?|monta(?:r)?|cria(?:r)?|escreve(?:r)?)|(?:pode )?transforma(?:r)?(?: isso)? em)(?: isso)?(?: o| um)? pedido(?: agora)?$/.test(d)) return 'pedido'
  if (/^(?:tchau|(?:encerra|encerrar|termina|fecha|chega de)(?: a| essa| de)? ?conversa|era so isso)$/.test(d)) return 'encerrar'
  return null
}
/** Mais de dois terços das palavras são as que ela acabou de dizer: é a caixa de som entrando no microfone. */
export function pareceEco(ouvida: string, dela: string) {
  const o = limpa(ouvida).split(' ').filter(Boolean), d = new Set(limpa(dela).split(' '))
  return o.length >= 3 && o.filter((p) => d.has(p)).length / o.length > 2 / 3
}

/** "Abre um terminal com Claude Code puro no Jardim". Devolve null se a frase não for só isso: aí é pedido para o Claude. */
export function pedidoDeAbrir(dita: string, c: Contexto): Comando | null {
  const m = dita.match(/^(?:(?:eu )?(?:quero|queria|preciso|pode|vamos)(?: que voce)? )?(?:abre|abra|abri|abrir|inicia|inicie|iniciar|cria|crie|criar|(?=nov[oa] ))\b(?: (?:pra|para) mim)? ?(.+)$/)
  if (!m) return null
  let r = m[1].replace(/^(?:um |uma |o |a |outr[oa] |mais um )?(?:nov[oa] )?/, '')
  const come = (e: RegExp) => { const x = r.match(e); if (x) r = r.slice(x[0].length); return x }
  const terminal = !!come(/^(?:terminal|sessao)(?: nov[oa])?(?: |$)/)
  // O Whisper escreve Claude como Cloud, Claud ou Clode, e opencode como open code.
  const liga = '^(?:(?:com|do|de|no|em|usando|rodando) )?(?:o )?'
  const open = !!come(new RegExp(liga + 'open ?(?:code|cod|coud|cold)(?: |$)'))
  const agy = !open && !!come(new RegExp(liga + '(?:anti ?gravit(?:y|i|e)|gemini|agy|agi)(?: |$)'))
  const claude = !open && !agy && !!come(new RegExp(liga + '(?:claude?|cloude?|clode?|klaude?)(?: (?:code|cod|coud|cold))?(?: |$)'))
  let puro = !!come(/^(?:puro|pura|limpo|sem nada)(?: |$)/)
  const comum = terminal && !open && !agy && !claude && (puro || !!come(/^(?:comum|normal|simples)(?: |$)/))
  if (/ (?:puro|limpo)$/.test(r)) { puro = true; r = r.replace(/ \w+$/, '') }
  const especie = terminal || open || agy || claude
  const que = { acao: 'abrir' as const, tipo: open ? 'opencode' as const : agy ? 'agy' as const : comum ? 'shell' as const : 'claude' as const, puro: puro && !open && !agy && !comum }
  if (especie && /^(?:aqui|agora|por favor)?$/.test(r)) return { ...que, pasta: null, nome: '' }
  const lugar = r.match(/^(?:no|na|do|da|em|pro|pra|para|dentro d[oa])(?: [oa])? (?:projeto |pasta )?(?:d[oa] |[oa] )?(.+)$/)
  if (especie && !lugar) return null
  const nome = lugar?.[1] ?? r
  if (especie && /^(?:pessoal|casa|home|minha pasta|pasta pessoal)$/.test(nome)) return { ...que, pasta: null, nome: 'pasta pessoal', casa: true }
  const ps = c.projetos.map((p) => ({ p, n: limpa(p.nome), d: limpa(p.pasta.split('/').pop()!) }))
  const p = (ps.find((x) => x.n === nome || x.d === nome) ?? ps.find((x) => quase(x.n, nome) || quase(x.d, nome))
    // Só o começo do nome ("painel" por "painel editorial") vale quando ele disse que é para abrir um terminal.
    ?? (especie ? ps.find((x) => (x.n + ' ').startsWith(nome + ' ') || (x.d + ' ').startsWith(nome + ' ')) : undefined))?.p
  if (p) return { ...que, pasta: p.pasta, nome: p.nome }
  return especie && nome.split(' ').length <= 4 ? { acao: 'naoAchei', nome } : null
}

/** Palavras de poder (dono, 23/12/2026): frase curta que vira o pedido inteiro. "Explica melhor" sozinho não diz o quê nem como. */
export const EXPLICA_MELHOR = 'Explique de novo o que você acabou de dizer, com outras palavras e de forma mais didática.'
export const MAIS_IDEIAS = 'Pense em mais possibilidades nessa linha e me dê sugestões.'
export const RESUME = 'Resuma em até três linhas onde estamos: o que está pronto, o que falta e o que depende de mim.'
export const MAIS_CURTO = 'Diga de novo o que você acabou de dizer, em uma ou duas frases.'
/** Só a dele e sem descartar: há outras sessões na mesma árvore, e "desfaz" solto já seria convite a um git checkout. */
export const DESFAZ = 'Desfaça só a última mudança que você fez, sem descartar nada que não seja seu, e me diga o que voltou.'
/** Fechar não é pedir para publicar: isso ele diz à parte, e a fala vale (regra 1). */
export const FECHA_ENTREGA = 'Feche a entrega pelo roteiro da casa: verifique, faça o commit e relate. O que publica espera o meu ok.'
export const GUARDA = 'Guarde na memória o que acabamos de decidir, com o porquê.'
export const PLANEJA = 'Faça o plano disso primeiro e espere o meu ok antes de executar.'
export const CONTRARIO = 'Agora o argumento contra: o que pode dar errado no que você acabou de propor, e o que você faria no lugar?'
export const PODE_SEGUIR = 'Pode seguir com o que você propôs.'
/** Vai junto do pedido quando ele diz que é só conversa. Numa linha só: recado de duas linhas já teve o Enter engolido. */
export const SO_CONVERSA = 'Só conversa: não altere arquivo nem rode comando que mude algo, só responda.'

/** troca: dita sozinha, vira o texto; com assunto junto ("resume aí o erro do login") é pedido comum e vai como veio.
    soma: frase à parte, no começo ou no fim do pedido, que vai inteiro com o texto atrás.
    envia: no fim da fala, envia na hora; dita sozinha, vira o texto. */
export type Jeito = 'troca' | 'soma' | 'envia'
/** `fica`: a frase não sai do pedido. No fim de uma lista, "e por aí vai" também é "etc.". */
export type Poder = { id: string; frases: string[]; jeito: Jeito; texto: string; fica?: boolean }
/** O que o dono mudou: a palavra inteira, ou null se ele a tirou. Só a diferença fica guardada, para a de fábrica poder melhorar depois. */
export type Mudancas = Record<string, Poder | null>
export const DE_FABRICA: Poder[] = [
  // As de enviar são compridas ou inconfundíveis: "vai" e "segue" soltos têm certeza baixa no reconhecedor.
  { id: 'seguir', jeito: 'envia', texto: PODE_SEGUIR, frases: ['segue o baile', 'manda brasa', 'mete marcha', 'vai, minha filha', 'bora', 'toca o barco', 'pé na tábua', 'fechou', 'manda ver', 'manda bala', 'mete a marcha', 'vai lá', 'bora lá', 'simbora'] },
  { id: 'conversa', jeito: 'soma', texto: SO_CONVERSA, frases: ['só conversa', 'sem mexer em nada', 'não mexe em nada', 'só conversando', 'vamos pensar', 'vamos só pensar', 'vamos pensar juntos'] },
  { id: 'antes', jeito: 'soma', texto: PLANEJA, frases: ['planeja antes', 'planeja primeiro', 'planeje antes', 'planeje primeiro', 'plano antes', 'plano primeiro', 'com plano antes', 'o plano primeiro'] },
  { id: 'ideias', jeito: 'soma', texto: MAIS_IDEIAS, fica: true, frases: ['e por aí vai'] },
  { id: 'plano', jeito: 'troca', texto: PLANEJA, frases: ['planeja isso', 'planeje isso', 'planeja', 'me dá o plano', 'me dá um plano', 'faz o plano', 'faz um plano', 'quero um plano', 'faz um plano antes', 'faz o plano primeiro'] },
  { id: 'explica', jeito: 'troca', texto: EXPLICA_MELHOR, frases: ['explica melhor', 'explique melhor', 'me explica melhor', 'explica isso melhor', 'me explica isso melhor', 'explica de novo', 'me explica de novo', 'não entendi, explica melhor', 'não entendi, explica de novo', 'não entendi, me explica melhor', 'explica com outras palavras', 'explique com outras palavras', 'explica de outro jeito'] },
  { id: 'resumo', jeito: 'troca', texto: RESUME, frases: ['resume aí', 'resume isso', 'resume tudo', 'resuma', 'me dá um resumo', 'faz um resumo', 'onde a gente parou', 'onde a gente tá', 'onde a gente está', 'onde paramos', 'onde estamos'] },
  { id: 'curto', jeito: 'troca', texto: MAIS_CURTO, frases: ['mais curto', 'bem curto', 'fala mais curto', 'diz mais curto', 'repete mais curto', 'diz em uma frase', 'fala em uma frase', 'resume em uma frase'] },
  { id: 'contra', jeito: 'troca', texto: CONTRARIO, frases: ['e o contrário', 'advogado do diabo', 'faz o advogado do diabo', 'qual o argumento contra', 'qual é o argumento contra', 'qual o lado contra', 'e o lado contra'] },
  { id: 'desfaz', jeito: 'troca', texto: DESFAZ, frases: ['desfaz', 'desfaz isso', 'desfaça', 'desfaça isso', 'volta atrás', 'desfaz a última', 'desfaz a última mudança'] },
  { id: 'entrega', jeito: 'troca', texto: FECHA_ENTREGA, frases: ['fecha a entrega', 'feche a entrega', 'fecha essa entrega', 'fim de entrega'] },
  { id: 'guarda', jeito: 'troca', texto: GUARDA, frases: ['guarda isso', 'guarde isso', 'anota isso', 'guarda isso na memória', 'anota isso na memória', 'lembra disso', 'põe na memória', 'bota na memória', 'põe isso na memória'] },
]
/** A frase como se compara: sem acento, sem "Fay" nas pontas e sem o que se acrescenta sem mudar o sentido. */
const chave = (f: string) => limpa(f).replace(/^fay | fay$/g, '').replace(/(?<=\S) (?:ai|agora|por favor)$/, '')
export const igualPoder = (a: Poder, b: Poder) => a.jeito === b.jeito && a.texto === b.texto && a.frases.join('\n') === b.frases.join('\n')
/** Lido campo a campo: o que estiver estragado no guardado volta ao de fábrica, em vez de quebrar a voz. */
const inteiro = (x: unknown, id: string): Poder | null => {
  const p = x as Poder | undefined
  if (!p || !['troca', 'soma', 'envia'].includes(p.jeito) || typeof p.texto !== 'string' || !p.texto.trim() || !Array.isArray(p.frases)) return null
  const frases = p.frases.filter((f) => typeof f === 'string' && chave(f))
  return frases.length ? { id, jeito: p.jeito, texto: p.texto, frases, ...(p.fica ? { fica: true } : {}) } : null
}
/** A lista que vale: as de fábrica, com o que ele mudou, e depois as que ele criou. */
export function poderesDe(m: Mudancas | undefined): Poder[] {
  const mud = m && typeof m === 'object' ? m : {}
  const dele = Object.keys(mud).filter((id) => !DE_FABRICA.some((p) => p.id === id)).flatMap((id) => inteiro(mud[id], id) ?? [])
  return [...DE_FABRICA.flatMap((p) => (mud[p.id] === null ? [] : [inteiro(mud[p.id], p.id) ?? p])), ...dele]
}
type Indice = Record<Jeito, Map<string, Poder>>
const indexar = (ps: Poder[]) => { const x: Indice = { troca: new Map(), soma: new Map(), envia: new Map() }; for (const p of ps) for (const f of p.frases) if (!x[p.jeito].has(chave(f))) x[p.jeito].set(chave(f), p); return x }
let ativos = indexar(DE_FABRICA)
/** A janela chama ao abrir e a cada mudança; sem chamar (o celular), valem as de fábrica. */
export const usarPoderes = (m: Mudancas | undefined) => { ativos = indexar(poderesDe(m)) }
/** Por que esta frase não serve para esta palavra; null quando serve. Sem isto, a que já é comando seria aceita e nunca funcionaria. */
export function porQueNaoServe(frase: string, id: string, ps: Poder[]): string | null {
  const c = chave(frase), d = limpa(frase)
  if (!c) return 'Escreva pelo menos uma frase.'
  if (FIXOS.some(([r]) => r.test(d) || r.test(c)) || [DITO_CANCELA, DITO_ENVIA, DITO_APAGA, DITO_QUADRO, NAO, SIM].some((r) => r.test(d)) || acabouDeFalar(frase).acabou) return `"${frase}" já é um comando meu.`
  const outra = ps.find((p) => p.id !== id && p.frases.some((f) => chave(f) === c))
  return outra ? `"${frase}" já está em outra palavra, a de "${outra.frases[0]}".` : null
}

/** "Me explica" já diz que é conversa. "Explique" e "procure" sozinhos não: "procure o defeito e conserte" começa igual. */
const PEDE_CONVERSA = /^(?:me expli(?:ca|que)|s[óo] me (?:diz|fala|conta|explica))(?![\p{L}])/iu
/** O pedido com as palavras de poder resolvidas; sem nenhuma, o texto como veio. As de somar são frase à parte: "arruma o botão
    sem mexer em nada do resto" é pedido de fazer. */
export function comPoder(texto: string): string {
  const pronto = ativos.troca.get(chave(texto)); if (pronto) return pronto.texto
  let r = texto.trim(); const somados: Poder[] = [], novo = (f: string) => { const p = ativos.soma.get(chave(f)); return p && !somados.includes(p) ? p : undefined }
  for (;;) {
    const abre = r.match(/^([^.,;:!?…]+)[.,;:!…]+\s*(?=\S)/u), a = abre && novo(abre[1])
    if (a) { somados.push(a); if (a.fica) break; r = r.slice(abre![0].length); continue }
    const fecha = r.match(/^(.*[.,;:!?…])\s*([^.,;:!?…]+)[\s.!…]*$/su), z = fecha && novo(fecha[2])
    if (!z) break
    somados.push(z); if (z.fica) break; r = fecha![1].replace(/[,;:]$/, '.')
  }
  const conversa = DE_CONVERSA()
  if (conversa && !somados.includes(conversa) && PEDE_CONVERSA.test(r)) somados.push(conversa)
  if (!somados.length) return texto
  return r[0].toUpperCase() + r.slice(1).replace(/[\s,;:]*$/, '') + (/[.!?…][\s,;:]*$/.test(r) ? ' ' : '. ') + somados.map((p) => p.texto).join(' ')
}
/** Tirada a palavra "só conversa" da lista, o "me explica" também deixa de pôr a trava. */
const DE_CONVERSA = () => [...ativos.soma.values()].find((p) => p.id === 'conversa')
/** A última fala dela, mais lenta: a marca vale até o fim de cada frase, e só a voz leve obedece. */
export const maisDevagar = (fala: string) => fala.replace(/\[devagar\]\s*/giu, '').split(/(?<=[.!?…])\s+/).filter(Boolean).map((f) => '[devagar] ' + f).join(' ')
export function interpretar(frase: string, c: Contexto): Comando {
  let texto = frase.trim()
  // "Fay" no começo é só chamar por ela; o Whisper também escreve Fei e Fai.
  const chamada = texto.match(/^(fay|fei|fai|faye)[\s,.:!]+/i)
  if (chamada) texto = texto.slice(chamada[0].length)
  const dita = limpa(texto)
  for (const [r, x] of FIXOS) if (r.test(dita)) return x

  const maisUsado = (ts: Alvo[]) => ts.find((t) => t.id === c.destino) ?? ts.find((t) => t.id === c.atual) ?? [...ts].sort((a, b) => Number(a.dormindo) - Number(b.dormindo) || b.desde - a.desde)[0]
  const doNome = (dito: string) => {
    const eh = (nome: string) => { const [a, b] = [limpa(nome).split(' '), limpa(dito).split(' ')]; return a.length === b.length && a.every((p, i) => quase(p, b[i])) }
    const ts = c.terminais.filter((t) => eh(t.projeto) || (t.titulo && eh(t.titulo)))
    return ts.length ? maisUsado(ts) : null
  }
  const ir = texto.match(/^(?:vai|ir|va|volta|muda|troca)\s+(?:para|pra|pro|ao|no|na)\s+(?:o |a )?(.+?)[.!]*$/i)
  if (ir) { const t = doNome(ir[1]); if (t) return { acao: 'ir', t: t.id } }
  const ab = pedidoDeAbrir(dita, c)
  if (ab) return ab

  // "Covil, roda os testes": o nome mais comprido que casar ganha ("Orbita Web" antes de "Orbita").
  const nomes = [...new Set(c.terminais.flatMap((t) => [t.projeto, t.titulo]).filter(Boolean))].sort((a, b) => b.length - a.length)
  const projetos = new Set(c.terminais.map((t) => t.projeto))
  /** Título é palavra comum: "Teste de novo o botão" ia para o terminal "Testes", sem a primeira palavra. Parecido, só com a pausa. */
  const certo = (nome: string, resto: string) => projetos.has(nome) || (limpa(texto) + ' ').startsWith(limpa(nome) + ' ') || /[,.:;!?-]\s*$/.test(texto.slice(0, texto.length - resto.length))
  for (const nome of nomes) {
    const resto = semNome(texto, nome)
    if (resto && certo(nome, resto)) return { acao: 'escrever', t: doNome(nome)!.id, texto: comPoder(resto[0].toUpperCase() + resto.slice(1)) }
  }
  // "Aqui, muda isso": o da tela, e não o que falou. Pede a pausa: "aqui tá errado" é pedido como outro qualquer.
  const aqui = texto.match(/^(?:aqui|(?:pra|para) c[áa]|nesse aqui|neste aqui)\s*[,.:]\s*(?=\S)/i)
  if (aqui) texto = texto.slice(aqui[0].length).replace(/^./, (x) => x.toUpperCase())
  const t = [aqui ? null : c.destino, c.atual].find((id) => id && c.terminais.some((x) => x.id === id))
  if (t) return { acao: 'escrever', t, texto: comPoder(texto) }
  return { acao: 'semDestino', texto: comPoder(texto) }
}

/** "É isso." no fim da fala quer dizer que acabou. Só como frase à parte: "o problema é isso" e "não é isso" são assunto. */
export function acabouDeFalar(frase: string): { acabou: boolean; texto: string } {
  const m = frase.match(/(^|[.,;:!?…]\s*)(?:(?:e|então|bom|pronto|tá|acho que|por enquanto)[\s,]+)*(?:é (?:só )?isso(?: aí)?|só isso)(?:[\s,]+(?:fay|por enquanto|mesmo))?[\s.!…]*$/iu)
  return m ? { acabou: true, texto: (frase.slice(0, m.index) + m[1].trim().replace(/^[,;:]$/, '.')).trim() } : { acabou: false, texto: frase }
}

const DITO_CANCELA = /^(fay )?(cancela|cancelar|esquece|deixa pra la|deixa para la)( tudo)?( fay)?$/
const DITO_ENVIA = /^(fay )?(pronto )?((ja )?pode (enviar|mandar)( isso| agora)?|envia( agora)?|manda( agora)?)( fay)?$/
/** "Segue o baile." sem mais nada: não há fala para enviar, então é o sim ao que o terminal propôs. Isto é só texto
    no terminal: publicar ele aprova; apagar e gastar seguem pedindo o clique ou o ok escrito. */
const envia = (dita: string) => ativos.envia.get(chave(dita).replace(/^pronto /, ''))
export const pedeSeguir = (cru: string) => envia(cru)?.texto ?? null
/** "Joga no quadro" fecha a fala e guarda em vez de enviar. "Põe no quadro" sem "isso" fica de fora: costuma ser pedido ao Claude. */
const DITO_QUADRO = /^(fay )?((joga|lanca|anota|guarda)( isso| essa| essa fala| tudo)?|(poe|bota|coloca|manda) (isso|essa fala|tudo)) (no|pro|para o) quadro( fay)?$/
const PEDE_DITADO = /^(?:(?:fay|fei|fai|faye)[\s,.:!]+)?(?:nova nota|modo anotação|anotar?(?: isso| a[ií])? no quadro|(?:eu )?(?:vou|quero) (?:falar|ditar|anotar)(?: uma nota| um monte| um montão)? (?:no|pro|para o) quadro)(?=$|[\s.,:;!])[\s.,:;!]*/iu
/** "Anota no quadro: ..." no começo da fala: daí em diante é nota. Devolve o que veio depois, ou null se não pediu isso. */
export function pedeDitado(frase: string): string | null {
  const m = frase.trim().match(PEDE_DITADO); if (!m) return null
  const r = frase.trim().slice(m[0].length); return r && r[0].toUpperCase() + r.slice(1)
}
const DITO_APAGA = /^(fay )?(apaga|apagar|tira)( a| essa| esta)? ultima (frase|parte)( fay)?$/
export type Fim = null | 'acabou' | 'enviar' | 'cancela' | 'quadro'
/** Junta as frases ouvidas obedecendo aos comandos ditos no meio. Comando é sempre frase inteira: "quando der, pode enviar" é
    assunto. O fim só vale na última frase; se ele continuou falando, a palavra fica no texto. */
export function montarFala(trechos: string[]): { texto: string; fim: Fim } {
  const frases: string[] = []
  for (const f of trechos.flatMap((t) => t.split(/(?<=[.!?…])\s+/)).filter((x) => x.trim())) if (DITO_APAGA.test(limpa(f))) frases.pop(); else frases.push(f.trim())
  const ultima = limpa(frases.at(-1) ?? ''), fim: Fim = DITO_CANCELA.test(ultima) ? 'cancela' : DITO_ENVIA.test(ultima) || envia(ultima) ? 'enviar' : frases.length > 1 && DITO_QUADRO.test(ultima) ? 'quadro' : null
  if (fim) frases.pop()
  // A pausa também separa frase: sem ponto, "da tela É isso" passava batido (22/12/2026). Vale ainda "É isso. Pode enviar."
  const a = acabouDeFalar(frases.pop() ?? '')
  if (a.texto) frases.push(a.texto)
  return { texto: frases.join(' '), fim: fim ?? (a.acabou ? 'acabou' : null) }
}

/** O que fazer com a fala que acabou. `disse`: não sobrou texto, mas ele falou um comando ("é isso", "cancela"), e não é o caso de
    reclamar do microfone. */
export type Fecho = { q: 'texto' | 'quadro' | 'cancela'; texto: string } | { q: 'ditar' } | { q: 'nada'; disse: boolean }
/** Uma decisão só para o computador e o celular: separadas, "joga no quadro" no celular virava pedido ao terminal, e "segue o baile"
    sumia (vistoria de 24/12/2026). `resposta`: o microfone abriu por uma pergunta dela, e "é isso" sozinho é a própria resposta. */
export function fecharFala(trechos: string[], resposta = false): Fecho {
  const cru = trechos.filter(Boolean).join(' '), { texto, fim } = montarFala(trechos)
  if (fim === 'cancela') return texto ? { q: 'cancela', texto } : { q: 'nada', disse: true }
  if (!resposta) { const nota = pedeDitado(texto); if (nota) return { q: 'quadro', texto: nota }; if (nota === '') return { q: 'ditar' } }
  if (fim === 'quadro' && texto) return { q: 'quadro', texto }
  const vale = texto || (fim === 'enviar' && pedeSeguir(cru)) || (resposta ? cru : '')
  return vale ? { q: 'texto', texto: vale } : { q: 'nada', disse: !!fim }
}

/** Um "sim" abaixo disto pode ser invenção: "Roxo" já virou "Não. Pode enviar." com 0,35. */
export const CERTEZA_DO_SIM = 0.45
/** Vai ao reconhecedor antes de uma resposta: sem isto, "Sim" sozinho saía "Sing". */
export const DICA_DE_RESPOSTA = 'Posso seguir? Sim. Não. Pode. Pode enviar. Cancela. É isso.'
const APAGA = /\b(apag(a|ar|ue|uem)|delet(a|ar|e)|exclu(i|ir|a)|format(a|ar) o)\b/
/** No celular, só o pedido de apagar espera um sim: o resto vai direto e tem o Desfazer, como na janela (dono, 27/12/2026). */
export const pedeApagar = (texto: string) => APAGA.test(limpa(texto))

/** O microfone abriu sozinho depois de uma pergunta dela, e o que se ouviu pode ser invenção do reconhecedor: barulho já virou "Pode enviar."
    com 0,35, e isso responderia "sim" a um "posso publicar?". Só aqui a frase espera; quando ele chama, vai direto (dono, 23/12/2026). */
export const respostaDuvidosa = (certeza: number) => certeza < CERTEZA_DO_SIM

const SIM = /^(?:(?:sim|isso|isso ai|e isso|e isso ai|mesmo|certo|certinho|ta certo|esta certo|correto|exato|exatamente|perfeito|confirmo|confirma|ok|beleza|pode|pode ser|ja|enviar|envia|mandar|manda|entendeu|seguir|segue|continua|continuar|comecar|comeca|aham|uhum|fay)(?: |$))+$/
const NAO = /^(?:fay )?(?:nao|errado|ta errado|nao e isso|nao foi isso|entendeu errado|nada disso)(?: fay)?$/
export type Confirmacao = { r: 'sim' | 'repete' | 'cancela' | 'nada' } | { r: 'troca'; texto: string }
/** O que ele respondeu ao "entendi certo?". O que não é sim nem não é a versão corrigida. */
export function lerConfirmacao(frase: string): Confirmacao {
  const d = limpa(frase)
  if (!d || d === 'fay') return { r: 'nada' }
  if (DITO_CANCELA.test(d) || /^(?:fay )?nao (?:envia|manda|precisa)(?: nao)?$/.test(d) || /(?:^| )cancela$/.test(d) && d.split(' ').length <= 3) return { r: 'cancela' }
  if (NAO.test(d)) return { r: 'repete' }
  if (SIM.test(d) || envia(d)) return { r: 'sim' }
  const texto = frase.trim().replace(/^não[\s,.!]+/i, '').replace(/^(?:eu )?(?:falei|disse|quis dizer|quero dizer)[\s,:]+/i, '')
  return { r: 'troca', texto: texto[0].toUpperCase() + texto.slice(1) }
}

/** Em frases, a primeira já toca enquanto a segunda se faz: numa fala longa, até a Dora demorava a começar. */
/** A frase sem as marcas de ritmo, para o anel. A mesma expressão de nucleo/marcas.mjs, que é quem as explica. */
export const semMarcas = (texto: string) => texto.replace(/\[(pausa|devagar|r[áa]pido)\]/giu, ' ').replace(/[ \t]+/g, ' ').replace(/ ([.,;:!?])/g, '$1').trim()
export function emPedacos(texto: string, min = 30) {
  const saida: string[] = []
  for (const f of texto.split(/(?<=[.!?])\s+/)) if (saida.length && (saida.at(-1)!.length < min || f.length < min)) saida[saida.length - 1] += ' ' + f; else saida.push(f)
  return saida
}

// O que a própria FAY diz, no jeito dela: o fato primeiro, a ironia depois. Poucas por caso, porque cada som pronto
// fica guardado e sai na hora na próxima.
const DITOS = {
  terminou: (n: string) => [`Terminou lá no ${n}.`, `Acabou lá no ${n}. Contenha a emoção.`, `Tá pronto lá no ${n}. Pode conferir, eu espero.`],
  erro: (n: string) => [`Deu erro lá no ${n}.`, `Deu ruim lá no ${n}, parou com erro. Que surpresa.`],
  permissao: (n: string) => [`Tão te esperando lá no ${n}, pra autorizar um comando. Lê antes de clicar.`, `Precisa do teu ok pra um comando lá no ${n}. O clique é seu, a culpa também.`],
  espera: (n: string) => [`Tem uma pergunta pra você lá no ${n}.`, `Tão esperando uma resposta sua lá no ${n}. Sem pressa, só tá tudo parado.`],
  vazio: () => ['Ninguém tá te esperando. Aproveita a irrelevância.', 'Ninguém. Tá tudo em dia, por enquanto.'],
  duvida: () => ['Entendi certo?', 'É isso mesmo?', 'Confere pra mim.'],
  sempre: () => ['Entendi certo?', 'É isso mesmo?'],
  pedido: () => ['Montei o pedido. Mando?'],
  destino: () => ['Pra qual terminal?'],
  campo: (n: string) => [`Ficou um texto sem enviar no campo, lá no ${n}. Mando tudo junto?`],
  repita: () => ['Então repete.', 'Repete aí. Eu escuto melhor na segunda.'],
  anotado: () => ['Anotei no quadro.', 'Tá no quadro. Cumprir já é contigo.'],
}
/** A Dora não faz graça: uma frase por caso (dono, 27/12/2026). */
const DITOS_DA_DORA: typeof DITOS = {
  terminou: (n) => [`Terminou no ${n}.`], erro: (n) => [`Deu erro no ${n}.`], permissao: (n) => [`Falta autorizar um comando no ${n}.`], espera: (n) => [`Tem pergunta no ${n}.`],
  vazio: () => ['Ninguém esperando.'], duvida: () => ['Entendi certo?'], sempre: () => ['Entendi certo?'], pedido: () => ['Pedido pronto. Mando?'], destino: () => ['Qual terminal?'],
  campo: (n) => [`Tem texto sem enviar no ${n}. Mando junto?`], repita: () => ['Repete.'], anotado: () => ['Anotado.'],
}
let dora = false, chamado = ''
/** Como ela chama o dono; vazio, ela não chama. */
export const usarNome = (nome: string) => { chamado = nome }
/** As frases prontas seguem a voz escolhida, como as linhas dos terminais (`personaDe`, em nucleo/fala.mjs). */
export const ehDora = (voz: string) => voz === 'pf_dora' || voz === 'ef_dora'
export const usarVoz = (voz: string) => { dora = ehDora(voz) }
/** Quem aparece na marca e no anel: a dona da voz que vai falar agora. No modo conversa pode ser outra. */
export const mostrarQuem = (voz: string) => { document.documentElement.dataset.quem = ehDora(voz) ? 'dora' : 'fay' }
/** "projeto Jardim", ou "projeto Fay, no terminal Voz nova" quando há mais de um aberto ali. O título inteiro seria um parágrafo. */
export function ondeFica(t: { projeto: string; titulo: string }, variosNoProjeto: boolean) {
  const titulo = t.titulo.replace(/[^\p{L}\p{N}\s-]+/gu, ' ').trim().split(/\s+/).slice(0, 5).join(' ')
  return `projeto ${t.projeto}` + (variosNoProjeto && titulo ? `, no terminal ${titulo}` : '')
}
/** A resposta de um terminal, dita como gente. Quem está na frente dele não precisa ouvir de onde vem; de outro, o lugar entra
    na frase: "Jardim, dois pontos" era estranho (dono, 22/12/2026). */
export function dizerDe(onde: string, fala: string, daFrente: boolean) {
  if (daFrente) return fala
  if (dora) return `No ${onde}. ` + fala
  const n = usados.dizerDe = (usados.dizerDe ?? 0) + 1
  const jeitos = /^(ei|olha|ó)(?![\p{L}])/iu.test(fala) || (chamado && fala.toLowerCase().startsWith(chamado.toLowerCase())) ? [`Isso é lá no ${onde}. `] : [`Olha só, lá no ${onde}. `, `Ó, notícia do ${onde}. `, ...(chamado ? [`${chamado}, é sobre o ${onde}. `] : [])]
  return jeitos[(n - 1) % jeitos.length] + fala
}
const usados: Record<string, number> = {}
export function dito(caso: keyof typeof DITOS, nome = '') {
  const todos = (dora ? DITOS_DA_DORA : DITOS)[caso](nome), n = usados[caso] ?? 0
  usados[caso] = n + 1
  return todos[n % todos.length]
}
