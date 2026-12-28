import { useEffect, useRef, useState } from 'react'
import { comandoDaConversa, fecharFala, interpretar, pareceEco, pedeApagar, type Alvo } from '../../web/src/comando'
import type { ModoDoDesenho } from '../../web/src/desenho-anel'
import { Icone } from '../../web/src/icones'
import { naFila, type TerminalDados } from '../../web/src/nucleo'
import { agora, aoEvento, dizerNaTela, falhou, naTelaCom, pedir, prazo, quemAtende, useCentral, visiveis, type Terminal } from './central'
import { Acao, Anel, Topo, vibrar } from './Pecas'
import { prefs, usePrefs } from './preferencias'
import { abrir, irPara, trocar, voltar } from './rota'
import { guardarRascunho, mandarComPrazo, seguirDeFora, todos } from './Terminais'
import { calar, dizer, ouvir, SemTexto, type Escuta, type Ouvida } from './voz'

type Fase = { f: 'parado' } | { f: 'ouvindo' } | { f: 'transcrevendo' } | { f: 'pensando' } | { f: 'falando' }
  | { f: 'conferir'; texto: string; t: Terminal | null; motivo: string } | { f: 'enviando'; texto: string; t: Terminal; foi?: boolean } | { f: 'pedido'; texto: string; pasta: string | null }
const DESENHO: Partial<Record<Fase['f'], ModoDoDesenho>> = { ouvindo: 'ouve', transcrevendo: 'pensa', pensando: 'pensa', falando: 'fala' }
const DIZ: Partial<Record<Fase['f'], string>> = { ouvindo: 'Ouvindo', transcrevendo: 'Entendendo', pensando: 'Pensando', falando: 'Toque no anel para interromper', parado: 'Toque no anel para falar' }
let nVez = 0

