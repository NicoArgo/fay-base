import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Icone, type NomeDeIcone } from './icones'
import { Janela } from './Janelas'
import { ListaViva } from './ListaViva'
import { OrdemDaFila } from './OrdemDaFila'
import { Acao, Barra, Esqueleto, Falha } from './Pecas'
import { quando } from './relogio'
import { escolher } from './selecao'
import { Tempo, useAgora } from './Uso'
import { NUCLEO_ANTIGO, abrirAtualizacao, haQuanto, pedir, type ImagemPaga, type NasImagens, type PromptDeImagem } from './nucleo'

const FORMATOS = ['1:1', '3:2', '2:3', '4:3', '3:4', '16:9', '9:16'], MAX_REFS = 3
const url = (a: string) => 'fay-quadro://i/' + a
type Situacao = 'fazer' | 'fila' | 'gerando' | 'escolher' | 'aprovada' | 'falha'
const DIZ: Record<Situacao, [string, NomeDeIcone]> = { fazer: ['A fazer', 'pronto'], fila: ['Na fila', 'iniciando'], gerando: ['Gerando', 'trabalhando'], escolher: ['Pronta para escolher', 'terminou'], aprovada: ['Aprovada', 'aprovar'], falha: ['FALHA', 'erro'] }
const situacao = (i: PromptDeImagem): Situacao => (i.estado !== 'parado' ? i.estado : i.escolhida ? 'aprovada' : i.versoes.length ? 'escolher' : 'fazer')
const hora = (ms: number) => { const d = new Date(ms), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? 'às ' + h : `em ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${h}` }
const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
type Avisar = (texto: string, tipo?: 'info' | 'falha' | 'feito', desfazer?: () => unknown) => number

/** Quantas o Nano Banana ainda faz. O Google só avisa quando acaba: a conta é da FAY, e por isso "umas". */
const restam = (c: NonNullable<NasImagens['cota']>, agora: number) => (!c.volta || c.volta <= agora ? c.limite : c.acabou ? 0 : Math.max(0, c.limite - c.usadas))
function CotaDoBanana({ c }: { c: NonNullable<NasImagens['cota']> }) {
  const agora = useAgora(), aberta = !!c.volta && c.volta > agora, n = restam(c, agora), usado = Math.round((1 - n / c.limite) * 100)
  const diz = n ? (n === 1 ? 'resta uma' : `restam umas ${n}`) + ` de ${c.limite}` : c.acabou ? 'acabou' : 'pode acabar já'
  return <div className="cota"><Barra agente="agy" nome="Nano Banana" valor={usado} diz={diz} dica={`A FAY conta as que saem daqui e aprende o limite quando o Google recusa. Imagem feita fora dela, ou no outro computador, não entra na conta.${aberta ? ' Renova ' + quando(c.volta!, agora) + '.' : ''}`} />
    {aberta && <Tempo c={{ grupo: '', nome: '5 horas', usado, volta: c.volta }} agora={agora} curto />}</div>
}

const dolar = (v: number) => 'US$ ' + v.toFixed(2).replace('.', ',')
const custam = (l: PromptDeImagem[]) => l.reduce((s, i) => s + (i.preco ?? 0), 0)
/** Pagar é sempre um clique, com o valor escrito no botão. O núcleo recusa se o valor de lá for maior que o dito aqui. */
const pagar = (l: PromptDeImagem[]) => pedir('imagensPagar', { ids: l.map((i) => i.id), ate: custam(l) })

/** A reserva para quando a cota acaba (dono, 26/12/2026): a chave do Google, o teto do mês e o que já foi. */
function JanelaDaPaga({ p, aoFechar }: { p: ImagemPaga; aoFechar: () => void }) {
  const [chave, setChave] = useState(''), [teto, setTeto] = useState(String(p.teto).replace('.', ',')), [erro, setErro] = useState('')
  const novo = teto.trim() ? Number(teto.replace(',', '.')) : NaN, falhou = (e: Error) => setErro(e.message)
  const ajustar = async (a: { chave?: string; teto?: number }) => { setErro(''); await pedir('imagensPaga', a) }
  return <Janela titulo="Imagem paga" aoFechar={aoFechar}>
    <p className="dica">Quando a cota do seu plano acaba, dá para pagar uma imagem pela API do Google em vez de esperar. Só o seu clique paga, e o valor vem escrito no botão.</p>
    <Barra nome="Pago neste mês" valor={p.ilegivel ? null : p.teto ? Math.min(100, Math.round((p.mes / p.teto) * 100)) : 100} diz={p.ilegivel ? 'indisponível' : `${dolar(p.mes)} de ${dolar(p.teto)}`} />
    <form className="par" onSubmit={(e) => e.preventDefault()}><label className="rotulo">Teto por mês, em dólar<input className="campo" inputMode="decimal" value={teto} onChange={(e) => setTeto(e.target.value)} /></label>
      <Acao icone="aprovar" disabled={!Number.isFinite(novo) || (novo === p.teto && !p.ilegivel)} aoErro={falhou} aoClicar={() => ajustar({ teto: novo })}>Guardar teto</Acao></form>
    <form className="par" onSubmit={(e) => e.preventDefault()}><label className="rotulo">{p.temChave ? 'Trocar a chave do Google' : 'Chave do Google'}<input className="campo" type="password" autoComplete="off" spellCheck={false} value={chave} onChange={(e) => setChave(e.target.value)} /></label>
      <Acao icone="aprovar" disabled={!chave.trim()} aoErro={falhou} aoClicar={async () => { await ajustar({ chave }); setChave('') }}>Guardar chave</Acao></form>
    {erro && <Falha>{erro}</Falha>}
    <p className="dica" role="status">{p.temChave ? 'Há uma chave guardada neste computador. Ela não volta para a tela.' : 'Sem chave, nada pode ser pago. Crie em aistudio.google.com/api-keys, num projeto só para isto.'}</p>
    <p className="dica">No Google, use saldo pré-pago com a recarga automática desligada: é a trava que vale para os dois computadores juntos. Este teto conta só o que sai daqui. Preços de {p.preco.split('-').reverse().join('/')}.</p>
    <footer>{p.temChave && <Acao icone="descartar" aoErro={falhou} aoClicar={() => ajustar({ chave: '' })}>Tirar a chave</Acao>}<button className="botao principal" onClick={aoFechar}>Pronto</button></footer>
  </Janela>
}