/** Com um terminal escolhido, a fala vai para ele. Com a Fay, o nome no começo escolhe ("Jardim, ..."), e o resto é conversa. */
export function Falar({ alvo }: { alvo: { pc: string; t: string } | null }) {
  const s = useCentral(), p = usePrefs(), pcs = visiveis(s), t = alvo && (pcs.find((c) => c.id === alvo.pc)?.dados?.terminais.find((x) => x.id === alvo.t) ?? null)
  const [fase, setFase] = useState<Fase>({ f: 'parado' }), [dito, setDito] = useState(''), [dela, setDela] = useState(''), [erro, setErro] = useState(''), [escolhendo, setEscolhendo] = useState(false)
  const escuta = useRef<Escuta | null>(null), viva = useRef(true), vez = useRef(0), indo = useRef<{ t: Terminal; texto: string } | null>(null), alvoAgora = useRef(t); alvoAgora.current = t
  const [denovo, setDenovo] = useState<SemTexto['denovo'] | null>(null)
  const conversou = useRef(false), ultima = useRef('')

  const falhar = (e: unknown) => { if (!viva.current) return; if (e instanceof SemTexto) setDenovo(() => e.denovo); setErro((e as Error).message); setFase({ f: 'parado' }) }
  async function comecar() {
    const minha = ++vez.current; prazo.ja() // falar de novo confirma o que esperava o Desfazer
    calar(); setErro(''); setDito(''); setDenovo(null); setEscolhendo(false); setFase({ f: 'ouvindo' })
    try {
      const nomes = [...new Set(todos().flatMap((x) => [x.projeto.nome, x.titulo]).filter(Boolean))]
      const e = await ouvir({ pc: alvoAgora.current?.pc ?? null, nomes, aoTexto: (x) => { if (minha === vez.current) setDito(x) }, aoTranscrever: () => { if (minha === vez.current) setFase({ f: 'transcrevendo' }) } })
      if (minha !== vez.current || !viva.current) return e.cancelar()
      escuta.current = e; const r = await e.fim; escuta.current = null
      if (r && !viva.current) return deixarEscrito(r, alvoAgora.current)
      if (minha !== vez.current || !viva.current) return
      await usar(r)
    } catch (e) { if (!viva.current) dizerNaTela('A fala não chegou a virar texto: ' + (e as Error).message, true); else if (minha === vez.current) falhar(e) }
  }
  /** O som ficou guardado: não precisa falar tudo de novo. */
  async function tentarDeNovo() {
    const f = denovo; if (!f) return; const minha = ++vez.current; setDenovo(null); setErro(''); setFase({ f: 'transcrevendo' })
    try { const r = await f(); if (!viva.current) return deixarEscrito(r, alvoAgora.current); if (minha === vez.current) await usar(r) } catch (e) { if (minha === vez.current) falhar(e) }
  }
  async function usar(r: Ouvida | null) {
    const o = r && fecharFala(r.trechos)
    if (o?.q === 'ditar') { setFase({ f: 'parado' }); return setErro('Diga "anota no quadro" e o que anotar, na mesma fala.') }
    if (!r || !o || o.q === 'nada' || o.q === 'cancela') { setFase({ f: 'parado' }); if (o?.q === 'nada' && !o.disse) setErro('Não ouvi nada.'); else setDito(''); return }
    if (conversou.current && pareceEco(o.texto, ultima.current)) return setFase({ f: 'parado' }) // é a voz dela voltando pelo microfone
    setDito(o.texto); const perdeu = r.falhou ? 'Um pedaço da fala se perdeu. Confira antes de enviar.' : ''
    if (o.q === 'quadro') return await noQuadro(o.texto, !!perdeu)
    await decidir(o.texto, perdeu)
  }
  /** "Joga no quadro" guarda, e não vira pedido. Não deu, o texto fica na tela, para ele decidir. */
  async function noQuadro(texto: string, perdeu: boolean) {
    const t = alvoAgora.current, pc = quemAtende(t?.pc)
    try {
      if (!pc) throw new Error('nenhum computador ligado.')
      await pedir(pc, 'porNoQuadro', { texto, titulo: texto.split(/\s+/).slice(0, 6).join(' '), ...(t?.pc === pc && { t: t.id }) })
      vibrar(); dizerNaTela(perdeu ? 'Guardei no quadro, mas um pedaço da fala se perdeu.' : 'Guardei no quadro.', perdeu); if (viva.current) { setDito(''); setFase({ f: 'parado' }) }
    } catch (e) { const motivo = 'Não guardei no quadro: ' + (e as Error).message; if (viva.current) setFase({ f: 'conferir', texto, t, motivo }); else naoSePerde(texto, t, motivo) }
  }
  async function decidir(texto: string, perdeu = '') {
    const ts = todos(), atual = alvoAgora.current
    const alvos: Alvo[] = ts.map((x) => ({ id: x.id, projeto: x.projeto.nome, pasta: x.projeto.pasta, titulo: x.titulo, dormindo: x.estado === 'dormindo', desde: x.desde }))
    if (!atual && !perdeu) { const c = comandoDaConversa(texto); if (c === 'encerrar') return voltar(); if (c === 'pedido' && conversou.current) return montarPedido() }
    const c = interpretar(texto, { terminais: alvos, projetos: pcs.flatMap((x) => x.dados?.projetos ?? []), atual: atual?.id ?? null })
    const mudo = () => setFase({ f: 'parado' })
    if (perdeu) { const x = c.acao === 'escrever' ? ts.find((y) => y.id === c.t)! : atual ?? null, y = 'texto' in c ? c.texto : texto; setDito(y); return setFase({ f: 'conferir', texto: y, t: x, motivo: perdeu }) }
    switch (c.acao) {
      case 'escrever': { const x = ts.find((y) => y.id === c.t)!; setDito(c.texto); return pedeApagar(c.texto) ? setFase({ f: 'conferir', texto: c.texto, t: x, motivo: 'Isso apaga coisa. É isso mesmo?' }) : enviar(x, c.texto, true) }
      case 'ir': { const x = ts.find((y) => y.id === c.t)!; return trocar({ q: 'terminal', pc: x.pc, t: x.id }) }
      case 'abrir': return trocar({ q: 'novo', pasta: c.pasta ?? undefined })
      case 'quadro': case 'terminais': return irPara(c.acao)
      case 'uso': case 'computador': return irPara('painel')
      case 'agentes': case 'memoria': return trocar({ q: c.acao })
      case 'calar': return mudo()
      case 'repetir': case 'devagar': if (ultima.current) return responder(async (diz) => diz(ultima.current)); return mudo()
      case 'fila': { const f = naFila(ts as unknown as TerminalDados[]).map((x) => x.projeto.nome); return responder(async (diz) => diz(f.length ? `${f.length === 1 ? 'Só o' : 'São ' + f.length + ':'} ${f.join(', ')}.` : 'Ninguém tá te esperando. Aproveita a irrelevância.')) }
      case 'mosaico': case 'dividido': case 'imagens': case 'vozes': case 'cardapio': case 'gravar': case 'revisar': case 'passar': mudo(); return setErro('Isso se faz no computador.')
      // "Vamos conversar" e o que não tem destino são para ela.
      default: if (atual) return enviar(atual, texto, true); return conversar(texto)
    }
  }
  /** Segura uns segundos antes de mandar: recado entregue não volta. `falado`: foi direto da voz; no cartão, ele leu e tocou em Enviar. */
  function enviar(x: Terminal, texto: string, falado = false) {
    const minha = vez.current, naTela = () => viva.current && minha === vez.current
    setFase({ f: 'enviando', texto, t: x })
    const v = (indo.current = { t: x, texto })
    mandarComPrazo(x, texto, (e) => { if (indo.current === v) indo.current = null; if (!naTela()) return false; if (e) falhar(e); else trocar({ q: 'terminal', pc: x.pc, t: x.id }); return !e }, falado, () => { if (naTela()) setFase({ f: 'enviando', texto, t: x, foi: true }) })
  }
  async function responder(f: (diz: (x: string) => void) => Promise<unknown>) {
    const minha = ++vez.current, falas: Promise<void>[] = []; setDela(''); setFase({ f: 'pensando' }); ultima.current = ''
    const diz = (x: string) => { if (minha !== vez.current || !viva.current) return; ultima.current += ' ' + x; setDela((y) => (y + ' ' + x).trim()); setFase({ f: 'falando' }); falas.push(dizer(x).catch(() => { if (minha === vez.current) setErro('A voz falhou. A resposta está escrita.') })) }
    try { await f(diz); await new Promise((ok) => setTimeout(ok, 80)); await Promise.allSettled(falas) } catch (e) { if (minha === vez.current) falhar(e); return }
    if (minha !== vez.current || !viva.current) return
    if (conversou.current && prefs().continua && prefs().voz !== 'muda' && !document.hidden) comecar(); else setFase({ f: 'parado' })
  }
  function conversar(texto: string) {
    const nova = !conversou.current; conversou.current = true
    return responder(async (diz) => {
      const pc = quemAtende(null); if (!pc) throw new Error('Nenhum computador ligado para ela pensar.')
      const n = ++nVez, fora = aoFrase(n, diz)
      try { await pedir(pc, agora().demo ? 'demonstrar' : 'conversar', { texto, n, nova: nova && agora().demo }, 90000); await new Promise((ok) => setTimeout(ok, 60)) } finally { fora() }
    })
  }
  async function montarPedido() {
    const pc = quemAtende(null); if (!pc) return falhar(new Error('Nenhum computador ligado.'))
    setFase({ f: 'pensando' }); try { const r = await pedir<{ pedido: string; pasta: string | null }>(pc, 'pedidoDaConversa', undefined, 90000); setFase({ f: 'pedido', texto: r.pedido, pasta: r.pasta }) } catch (e) { falhar(e) }
  }
  function tocarNoAnel() {
    if (fase.f === 'ouvindo') return escuta.current?.parar()
    if (fase.f === 'transcrevendo') return
    if (fase.f === 'pensando' || fase.f === 'falando') { vez.current++; calar(); const pc = quemAtende(null); if (pc && !agora().demo) pedir(pc, 'pausarConversa').catch(() => {}); return void comecar() }
    comecar()
  }
  useEffect(() => { viva.current = true; const r = setTimeout(comecar, 50); return () => { viva.current = false; vez.current++; clearTimeout(r); escuta.current?.cancelar(); calar(); const v = indo.current; indo.current = null; if (v) seguirDeFora(v.t, v.texto) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const trocarAlvo = (x: Terminal | null) => { setEscolhendo(false); trocar({ q: 'falar', alvo: x && { pc: x.pc, t: x.id } }) }
  const caixa = fase.f === 'conferir' || fase.f === 'pedido' ? fase : null

  return <><Topo titulo="Falar" cor={t?.projeto.cor} />
    <main className="voz">
      <button type="button" className="alvo" style={{ ['--cor' as string]: t?.projeto.cor ?? 'var(--accent)' }} aria-expanded={escolhendo} onClick={() => setEscolhendo(!escolhendo)}><Icone n={t ? 'terminal' : 'conversa'} />{t ? t.projeto.nome + (pcs.length > 1 ? `, no ${pcs.find((c) => c.id === t.pc)?.nome}` : '') : 'Com a Fay'}<Icone n="dobrar" /></button>
      {escolhendo ? <div className="escolha"><Acao icone="conversa" aoTocar={() => trocarAlvo(null)}>Com a Fay</Acao>{todos().map((x) => <Acao key={x.pc + x.id} icone="terminal" aoTocar={() => trocarAlvo(x)}>{x.projeto.nome}{x.titulo && `: ${x.titulo.slice(0, 40)}`}</Acao>)}</div>
        : caixa ? <div className="escolha"><b>{caixa.f === 'pedido' ? 'O pedido da conversa' : caixa.motivo}</b>
            <textarea className="campo" rows={caixa.f === 'pedido' ? 12 : 4} value={caixa.texto} aria-label="Texto" onChange={(e) => setFase({ ...caixa, texto: e.target.value } as Fase)} />
            {caixa.f === 'pedido' ? <><Acao icone="mais" forte aoTocar={() => trocar({ q: 'novo', pedido: caixa.texto, pasta: caixa.pasta ?? undefined })}>Abrir terminal com ele</Acao>{todos().filter((x) => !caixa.pasta || x.projeto.pasta === caixa.pasta).slice(0, 4).map((x) => <Acao key={x.pc + x.id} icone="enviar" aoTocar={() => enviar(x, caixa.texto)}>Mandar para {x.projeto.nome}</Acao>)}</>
              : <div className="dois"><Acao icone="microfone" aoTocar={comecar}>Repetir</Acao><Acao icone="enviar" forte disabled={!caixa.texto.trim()} aoTocar={() => (caixa.t ? enviar(caixa.t, caixa.texto) : conversar(caixa.texto))}>Enviar</Acao></div>}</div>
        : <><button type="button" className="doanel" aria-label={fase.f === 'ouvindo' ? 'Parar de ouvir' : 'Falar'} onClick={tocarNoAnel}><Anel modo={DESENHO[fase.f] ?? 'pausa'} /></button>
          <div className="legenda" aria-live="polite">{fase.f === 'enviando' ? <small>Vai para {fase.t.projeto.nome}</small> : <small>{DIZ[fase.f]}</small>}{dito && <p className="dito">{dito}</p>}{dela && fase.f !== 'ouvindo' && <p className="dela">{dela}</p>}{erro && <p className="ruim" role="alert">{erro}</p>}{denovo && <Acao icone="reiniciar" aoTocar={tentarDeNovo}>Tentar de novo com o que você já disse</Acao>}</div></>}
    </main>
    <div className="pe">{fase.f === 'enviando' && fase.foi ? <span className="bt" role="status"><Icone n="enviar" />Enviando</span> : fase.f === 'enviando' ? <><Acao icone="desfazer" aoTocar={() => { if (!prazo.desfazer()) return dizerNaTela('Já tinha ido.'); indo.current = null; setFase({ f: 'conferir', texto: fase.texto, t: fase.t, motivo: 'Não enviei. Ajuste ou repita.' }) }}>Desfazer</Acao><button type="button" className="bt forte prazo" style={{ ['--prazo' as string]: p.desfazer + 's' }} onClick={() => prazo.ja()}><Icone n="enviar" />Enviar já</button></>
      : fase.f === 'ouvindo' ? <><Acao icone="fechar" aoTocar={() => { vez.current++; escuta.current?.cancelar(); setDito(''); setFase({ f: 'parado' }) }}>Cancelar</Acao><Acao icone="aprovar" forte aoTocar={() => escuta.current?.parar()}>É isso</Acao></>
      : <><Acao icone="teclado" aoTocar={() => (t ? trocar({ q: 'terminal', pc: t.pc, t: t.id }) : setFase({ f: 'conferir', texto: '', t: null, motivo: 'Escreva para a Fay' }))}>Escrever</Acao>{conversou.current && !agora().demo ? <Acao icone="documento" aoTocar={montarPedido}>Virar pedido</Acao> : <Acao icone="terminal" aoTocar={() => irPara('terminais')}>Terminais</Acao>}</>}</div></>
}
/** Ele saiu da tela e a fala ainda não tinha para onde ir: fica escrita no terminal dela, sem enviar, ou volta para conferir num toque. */
function naoSePerde(texto: string, t: Terminal | null, motivo: string) {
  if (t) { guardarRascunho(t.id, texto); return dizerNaTela(`${motivo} O texto está no campo do ${t.projeto.nome}.`, true) }
  naTelaCom(motivo, 'Copiar', () => { navigator.clipboard.writeText(texto).then(() => dizerNaTela('Copiei o que você disse.'), falhou) }, 20000)
}
function deixarEscrito(r: Ouvida, atual: Terminal | null) {
  const o = fecharFala(r.trechos); if (o.q === 'nada' || o.q === 'cancela' || o.q === 'ditar') return
  const ts = todos(), c = interpretar(o.texto, { terminais: ts.map((x) => ({ id: x.id, projeto: x.projeto.nome, pasta: x.projeto.pasta, titulo: x.titulo, dormindo: x.estado === 'dormindo', desde: x.desde })), projetos: [], atual: atual?.id ?? null })
  naoSePerde('texto' in c && c.texto ? c.texto : o.texto, c.acao === 'escrever' ? ts.find((x) => x.id === c.t) ?? null : atual, 'Você saiu antes de eu entender a fala, e não enviei.')
}
const aoFrase = (n: number, f: (x: string) => void) => ouvirFrases((m) => { if (m.n === n) f(String(m.frase)) })
/** Na demonstração os eventos dos computadores não chegam às telas; a voz dela é a exceção. */
const ouvirFrases = (f: (m: Record<string, unknown>) => void) => aoEvento((m) => { if (m.ev === 'conversa') f(m) })
export const abrirFala = (alvo: { pc: string; t: string } | null = null) => abrir({ q: 'falar', alvo })