/** As três mesas. Gerar outra de uma peça que já tem imagem não a tira da frente dele: ela segue em Para escolher. */
const FILTROS = [['escolher', 'Para escolher', 'espera'], ['fazer', 'A fazer', 'editar'], ['prontas', 'Prontas', 'aprovar']] as const
type Filtro = (typeof FILTROS)[number][0]
/** Só com a lista não há mesas: tudo o que falta aprovar fica junto, como era antes da grade. */
type Vista = Filtro | 'abertas'
const cabe = (i: PromptDeImagem, f: Vista) => (f === 'abertas' ? mesa(i) !== 'prontas' : mesa(i) === f)
/** O dono gosta das duas formas (27/12/2026): cada uma se liga e desliga, e pelo menos uma fica. */
type Jeito = 'lista' | 'grade' | 'as-duas'
const lerJeito = (): Jeito => { const j = localStorage.getItem('fay.imagens.jeito'); return j === 'lista' || j === 'grade' ? j : 'as-duas' }
const mesa = (i: PromptDeImagem): Filtro => (i.escolhida ? 'prontas' : i.versoes.length ? 'escolher' : 'fazer')
/** O que a tela mostra de cada peça: a versão que ele abriu, a aprovada ou a mais nova. É ela que o Aprovar leva. */
const aMostra = (i: PromptDeImagem, vista?: string) => i.versoes.find((x) => x.arquivo === vista) ?? i.versoes.find((x) => x.arquivo === i.escolhida) ?? i.versoes.at(-1)
const porLista = (l: PromptDeImagem[]) => { const m = new Map<string, PromptDeImagem[]>(); for (const i of l) m.set(i.lista, [...(m.get(i.lista) ?? []), i]); return [...m] }
/** Um por um, e um que falha não segura os outros. */
async function cada(l: PromptDeImagem[], f: (i: PromptDeImagem) => Promise<unknown>) {
  const foi: PromptDeImagem[] = []; let falhou: Error | null = null
  for (const i of l) try { await f(i); foi.push(i) } catch (e) { falhou ??= e as Error }
  return { foi, falhou }
}

/** O modo Imagens (dono, 25/12/2026): os prompts por projeto, um clique para gerar, e as versões para escolher. Desde 27/12/2026 é uma
    grade com a barra de decisão sempre embaixo, no mesmo lugar, para uma ou para várias. */
export function Imagens({ dados, falta, avisar, dispensar, aoErro, lugarDoAviso }: { dispensar: (id: number) => void; dados: NasImagens | null; falta: string; avisar: Avisar; aoErro: (e: Error) => void; lugarDoAviso: (e: HTMLElement | null) => void }) {
  const itens = useMemo(() => dados?.itens ?? [], [dados])
  const [projeto, setProjeto] = useState(() => localStorage.getItem('fay.imagens.projeto') ?? '')
  const [aberto, setAberto] = useState(() => localStorage.getItem('fay.imagens.aberto') ?? '')
  const [filtroDele, setFiltro] = useState<Vista | null>(null), [jeito, setJeito] = useState(lerJeito), [vistas, setVistas] = useState<Record<string, string>>({})
  const [marcados, setMarcados] = useState<string[]>([]), ancora = useRef<string | null>(null)
  const [naPaga, setNaPaga] = useState(false)
  const lista = useRef<HTMLDivElement>(null), tela = useRef<HTMLElement>(null), guardar = useRef<() => Promise<boolean>>(async () => true), agindo = useRef(false), feitas = useRef<(() => unknown)[]>([]), oAviso = useRef(0)
  const projetos = useMemo(() => [...new Map(itens.map((i) => [i.projeto.pasta, i.projeto])).values()], [itens])
  const oProjeto = projetos.some((p) => p.pasta === projeto) ? projeto : projetos[0]?.pasta ?? ''
  const doProjeto = useMemo(() => itens.filter((i) => i.projeto.pasta === oProjeto), [itens, oProjeto])
  const conta = (f: Vista) => doProjeto.filter((i) => cabe(i, f)).length, soLista = jeito === 'lista'
  // Sem escolha dele, abre onde há o que fazer.
  const filtro: Vista = soLista ? (filtroDele === 'prontas' ? 'prontas' : 'abertas') : (filtroDele !== 'abertas' && filtroDele) || (FILTROS.map(([f]) => f).find((f) => conta(f)) ?? 'escolher')
  const daqui = useMemo(() => doProjeto.filter((i) => cabe(i, filtro)), [doProjeto, filtro])
  const grupos = useMemo(() => porLista(daqui), [daqui])
  /** A listinha ao lado da grade mostra o projeto num relance, sem depender do filtro: é ela que diz onde estão as outras. */
  const aoLado = useMemo(() => (jeito === 'as-duas' ? porLista(doProjeto.filter((i) => (mesa(i) === 'prontas') === (filtro === 'prontas'))) : []), [jeito, doProjeto, filtro])
  const ordem = grupos.flatMap(([, g]) => g)
  // A que mudou de mesa continua aberta quando não há outra: dá para conferir e voltar atrás.
  const atual = doProjeto.find((i) => i.id === aberto) ?? ordem[0] ?? null
  const escolhidos = ordem.filter((i) => marcados.includes(i.id))
  const abrir = (id: string) => { localStorage.setItem('fay.imagens.aberto', id); setAberto(id); setFiltro(filtro); ancora.current = id }
  /** Liga ou desliga uma das duas. A última não se desliga: o clique nela traz a outra. */
  const mostrar = (q: 'lista' | 'grade') => {
    const j: Jeito = jeito === 'as-duas' ? (q === 'lista' ? 'grade' : 'lista') : 'as-duas'
    localStorage.setItem('fay.imagens.jeito', j); setJeito(j); setMarcados([])
    // Ao sair da lista, a grade abre na mesa da imagem que está à vista.
    if (soLista && atual) setFiltro(mesa(atual))
  }
  const naFila = itens.filter((i) => i.estado === 'fila').length, gerando = itens.find((i) => i.estado === 'gerando')
  const esperando = itens.filter((i) => i.estado === 'fila' && !i.pagar), paga = dados?.paga

  const gerar = async (l: PromptDeImagem[]) => { setFiltro(filtro); if (!(await guardar.current()) && l.some((i) => i.id === atual?.id)) throw new Error('O prompt está vazio.'); await pedir<number>('imagensGerar', { ids: l.map((i) => i.id) }); setMarcados([]) }
  /** Faz com todas, abre a próxima e deixa um Desfazer só. Uma leva por vez: a tecla repetida no meio cairia nas mesmas. */
  const decidir = async (l: PromptDeImagem[], f: (i: PromptDeImagem) => Promise<unknown>, diz: (foi: PromptDeImagem[]) => string, volta: (foi: PromptDeImagem[]) => Promise<unknown>) => {
    if (agindo.current || !l.length) return
    agindo.current = true
    try {
      await guardar.current()
      const { foi, falhou } = await cada(l, f), saiu = new Set(foi.map((i) => i.id))
      if (foi.length) {
        setFiltro(filtro); setMarcados((m) => m.filter((id) => !saiu.has(id)))
        const n = ordem.findIndex((i) => i.id === atual?.id), prox = n >= 0 && saiu.has(atual!.id) ? [...ordem.slice(n + 1), ...ordem.slice(0, n).reverse()].find((i) => !saiu.has(i.id)) : null
        if (prox) abrir(prox.id)
        // Um aviso de decisão por vez, para o lugar dele não crescer. As anteriores se desfazem com Ctrl+Z, da mais nova para a mais velha.
        dispensar(oAviso.current)
        const voltar = async () => { if (!feitas.current.includes(voltar)) return; feitas.current = feitas.current.filter((x) => x !== voltar); dispensar(id); try { await volta(foi); abrir(foi[0]!.id); setFiltro(filtro) } catch (e) { aoErro(e as Error) } }
        const id = oAviso.current = avisar(diz(foi), 'feito', voltar); feitas.current = [...feitas.current, voltar].slice(-20)
      }
      if (falhou) aoErro(falhou)
    } catch (e) { aoErro(e as Error) } finally { agindo.current = false }
  }
  const porAprovar = (l: PromptDeImagem[]) => l.filter((i) => { const v = aMostra(i, vistas[i.id]); return v && v.arquivo !== i.escolhida })
  const aprovar = (l: PromptDeImagem[]) => decidir(porAprovar(l), (i) => pedir('imagensAprovar', { id: i.id, arquivo: aMostra(i, vistas[i.id])!.arquivo }),
    (foi) => (foi.length > 1 ? `${foi.length} aprovadas. Estão` : 'Aprovada. Está') + ` em Prontas e na pasta arte-gerada de ${foi[0]!.projeto.nome}.`,
    async (foi) => { const { falhou } = await cada(foi, (i) => pedir('imagensAprovar', { id: i.id, arquivo: i.escolhida })); if (falhou) throw falhou; avisar('Aprovação desfeita. A cópia em arte-gerada ficou.') })
  const desaprovar = (l: PromptDeImagem[]) => decidir(l.filter((i) => i.escolhida), (i) => pedir('imagensAprovar', { id: i.id }),
    (foi) => (foi.length > 1 ? `${foi.length} voltaram` : 'Voltou') + ' para escolher. A cópia em arte-gerada ficou.',
    async (foi) => { const { falhou } = await cada(foi, (i) => pedir('imagensAprovar', { id: i.id, arquivo: i.escolhida })); if (falhou) throw falhou })
  const tirar = (l: PromptDeImagem[]) => decidir(l, (i) => pedir('imagensTirar', { id: i.id }),
    (foi) => (foi.length > 1 ? `${foi.length} saíram da lista. Os arquivos ficam.` : `"${foi[0]!.titulo}" saiu da lista. O arquivo fica.`),
    // De trás para a frente: cada uma guardou o lugar que tinha quando as anteriores já haviam saído.
    async (foi) => { const { falhou } = await cada([...foi].reverse(), (i) => pedir('imagensDevolver', { id: i.id })); if (falhou) throw falhou })

  const alvos = escolhidos.length ? escolhidos : atual ? [atual] : [], n = escolhidos.length, aprovaveis = porAprovar(alvos).length
  const marcarTodas = () => { setFiltro(filtro); setMarcados(n === ordem.length ? [] : ordem.map((i) => i.id)) }
  const marcar = (e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }, id: string) => {
    setFiltro(filtro); setMarcados(escolher(escolhidos.map((i) => i.id), ordem.map((i) => i.id), id, ancora.current ?? atual?.id ?? null, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey }))
    if (!e.shiftKey) ancora.current = id
  }
  /** Setas pela grade: para os lados é a ordem; para cima e para baixo, a peça mais perto na outra linha. */
  const andar = (k: string) => {
    const ps = [...(lista.current?.querySelectorAll<HTMLElement>('.prompt') ?? [])], de = ps.findIndex((p) => p.dataset.vivo === atual?.id); if (!ps.length) return
    let para = de + (k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0)
    if (de >= 0 && (k === 'ArrowDown' || k === 'ArrowUp')) {
      const c = ps.map((p) => p.getBoundingClientRect()), eu = c[de]!, desce = k === 'ArrowDown', la = c.map((r, i) => ({ r, i })).filter(({ r }) => (desce ? r.top > eu.top + 4 : r.top < eu.top - 4))
      if (!la.length) return
      const linha = desce ? Math.min(...la.map(({ r }) => r.top)) : Math.max(...la.map(({ r }) => r.top))
      para = la.filter(({ r }) => Math.abs(r.top - linha) < 4).sort((a, b) => Math.abs(a.r.left - eu.left) - Math.abs(b.r.left - eu.left))[0]!.i
    }
    const v = ps[Math.max(0, Math.min(ps.length - 1, para))]!; abrir(v.dataset.vivo!); v.querySelector<HTMLElement>('.abre')?.focus()
  }
  const teclas = useRef((_: KeyboardEvent) => {})
  teclas.current = (e) => {
    // Só o que é desta tela: escrevendo, na lista de terminais, com janela aberta ou com a conversa por cima, a tecla é de outro.
    if (e.defaultPrevented || e.altKey || !tela.current || tela.current.closest('[inert]') || (e.target as Element).closest?.('input, textarea, select, .lateral, .menu, .conversa') || document.querySelector('dialog[open], .imagem-grande, .menu')) return
    const nossa = (f: () => unknown) => { e.preventDefault(); if (!e.repeat) f() }, k = e.key.toLowerCase()
    if (e.ctrlKey || e.metaKey) { if (e.shiftKey) return; if (k === 'a') nossa(marcarTodas); else if (k === 'z' && feitas.current.length) nossa(feitas.current.at(-1)!) }
    else if (k === 'a' && aprovaveis) nossa(() => aprovar(alvos))
    else if (k === 'delete' && alvos.length) nossa(() => tirar(alvos))
    else if (k === 'escape' && n) nossa(() => setMarcados([]))
    else if (/^arrow/.test(k)) { e.preventDefault(); andar(e.key) }
  }
  useEffect(() => { const f = (e: KeyboardEvent) => teclas.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [])

  if (!dados && falta) return <section className="imagens"><div className="vazia" role="alert"><Icone n="erro" /><p>{falta === NUCLEO_ANTIGO ? falta + ' Suas listas estão guardadas.' : 'Não li os prompts. ' + falta}</p><div className="acoes"><button className="botao principal" onClick={abrirAtualizacao}><Icone n="reiniciar" />Atualizar</button></div></div></section>
  if (!dados) return <section className="imagens"><Esqueleto linhas={5} dizer="Carregando os prompts" /></section>
  if (!itens.length) return <section className="imagens"><div className="vazia"><Icone n="imagens" /><p>Nenhum prompt ainda. Peça a um terminal: "faz os prompts de imagem disso", e eles aparecem aqui.</p></div></section>
  const v = atual && aMostra(atual, vistas[atual.id]), ocupado = !!atual && (atual.estado === 'gerando' || atual.estado === 'fila')
  return (
    <section className={'imagens jeito-' + jeito} aria-label="Imagens" ref={tela}>
      <div className="imagens-topo">
        <div className="imagens-projetos" role="group" aria-label="Projeto">{projetos.map((p) => { const n = itens.filter((i) => i.projeto.pasta === p.pasta && !i.escolhida).length; return <button key={p.pasta} className="filtro" aria-pressed={p.pasta === oProjeto} style={{ '--cor': p.cor ?? 'var(--muted)' } as object} onClick={() => { localStorage.setItem('fay.imagens.projeto', p.pasta); setProjeto(p.pasta); setMarcados([]); setFiltro(null) }}><i className="ponto" />{p.nome}<span title={n + ' sem aprovação'}>{n}</span></button> })}</div>
        <div className="imagens-filtros" role="group" aria-label="Situação">{(soLista ? ([['abertas', 'Na lista', 'editar'], FILTROS[2]] as const) : FILTROS).map(([f, nome, icone]) => <button key={f} className="filtro" aria-pressed={f === filtro} onClick={() => { const x = doProjeto.find((i) => cabe(i, f)); setMarcados([]); if (x) abrir(x.id); setFiltro(f) }}><Icone n={icone} />{nome}<span>{conta(f)}</span></button>)}</div>
        <div className="imagens-jeito" role="group" aria-label="Como mostrar">{(['lista', 'grade'] as const).map((q) => <button key={q} className="filtro" aria-pressed={jeito === q || jeito === 'as-duas'} title={q === 'lista' ? 'Os nomes, com a miniatura' : 'As imagens grandes, por situação'} onClick={() => mostrar(q)}>{q === 'lista' ? 'Lista' : 'Grade'}</button>)}</div>
        <button className="filtro marca-todas" disabled={!ordem.length} title="Marcar todas à vista (Ctrl+A). Shift+clique marca até ali" onClick={marcarTodas}><Icone n="todos" />{n > 0 && n === ordem.length ? 'Desmarcar todas' : 'Marcar todas'}</button>
      </div>
      {jeito === 'as-duas' && <nav className="imagens-ao-lado" aria-label="Lista de imagens">
        {aoLado.map(([nome, g]) => <div key={nome} role="group" aria-label={nome}><h3>{nome}</h3>
          {g.map((i) => { const s = situacao(i), capa = aMostra(i, vistas[i.id])?.arquivo; return <button key={i.id} className={'na-lista ' + s} aria-current={i.id === atual?.id || undefined} onClick={() => { if (mesa(i) !== filtro) setMarcados([]); abrir(i.id); setFiltro(mesa(i)); requestAnimationFrame(() => lista.current?.querySelector(`[data-vivo="${i.id}"]`)?.scrollIntoView({ block: 'nearest' })) }}>
            {capa ? <img src={url(capa)} alt="" loading="lazy" draggable={false} /> : <Icone n="imagens" />}<span className="nome" title={i.titulo}>{i.titulo}</span><small className="situacao"><Icone n={DIZ[s][1]} /><span>{s === 'escolher' ? 'Pronta' : DIZ[s][0]}</span></small></button> })}
        </div>)}
        {!aoLado.length && <p className="vazio">{filtro === 'prontas' ? 'Nenhuma aprovada ainda.' : 'Tudo aprovado. Estão em Prontas.'}</p>}
      </nav>}
      <div className="imagens-lista">
        <ListaViva alvo={lista} ids={ordem.map((i) => i.id)}><div className="imagens-rolagem" ref={lista}>
          {!ordem.length && <p className="vazio">{filtro === 'abertas' ? 'Tudo aprovado neste projeto. Estão em Prontas.' : filtro === 'escolher' ? 'Nada esperando escolha neste projeto.' : filtro === 'fazer' ? 'Nada por gerar neste projeto.' : 'Nenhuma aprovada neste projeto ainda.'}</p>}
          {grupos.map(([nome, g]) => { const todos = g.every((i) => marcados.includes(i.id)); return <div key={nome} role="group" aria-label={nome}>
            <h3><span>{nome}</span>{grupos.length > 1 && <button className="limpa" onClick={() => { setFiltro(filtro); setMarcados((m) => (todos ? m.filter((id) => !g.some((i) => i.id === id)) : [...new Set([...m, ...g.map((i) => i.id)])])) }}>{todos ? 'Desmarcar' : 'Marcar estas'}</button>}</h3>
            <div className={soLista ? 'imagens-linhas' : 'imagens-grade'}>{g.map((i) => { const s = situacao(i), capa = aMostra(i, vistas[i.id])?.arquivo, marcada = marcados.includes(i.id); return (
              <div key={i.id} data-vivo={i.id} className={'prompt ' + s + (marcada ? ' marcada' : '')} aria-current={i.id === atual?.id || undefined}>
                <button className="abre" onClick={(e) => (e.ctrlKey || e.metaKey || e.shiftKey ? marcar(e, i.id) : abrir(i.id))}>
                  {capa ? <img src={url(capa)} alt="" loading="lazy" draggable={false} /> : <span className="sem-imagem"><Icone n="imagens" /></span>}
                  <span className="nome" title={i.titulo}>{i.titulo}</span><small key={s} className="situacao troca"><Icone n={DIZ[s][1]} /><span>{s === 'escolher' ? 'Pronta' : DIZ[s][0]}{i.versoes.length > 1 && `, ${i.versoes.length} versões`}{i.opcional && ', opcional'}{i.sugestao && ', texto novo'}</span></small></button>
                <button className="marca-peca" role="checkbox" aria-checked={marcada} aria-label={'Marcar ' + i.titulo} onClick={(e) => marcar(e, i.id)}><i>{marcada && <Icone n="aprovar" />}</i></button>
              </div>) })}</div>
          </div> })}
        </div></ListaViva>
        <footer className="imagens-fila">
          {dados.pronto && dados.cota && <CotaDoBanana c={dados.cota} />}
          {!dados.pronto && <p role="alert"><Icone n="erro" />O Antigravity não está instalado neste computador.</p>}
          {dados.pausa && <div className="pausa" role="status"><p><Icone n="pausar" /><span>{dados.pausa.motivo} {dados.pausa.ate ? (dados.sozinha ? `Continuo sozinha ${hora(dados.pausa.ate)}.` : `Volta ${hora(dados.pausa.ate)}.`) : /cota/i.test(dados.pausa.motivo) ? 'O Google não disse quando volta.' : ''}</span></p><Acao icone="continuar" aoErro={aoErro} aoClicar={() => pedir('imagensContinuar')}>{/cota/i.test(dados.pausa.motivo) ? 'Tentar agora' : 'Continuar'}</Acao>
            {paga?.pode && esperando.length > 0 && <Acao icone="imagens" title="Pela API do Google, sem esperar a cota" aoErro={aoErro} aoClicar={() => pagar(esperando)}>{esperando.length === 1 ? 'Pagar a que espera' : `Pagar as ${esperando.length} que esperam`}, até uns {dolar(custam(esperando))}</Acao>}</div>}
          {naFila > 1 && <OrdemDaFila itens={itens} abrir={(id) => { const i = itens.find((x) => x.id === id)!; setProjeto(i.projeto.pasta); setMarcados([]); abrir(id); setFiltro(mesa(i)) }} aoErro={aoErro} />}
          <div className="imagens-ajustes"><label className="sozinha"><input type="checkbox" checked={dados.sozinha} onChange={(e) => pedir('imagensAjustar', { sozinha: e.target.checked }).catch(aoErro)} />Continuar sozinha quando a cota voltar</label>
            {paga && <button className="limpa paga" onClick={() => setNaPaga(true)}>{paga.temChave ? (paga.ilegivel ? 'Imagem paga: gasto indisponível' : `Pago neste mês: ${dolar(paga.mes)} de ${dolar(paga.teto)}`) : 'Imagem paga: desligada'}</button>}</div>
          {naPaga && paga && <JanelaDaPaga p={paga} aoFechar={() => setNaPaga(false)} />}
        </footer>
      </div>
      {atual && <Aberto key={atual.id} i={atual} itens={itens} pausada={!!dados.pausa} paga={paga} vista={v ?? undefined} aoVer={(a) => setVistas((x) => ({ ...x, [atual.id]: a }))} guardarAgora={guardar} avisar={avisar} aoErro={aoErro} />}
      {/* Lugar reservado: o aviso por cima tapava o Aprovar da imagem seguinte (medido em 27/12/2026). */}
      <div className="imagens-avisos">
        {(gerando || (naFila > 0 && !dados.pausa)) && <p role="status"><Icone n="trabalhando" /><span>{gerando ? 'Gerando ' + gerando.titulo : 'Na fila'}{naFila > 0 && `, mais ${naFila} na fila`}</span></p>}
        <div className="lugar-do-aviso" ref={lugarDoAviso} />
      </div>
      <div className="imagens-decidir" role="group" aria-label="Decidir">
        {n > 0 ? <>
          <b role="status">{n} {n === 1 ? 'marcada' : 'marcadas'}</b>
          {aprovaveis > 0 && <Acao key="aprovar" icone="aprovar" className="botao principal" aoErro={aoErro} aoClicar={() => aprovar(escolhidos)}>{aprovaveis === 1 ? 'Aprovar' : `Aprovar as ${aprovaveis}`}<kbd>A</kbd></Acao>}
          {filtro === 'prontas' ? <Acao key="desaprovar" icone="desfazer" aoErro={aoErro} aoClicar={() => desaprovar(escolhidos)}>Tirar a aprovação</Acao>
            : <Acao key="gerar" icone="imagens" className={'botao' + (aprovaveis ? '' : ' principal')} aoErro={aoErro} aoClicar={() => gerar(escolhidos)}>{filtro === 'fazer' || !aprovaveis ? 'Gerar' : 'Gerar outra'} {n === 1 ? 'da marcada' : `das ${n} marcadas`}</Acao>}
          <button className="botao" onClick={() => setMarcados([])}><Icone n="fechar" />Desmarcar<kbd>Esc</kbd></button>
        </> : atual ? <>
          <b className="nome">{atual.titulo}</b>
          {v && (atual.escolhida === v.arquivo ? <Acao key="desaprovar" icone="desfazer" aoErro={aoErro} aoClicar={() => desaprovar([atual])}>Tirar a aprovação</Acao>
            : <Acao key={'aprovar' + atual.id} icone="aprovar" className="botao principal" aoErro={aoErro} aoClicar={() => aprovar([atual])}>Aprovar<kbd>A</kbd></Acao>)}
          {ocupado ? <button className="botao" onClick={() => pedir('imagensCancelar', { id: atual.id }).catch(aoErro)}><Icone n="parar" />{atual.estado === 'fila' ? 'Tirar da fila' : 'Cancelar'}</button>
            : <Acao key={'gerar' + atual.id} icone="imagens" className={'botao' + (v ? '' : ' principal')} aoErro={aoErro} aoClicar={() => gerar([atual])}>{v ? 'Gerar outra' : 'Gerar'}</Acao>}
          {atual.estado === 'fila' && !atual.pagar && paga?.pode && <Acao key="pagar" icone="imagens" title="Pela API do Google, sem esperar a cota" aoErro={aoErro} aoClicar={async () => { if (!(await guardar.current())) throw new Error('O prompt está vazio.'); await pagar([atual]) }}>Pagar esta, até uns {dolar(atual.preco ?? 0)}</Acao>}
          {v && <Acao key={'ref' + v.arquivo} icone="ligar" disabled={atual.refs.length >= MAX_REFS || atual.refs.includes(v.arquivo)} title="A próxima geração parte desta imagem" aoErro={aoErro} aoClicar={() => pedir('imagensReferencia', { id: atual.id, arquivo: v.arquivo })}>Usar como referência</Acao>}
        </> : <span>Nada aberto.</span>}
        {alvos.length > 0 && <button className="botao tirar" onClick={() => tirar(alvos)}><Icone n="descartar" />{n > 1 ? `Tirar as ${n} da lista` : 'Tirar da lista'}<kbd>Del</kbd></button>}
      </div>
    </section>
  )
}

/** Todas as imagens já geradas, de qualquer prompt e projeto, para uma servir de referência a outra (dono, 26/12/2026). O clique põe, e o segundo tira. */
function EscolherReferencia({ i, itens, aoFechar, aoErro }: { i: PromptDeImagem; itens: PromptDeImagem[]; aoFechar: () => void; aoErro: (e: Error) => void }) {
  const [onde, setOnde] = useState(''), [busca, setBusca] = useState(''), arquivo = useRef<HTMLInputElement>(null)
  const todas = useMemo(() => itens.flatMap((x) => x.versoes.map((v) => ({ x, v }))).sort((a, b) => b.v.quando - a.v.quando), [itens])
  const projetos = [...new Map(todas.map(({ x }) => [x.projeto.pasta, x.projeto])).values()], cheio = i.refs.length >= MAX_REFS
  const vistas = todas.filter(({ x }) => (!onde || x.projeto.pasta === onde) && semAcento(`${x.titulo} ${x.lista} ${x.projeto.nome}`).includes(semAcento(busca.trim())))
  const por = (a: { arquivo?: string; caminho?: string; tirar?: string }) => pedir('imagensReferencia', { id: i.id, ...a })
  return <Janela titulo={'Referência para ' + i.titulo} imensa aoFechar={aoFechar}>
    <div className="catalogo-filtros">
      <input className="campo" data-foco type="search" aria-label="Procurar imagem" placeholder="Procurar pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div className="catalogo-projetos" role="group" aria-label="Projeto"><button className="filtro" aria-pressed={!onde} onClick={() => setOnde('')}>Todas<span>{todas.length}</span></button>
        {projetos.map((p) => <button key={p.pasta} className="filtro" aria-pressed={onde === p.pasta} style={{ '--cor': p.cor ?? 'var(--muted)' } as object} onClick={() => setOnde(p.pasta)}><i className="ponto" />{p.nome}<span>{todas.filter(({ x }) => x.projeto.pasta === p.pasta).length}</span></button>)}</div>
    </div>
    <div className="catalogo">
      {vistas.map(({ x, v }) => { const posta = i.refs.includes(v.arquivo); return <button key={v.arquivo} aria-pressed={posta} disabled={cheio && !posta} title={`${x.titulo}, ${x.projeto.nome}`} onClick={() => por(posta ? { tirar: v.arquivo } : { arquivo: v.arquivo }).catch(aoErro)}>
        <img src={url(v.arquivo)} alt="" loading="lazy" /><span className="nome">{x.titulo}</span><small>{x.lista}{x.versoes.length > 1 && `, versão ${x.versoes.indexOf(v) + 1}`}{x.escolhida === v.arquivo && ', aprovada'}</small>{posta && <Icone n="aprovar" />}</button> })}
      {!vistas.length && <p className="vazio">{todas.length ? 'Nenhuma imagem com esse nome.' : 'Nenhuma imagem gerada ainda. Use uma do computador.'}</p>}
    </div>
    <footer>
      <span role="status">{cheio ? `As ${MAX_REFS} que o Banana aceita já foram. Tire uma para trocar.` : `${i.refs.length} de ${MAX_REFS} referências`}</span>
      <input ref={arquivo} type="file" hidden accept="image/png,image/jpeg,image/gif,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) por({ caminho: window.fay.caminhoDe(f) }).catch(aoErro) }} />
      <div className="acoes"><button className="botao" disabled={cheio} onClick={() => arquivo.current?.click()}><Icone n="mais" />Do computador</button><button className="botao principal" onClick={aoFechar}>Pronto</button></div>
    </footer>
  </Janela>
}

/** Quadradinhos que se mexem do centro para fora: cada um sabe a que distância está. */
const Quadradinhos = ({ classe, colunas, linhas }: { classe: string; colunas: number; linhas: number }) => (
  <div className={classe} aria-hidden="true">{Array.from({ length: colunas * linhas }, (_, n) => <i key={n} style={{ '--longe': Math.hypot(n % colunas - (colunas - 1) / 2, Math.floor(n / colunas) - (linhas - 1) / 2).toFixed(2) } as object} />)}</div>
)

function Aberto({ i, itens, pausada, paga, vista: v, aoVer, guardarAgora, avisar, aoErro }: { i: PromptDeImagem; itens: PromptDeImagem[]; pausada: boolean; paga?: ImagemPaga; vista?: PromptDeImagem['versoes'][number]; aoVer: (arquivo: string) => void; /** a barra de decisão grava o texto antes de gerar; devolve se há texto */ guardarAgora: { current: () => Promise<boolean> }; avisar: Avisar; aoErro: (e: Error) => void }) {
  const [texto, setTexto] = useState(i.prompt), [medidas, setMedidas] = useState<Record<string, string>>({}), [grande, setGrande] = useState<string | null>(null), [escolhendo, setEscolhendo] = useState(false), [comTexto, setComTexto] = useState(!i.versoes.length)
  const relogio = useRef(0), pendente = useRef<string | null>(null), daqui = useRef(i.prompt), id = i.id, s = situacao(i)
  /** Grava o que ele digitou. Antes de gerar é obrigatório: sem isto iria o texto de um segundo atrás. */
  const guardar = useCallback(async () => { clearTimeout(relogio.current); const t = pendente.current; if (t === null) return; pendente.current = null; daqui.current = t; await pedir('imagensEditar', { id, prompt: t }) }, [id])
  useEffect(() => () => { guardar().catch(aoErro) }, [guardar, aoErro])
  useEffect(() => { const f = async () => { await guardar(); return !!texto.trim() }; guardarAgora.current = f; return () => { if (guardarAgora.current === f) guardarAgora.current = async () => true } }, [guardar, guardarAgora, texto])
  // Um terminal atualizou o prompt: vale o novo, a não ser que ele esteja escrevendo por cima.
  useEffect(() => { if (pendente.current === null && i.prompt !== daqui.current) { daqui.current = i.prompt; setTexto(i.prompt) } }, [i.prompt])
  useEffect(() => { if (!grande) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setGrande(null) } }; window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true) }, [grande])
  const versoes = [...i.versoes].reverse()
  const quantas = useRef(i.versoes.length), [chegou, setChegou] = useState<string | null>(null)
  useEffect(() => { if (i.versoes.length > quantas.current) { aoVer(i.versoes.at(-1)!.arquivo); setChegou(i.versoes.at(-1)!.arquivo) } quantas.current = i.versoes.length }, [i.versoes])
  const soltar = async (e: DragEvent) => { e.preventDefault(); for (const f of [...e.dataTransfer.files]) await pedir('imagensReferencia', { id, caminho: window.fay.caminhoDe(f) }) }
  // Antes de trocar, grava o que ele digitou: sem isto, o Desfazer devolveria um texto de um segundo atrás.
  const escolherTexto = async (usar: boolean) => {
    await guardar(); await pedir('imagensSugestao', { id, usar })
    avisar(usar ? 'Trocado pelo texto novo.' : 'O seu texto ficou.', 'feito', () => pedir('imagensSugestao', { id, desfazer: true }).catch(aoErro))
  }
  return (
    <article className="imagem-aberta" style={{ '--cor': i.projeto.cor ?? undefined } as object} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { soltar(e).catch(aoErro) }}>
      <header><h2>{i.titulo}</h2><span key={s} className={'situacao troca ' + s} role="status"><Icone n={DIZ[s][1]} />{i.pagar ? 'Paga, na fila' : i.estado === 'fila' && pausada ? 'Na fila, em pausa' : DIZ[s][0]}</span></header>
      {i.sugestao && <div className="imagem-sugestao" role="group" aria-label="Texto novo de um terminal">
        <p><Icone n="terminal" /><span>Um terminal mandou outra versão {haQuanto(i.sugestao.quando)}. O que estava aqui ficou.{i.sugestao.formato !== i.formato && ` Formato novo: ${i.sugestao.formato ?? 'livre'}.`}{i.sugestao.refs.join() !== i.refs.join() && ' As referências também mudam.'}</span></p>
        <pre tabIndex={0} aria-label="O texto novo">{i.sugestao.prompt}</pre>
        <div className="acoes"><Acao icone="aprovar" disabled={i.estado === 'gerando'} aoErro={aoErro} aoClicar={() => escolherTexto(true)}>Usar o novo</Acao><Acao icone="fechar" disabled={i.estado === 'gerando'} aoErro={aoErro} aoClicar={() => escolherTexto(false)}>Ficar com o meu</Acao></div>
      </div>}
      {escolhendo && <EscolherReferencia i={i} itens={itens} aoFechar={() => setEscolhendo(false)} aoErro={aoErro} />}
      {i.erro && <p className="erro" role="alert">{i.erro}</p>}
      <div className={'imagem-palco' + (i.estado === 'gerando' ? ' gerando' : '')}>
        {v ? <button className="imagem-vista" aria-label="Ampliar" onClick={() => setGrande(v.arquivo)}><img key={v.arquivo} src={url(v.arquivo)} alt={i.titulo} onError={() => setChegou(null)} onLoad={(e) => { const m = e.currentTarget; setMedidas((x) => ({ ...x, [v.arquivo]: `${m.naturalWidth} × ${m.naturalHeight}` })) }} /></button>
          : i.estado === 'gerando' ? <div className="esperando-imagem"><Quadradinhos classe="onda" colunas={5} linhas={5} /><p className="vazio">Gerando. A imagem aparece aqui.</p></div> : <p className="vazio">A imagem aparece aqui.</p>}
        {v && v.arquivo === chegou && <Quadradinhos key={chegou} classe={'cortina' + (medidas[chegou] ? ' abre' : '')} colunas={8} linhas={5} />}
      </div>
      {v && <footer>
        <small>{medidas[v.arquivo]}{medidas[v.arquivo] && ', '}{haQuanto(v.quando)}{v.ms ? `, levou ${Math.max(1, Math.round(v.ms / 1000))} s` : ''}{v.custo !== undefined && `, custou ${v.certo ? '' : 'até '}${dolar(v.custo)}`}</small>
        {v.mudou && <p className="dica">O Antigravity mexeu no seu prompt antes de gerar esta.</p>}
        {versoes.length > 1 && <div className="versoes" role="group" aria-label="Versões">{versoes.map((x, n) => <button key={x.arquivo} aria-label={`Versão ${versoes.length - n}`} aria-pressed={x === v} onClick={() => aoVer(x.arquivo)}><img src={url(x.arquivo)} alt="" />{x.arquivo === i.escolhida && <Icone n="aprovar" />}</button>)}</div>}
      </footer>}
      <details className="imagem-texto" open={comTexto} onToggle={(e) => setComTexto(e.currentTarget.open)}>
        <summary>Prompt, referências e formato</summary>
        {i.nota && <p className="dica">{i.nota}</p>}
        <textarea className="campo" aria-label="Prompt" spellCheck={false} value={texto} readOnly={i.estado === 'gerando'} onChange={(e) => { setTexto(e.target.value); if (!e.target.value.trim()) { pendente.current = null; clearTimeout(relogio.current); return } pendente.current = e.target.value; clearTimeout(relogio.current); relogio.current = window.setTimeout(() => guardar().catch(aoErro), 700) }} />
        <div className="imagem-refs" aria-label="Referências">
          <span className="dica">{i.refs.length ? 'Vão junto:' : 'Sem referência.'}</span>
          {i.refs.map((r) => <span key={r} className="ref"><button onClick={() => setGrande(r)} aria-label="Ver a referência"><img src={url(r)} alt="" /></button><button className="botao-icone" aria-label="Tirar a referência" title="Tirar a referência" onClick={() => pedir('imagensReferencia', { id, tirar: r }).catch(aoErro)}><Icone n="fechar" /></button></span>)}
          <button className="botao" title="Escolher entre todas as imagens já criadas. Também dá para soltar um arquivo aqui." disabled={i.estado === 'gerando'} onClick={() => setEscolhendo(true)}><Icone n="ligar" />Pôr referência</button>
        </div>
        <div className="acoes">
          <label className="formato">Formato<select className="campo" value={i.formato ?? ''} disabled={i.estado === 'gerando'} onChange={(e) => pedir('imagensEditar', { id, formato: e.target.value || null }).catch(aoErro)}><option value="">Livre</option>{FORMATOS.map((f) => <option key={f}>{f}</option>)}</select></label>
          {paga?.temChave && <label className="formato" title="Só vale na imagem paga. A da cota sai no tamanho que o Antigravity escolher.">Se paga<select className="campo" value={i.tamanho ?? '1K'} disabled={i.estado === 'gerando'} onChange={(e) => pedir('imagensEditar', { id, tamanho: e.target.value }).catch(aoErro)}><option>1K</option><option>2K</option></select></label>}
          <Acao icone="copiar" aoErro={aoErro} aoClicar={() => navigator.clipboard.writeText(texto)}>Copiar</Acao>
        </div>
      </details>
      {grande && <button className="imagem-grande" aria-label="Fechar a imagem ampliada" autoFocus onClick={() => setGrande(null)}><img src={url(grande)} alt={i.titulo} /></button>}
    </article>
  )
}
