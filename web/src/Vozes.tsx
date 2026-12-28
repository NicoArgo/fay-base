import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icone, type NomeDeIcone } from './icones'
import { Janela } from './Janelas'
import { Acao, Barra, Esqueleto, Falha } from './Pecas'
import { escolher } from './selecao'
import { NUCLEO_ANTIGO, abrirAtualizacao, haQuanto, pedir, type Fala, type NasVozes, type Personagem, type VozDaConta } from './nucleo'

const url = (a: string) => 'fay-quadro://v/' + a, mil = (n: number) => n.toLocaleString('pt-BR'), creditos = (n: number) => `${mil(n)} ${n === 1 ? 'crédito' : 'créditos'}`
type Situacao = 'fazer' | 'fila' | 'gerando' | 'escolher' | 'aprovada' | 'falha'
const DIZ: Record<Situacao, [string, NomeDeIcone]> = { fazer: ['A fazer', 'pronto'], fila: ['Na fila', 'iniciando'], gerando: ['Gerando', 'trabalhando'], escolher: ['Pronta para ouvir', 'terminou'], aprovada: ['Aprovada', 'aprovar'], falha: ['FALHA', 'erro'] }
const situacao = (i: Fala): Situacao => (i.estado !== 'parado' ? i.estado : i.escolhida ? 'aprovada' : i.versoes.length ? 'escolher' : 'fazer')
const FILTROS = [['escolher', 'Para ouvir', 'espera'], ['fazer', 'A fazer', 'editar'], ['prontas', 'Prontas', 'aprovar']] as const
type Filtro = (typeof FILTROS)[number][0]
const mesa = (i: Fala): Filtro => (i.escolhida ? 'prontas' : i.versoes.length ? 'escolher' : 'fazer')
/** A versão que ele abriu, a aprovada ou a mais nova. É ela que o Aprovar leva. */
const aMostra = (i: Fala, vista?: string) => i.versoes.find((x) => x.arquivo === vista) ?? i.versoes.find((x) => x.arquivo === i.escolhida) ?? i.versoes.at(-1)
const custam = (l: Fala[]) => l.reduce((s, i) => s + i.custa, 0)
/** O Solta é o mais teatral, e às vezes troca palavra; o Firme obedece mais ao texto. */
const JEITOS = [[0, 'Solta', 'Mais emoção e exagero. Às vezes troca uma palavra'], [0.5, 'Natural', 'O meio do caminho'], [1, 'Firme', 'Sempre parecida, com menos emoção']] as const
type Avisar = (texto: string, tipo?: 'info' | 'falha' | 'feito', desfazer?: () => unknown) => number
async function cada(l: Fala[], f: (i: Fala) => Promise<unknown>) {
  const foi: Fala[] = []; let falhou: Error | null = null
  for (const i of l) try { await f(i); foi.push(i) } catch (e) { falhou ??= e as Error }
  return { foi, falhou }
}

/** Um som por vez na tela toda: tocar outro cala o de antes, e o mesmo botão para. */
function useSom(aoErro: (e: Error) => void) {
  const [tocando, setTocando] = useState<string | null>(null), som = useRef<HTMLAudioElement | null>(null)
  const parar = useCallback(() => { som.current?.pause(); som.current = null; setTocando(null) }, [])
  const tocar = useCallback((arquivo: string) => {
    const mesmo = som.current?.dataset.arquivo === arquivo; parar(); if (mesmo) return
    const a = new Audio(url(arquivo)); a.dataset.arquivo = arquivo; som.current = a; setTocando(arquivo)
    a.onended = () => { if (som.current === a) parar() }
    a.play().catch((e: Error) => { if (som.current !== a) return; parar(); if (e.name !== 'AbortError') aoErro(new Error('Não consegui tocar esse som.')) })
  }, [parar, aoErro])
  useEffect(() => parar, [parar])
  return { tocando, tocar, parar }
}
type Som = ReturnType<typeof useSom>
const Tocar = ({ som, arquivo, nome, className = 'botao-icone' }: { som: Som; arquivo: string; nome: string; className?: string }) => { const toca = som.tocando === arquivo; return <button className={className + ' vozes-tocar'} aria-label={(toca ? 'Parar ' : 'Ouvir ') + nome} aria-pressed={toca} onClick={() => som.tocar(arquivo)}><Icone n={toca ? 'parar' : 'retomar'} /></button> }

function JanelaDaConta({ d, aoFechar }: { d: NasVozes; aoFechar: () => void }) {
  const [chave, setChave] = useState(''), [erro, setErro] = useState(''), c = d.conta
  const por = async (k: string) => { setErro(''); await pedir('vozesChave', { chave: k }); setChave('') }
  return <Janela titulo="Conta do ElevenLabs" aoFechar={aoFechar}>
    <p className="dica">Só o seu clique gera, e o botão diz quantos créditos leva. Antes de cada fala eu leio quanto resta, e paro em vez de passar do plano.</p>
    <form className="par" onSubmit={(e) => e.preventDefault()}><label className="rotulo">{d.temChave ? 'Trocar a chave' : 'Chave do ElevenLabs'}<input className="campo" data-foco type="password" autoComplete="off" spellCheck={false} value={chave} onChange={(e) => setChave(e.target.value)} /></label>
      <Acao icone="aprovar" disabled={!chave.trim()} aoErro={(e) => setErro(e.message)} aoClicar={() => por(chave)}>Guardar chave</Acao></form>
    {erro && <Falha>{erro}</Falha>}
    <p className="dica" role="status">{d.temChave ? `Há uma chave guardada neste computador${c?.plano ? `, do plano ${c.plano === 'free' ? 'grátis' : c.plano}` : ''}. Ela não volta para a tela.` : 'Crie em elevenlabs.io, em API Keys. Se ela pedir permissões, libere fala, vozes (ler, criar e guardar) e a leitura da conta.'}</p>
    <p className="dica">O plano grátis não vale para uso comercial, e quem publica o som precisa dar crédito ao ElevenLabs. O que foi gerado nele continua assim, mesmo que você assine depois.</p>
    <footer>{d.temChave && <Acao icone="descartar" aoErro={(e) => setErro(e.message)} aoClicar={() => por('')}>Tirar a chave</Acao>}<button className="botao principal" onClick={aoFechar}>Pronto</button></footer>
  </Janela>
}

/** Escolher uma voz que já existe, ou criar uma descrevendo. */
function JanelaDaVoz({ p, d, som, avisar, aoFechar }: { p: Personagem; d: NasVozes; som: Som; avisar: Avisar; aoFechar: () => void }) {
  const [vozes, setVozes] = useState<VozDaConta[] | null>(null), [erro, setErro] = useState(''), [descricao, setDescricao] = useState(p.provas[0]?.descricao ?? p.candidatas[0]?.descricao ?? ''), [amostra, setAmostra] = useState(p.amostra)
  const falhou = useCallback((e: Error) => setErro(e.message), []), n = [...amostra.trim()].length, cheia = !!d.conta && d.conta.vozes !== null && d.conta.cabem !== null && d.conta.vozes >= d.conta.cabem
  useEffect(() => { let vivo = true; pedir<VozDaConta[]>('vozesDaConta').then((l) => { if (vivo) setVozes(l) }).catch((e: Error) => { if (vivo) { setVozes([]); falhou(e) } }); return () => { vivo = false } }, [falhou])
  const usar = async (v: { id: string; nome: string }) => { setErro(''); await pedir('vozesPersonagem', { id: p.id, voz: v }); som.parar(); avisar(`${p.nome} agora fala com a voz ${v.nome}.`, 'feito'); aoFechar() }
  return <Janela titulo={'A voz de ' + p.nome} imensa aoFechar={() => { som.parar(); aoFechar() }}>
    {erro && <Falha>{erro}</Falha>}
    <div className="vozes-duas">
      <section aria-label="Criar uma voz"><h3>Criar uma</h3>
        {p.candidatas.length > 0 && <div className="vozes-candidatas" role="group" aria-label="Sugestões de voz">{p.candidatas.map((c) => <button key={c.nome} className="filtro" aria-pressed={descricao === c.descricao} title={c.nota} onClick={() => setDescricao(c.descricao)}>{c.nome}</button>)}</div>}
        <label className="rotulo">Como ela é<textarea className="campo" spellCheck={false} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></label>
        <label className="rotulo">O que ela diz na prova<textarea className="campo" spellCheck={false} value={amostra} onChange={(e) => setAmostra(e.target.value)} /></label>
        <Acao icone="vozes" className="botao principal" disabled={d.criando || descricao.trim().length < 20 || n < 100 || n > 1000} aoErro={falhou} aoClicar={async () => { setErro(''); const r = await pedir<{ creditos: number | null }>('vozesCriar', { id: p.id, descricao, amostra }); avisar('Três provas prontas para ouvir.' + (r.creditos === null ? '' : ` Levaram ${creditos(r.creditos)}.`), 'feito') }}>Criar três provas, até {creditos(n * 3)}</Acao>
        {(n < 100 || n > 1000) && <p className="dica">A prova precisa ter de 100 a 1.000 letras. Tem {mil(n)}.</p>}
        {d.criando && <p className="dica" role="status">Falando com o ElevenLabs. Leva alguns segundos.</p>}
        {p.provas.length > 0 && <ul className="vozes-escolha" aria-label="Provas">{p.provas.map((v, k) => <li key={v.arquivo}><Tocar som={som} arquivo={v.arquivo} nome={`a prova ${k + 1}`} /><b>Prova {k + 1}</b>
          <Acao icone="aprovar" disabled={d.criando || cheia} aoErro={falhou} aoClicar={async () => { setErro(''); await pedir('vozesGuardar', { id: p.id, arquivo: v.arquivo }); som.parar(); avisar(`${p.nome} ganhou voz. Ela está guardada na sua conta.`, 'feito'); aoFechar() }}>Ficar com esta</Acao></li>)}</ul>}
        {d.conta && d.conta.vozes !== null && d.conta.cabem !== null && <p className="dica">{cheia ? `Sua conta já guarda ${d.conta.vozes} vozes, o máximo do plano. Apague uma no ElevenLabs para guardar outra.` : `Ficar com uma ocupa um lugar: ${d.conta.vozes} de ${d.conta.cabem} em uso.`}</p>}
      </section>
      <section aria-label="Usar uma que já existe"><h3>Usar uma que já existe</h3>
        {!vozes ? <Esqueleto linhas={4} dizer="Lendo as vozes da conta" /> : <ul className="vozes-escolha">{[...vozes].sort((a, b) => Number(b.minha) - Number(a.minha)).map((v) => <li key={v.id}>
          {v.temAmostra ? <Acao icone="retomar" className="botao-icone" aria-label={'Ouvir ' + v.nome} aoErro={falhou} aoClicar={async () => som.tocar(await pedir<string>('vozesAmostra', { id: v.id }))}>{''}</Acao> : <span />}
          <span><b>{v.nome}</b><small>{v.minha ? 'Sua' : 'De fábrica'}{v.diz && ', ' + v.diz}</small></span>
          {p.voz?.id === v.id ? <span className="situacao aprovada"><Icone n="aprovar" />Em uso</span> : <Acao icone="aprovar" aoErro={falhou} aoClicar={() => usar(v)}>Usar</Acao>}</li>)}
          {!vozes.length && <li><span /><span className="dica">Nenhuma voz para mostrar.</span></li>}</ul>}
      </section>
    </div>
    <footer><button className="botao principal" onClick={() => { som.parar(); aoFechar() }}>Pronto</button></footer>
  </Janela>
}

/** O modo Vozes (dono, 27/12/2026), irmão do Imagens: a lista à esquerda, a fala à direita, e a decisão sempre embaixo, no mesmo lugar. */
export function Vozes({ dados: d, falta, avisar, dispensar, aoErro, lugarDoAviso }: { dados: NasVozes | null; falta: string; avisar: Avisar; dispensar: (id: number) => void; aoErro: (e: Error) => void; lugarDoAviso: (e: HTMLElement | null) => void }) {
  const [quem, setQuem] = useState(() => localStorage.getItem('fay.vozes.quem') ?? ''), [aberta, setAberta] = useState(() => localStorage.getItem('fay.vozes.aberta') ?? '')
  const [filtroDele, setFiltro] = useState<Filtro | null>(null), [marcadas, setMarcadas] = useState<string[]>([]), [vistas, setVistas] = useState<Record<string, string>>({}), [janela, setJanela] = useState<'conta' | 'voz' | null>(null)
  const som = useSom(aoErro), tela = useRef<HTMLElement>(null), lista = useRef<HTMLDivElement>(null), ancora = useRef<string | null>(null), guardar = useRef<() => Promise<unknown>>(async () => {}), agindo = useRef(false), feitas = useRef<(() => unknown)[]>([]), oAviso = useRef(0)
  const p = d?.personagens.find((x) => x.id === quem) ?? d?.personagens[0], dele = useMemo(() => (d?.itens ?? []).filter((i) => i.personagem === p?.id), [d, p?.id])
  const conta = (f: Filtro) => dele.filter((i) => mesa(i) === f).length, filtro = filtroDele ?? FILTROS.map(([f]) => f).find((f) => conta(f)) ?? 'fazer'
  const grupos = useMemo(() => { const m = new Map<string, Fala[]>(); for (const i of dele) if (mesa(i) === filtro) m.set(i.lista, [...(m.get(i.lista) ?? []), i]); return [...m] }, [dele, filtro])
  const ordem = grupos.flatMap(([, g]) => g), atual = dele.find((i) => i.id === aberta) ?? ordem[0] ?? null, escolhidas = ordem.filter((i) => marcadas.includes(i.id)), alvos = escolhidas.length ? escolhidas : atual ? [atual] : [], n = escolhidas.length
  const v = atual && aMostra(atual, vistas[atual.id]), temChave = !!d?.temChave
  // A conta muda também por fora daqui: relê ao abrir a tela. Sem rede, a barra diz que está indisponível.
  useEffect(() => { if (temChave) pedir('vozesConta').catch(() => {}) }, [temChave])
  const abrir = (id: string) => { localStorage.setItem('fay.vozes.aberta', id); setAberta(id); setFiltro(filtro); ancora.current = id }
  const geraveis = alvos.filter((i) => i.estado === 'parado' || i.estado === 'falha'), aprovaveis = alvos.filter((i) => { const x = aMostra(i, vistas[i.id]); return x && x.arquivo !== i.escolhida })
  const gerar = async (l: Fala[]) => { setFiltro(filtro); await guardar.current(); await pedir('vozesGerar', { ids: l.map((i) => i.id), ate: custam(l) }); setMarcadas([]) }
  /** Faz com todas, abre a próxima e deixa um Desfazer só. */
  const decidir = async (l: Fala[], f: (i: Fala) => Promise<unknown>, diz: (foi: Fala[]) => string, volta: (foi: Fala[]) => Promise<{ falhou: Error | null }>) => {
    if (agindo.current || !l.length) return
    agindo.current = true
    try {
      await guardar.current(); const { foi, falhou } = await cada(l, f), saiu = new Set(foi.map((i) => i.id))
      if (foi.length) {
        som.parar(); setFiltro(filtro); setMarcadas((m) => m.filter((id) => !saiu.has(id)))
        const k = ordem.findIndex((i) => i.id === atual?.id), prox = k >= 0 && saiu.has(atual!.id) ? [...ordem.slice(k + 1), ...ordem.slice(0, k).reverse()].find((i) => !saiu.has(i.id)) : null; if (prox) abrir(prox.id)
        dispensar(oAviso.current)
        const voltar = async () => { if (!feitas.current.includes(voltar)) return; feitas.current = feitas.current.filter((x) => x !== voltar); dispensar(id); const r = await volta(foi); if (r.falhou) aoErro(r.falhou); abrir(foi[0]!.id); setFiltro(filtro) }
        const id = oAviso.current = avisar(diz(foi), 'feito', voltar); feitas.current = [...feitas.current, voltar].slice(-20)
      }
      if (falhou) aoErro(falhou)
    } catch (e) { aoErro(e as Error) } finally { agindo.current = false }
  }
  const comoEra = (foi: Fala[]) => cada(foi, (i) => pedir('vozesAprovar', { id: i.id, arquivo: i.escolhida }))
  const aprovar = () => decidir(aprovaveis, (i) => pedir('vozesAprovar', { id: i.id, arquivo: aMostra(i, vistas[i.id])!.arquivo }), (foi) => (foi.length > 1 ? `${foi.length} aprovadas. Estão` : 'Aprovada. Está') + ` em Prontas e na pasta vozes-geradas de ${p!.projeto.nome}.`, comoEra)
  const desaprovar = () => decidir(alvos.filter((i) => i.escolhida), (i) => pedir('vozesAprovar', { id: i.id }), (foi) => (foi.length > 1 ? `${foi.length} voltaram` : 'Voltou') + ' para ouvir. A cópia em vozes-geradas ficou.', comoEra)
  const tirar = () => decidir(alvos, (i) => pedir('vozesTirar', { id: i.id }), (foi) => (foi.length > 1 ? `${foi.length} saíram da lista. Os sons ficam.` : `"${foi[0]!.titulo.slice(0, 40)}" saiu da lista. O som fica.`), (foi) => cada([...foi].reverse(), (i) => pedir('vozesDevolver', { id: i.id })))
  const marcarTodas = () => { setFiltro(filtro); setMarcadas(n === ordem.length ? [] : ordem.map((i) => i.id)) }
  const marcar = (e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }, id: string) => { setFiltro(filtro); setMarcadas(escolher(escolhidas.map((i) => i.id), ordem.map((i) => i.id), id, ancora.current ?? atual?.id ?? null, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })); if (!e.shiftKey) ancora.current = id }
  const teclas = useRef((_: KeyboardEvent) => {})
  teclas.current = (e) => {
    if (e.defaultPrevented || e.altKey || !tela.current || tela.current.closest('[inert]') || (e.target as Element).closest?.('input, textarea, select, .lateral, .menu, .conversa') || document.querySelector('dialog[open], .menu')) return
    const nossa = (f: () => unknown) => { e.preventDefault(); if (!e.repeat) f() }, k = e.key.toLowerCase()
    if (e.ctrlKey || e.metaKey) { if (e.shiftKey) return; if (k === 'a') nossa(marcarTodas); else if (k === 'z' && feitas.current.length) nossa(feitas.current.at(-1)!) }
    else if (k === 'a' && aprovaveis.length) nossa(aprovar)
    else if (k === 'delete' && alvos.length) nossa(tirar)
    else if (k === 'escape' && n) nossa(() => setMarcadas([]))
    else if (k === ' ' && v && !(e.target as Element).closest?.('.imagens-decidir, .imagens-topo, .marca-peca, .vozes-tocar')) nossa(() => som.tocar(v.arquivo))
    else if (k === 'arrowdown' || k === 'arrowup') { e.preventDefault(); const x = ordem[Math.max(0, Math.min(ordem.length - 1, ordem.findIndex((i) => i.id === atual?.id) + (k === 'arrowdown' ? 1 : -1)))]; if (x) { abrir(x.id); lista.current?.querySelector<HTMLElement>(`[data-fala="${x.id}"] .abre`)?.focus() } }
  }
  useEffect(() => { const f = (e: KeyboardEvent) => teclas.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [])

  if (!d && falta) return <section className="imagens"><div className="vazia" role="alert"><Icone n="erro" /><p>{falta === NUCLEO_ANTIGO ? falta : 'Não li as falas. ' + falta}</p><div className="acoes"><button className="botao principal" onClick={abrirAtualizacao}><Icone n="reiniciar" />Atualizar</button></div></div></section>
  if (!d) return <section className="imagens"><Esqueleto linhas={5} dizer="Carregando as falas" /></section>
  if (!p) return <section className="imagens"><div className="vazia"><Icone n="vozes" /><p>Nenhuma fala ainda. Peça a um terminal: "põe as falas desse personagem nas Vozes", e elas aparecem aqui.</p></div></section>
  const c = d.conta, resta = c && c.usado !== null && c.limite !== null ? Math.max(0, c.limite - c.usado) : null, naFila = d.itens.filter((i) => i.estado === 'fila').length, saindo = d.itens.find((i) => i.estado === 'gerando')
  const passo = !d.temChave ? <><p><b>Primeiro, a chave.</b> Crie uma no ElevenLabs e cole aqui. O plano grátis basta para começar.</p><button className="botao principal" onClick={() => setJanela('conta')}><Icone n="ligar" />Colar a chave</button></> : !p.voz ? <><p><b>Agora, a voz de {p.nome}.</b> Crie uma descrevendo, ou use uma que já existe.</p><button className="botao principal" onClick={() => setJanela('voz')}><Icone n="vozes" />Escolher a voz</button></> : null
  const botaoGerar = (principal: boolean) => geraveis.length > 0 && <Acao key={'gerar' + (n ? 'm' : atual?.id)} icone="vozes" className={'botao' + (principal ? ' principal' : '')} disabled={!!passo} title={passo ? 'Falta a chave ou a voz' : undefined} aoErro={aoErro} aoClicar={() => gerar(geraveis)}>{geraveis.length > 1 ? `Gerar as ${geraveis.length}` : geraveis[0]!.versoes.length ? 'Gerar outra' : 'Gerar'}, {creditos(custam(geraveis))}</Acao>
  return (
    <section className="imagens jeito-lista modo-das-vozes" aria-label="Vozes" ref={tela}>
      <div className="imagens-topo">
        <div className="imagens-projetos" role="group" aria-label="Personagem">{d.personagens.map((x) => <button key={x.id} className="filtro" aria-pressed={x === p} title={x.projeto.nome} style={{ '--cor': x.projeto.cor ?? 'var(--muted)' } as object} onClick={() => { localStorage.setItem('fay.vozes.quem', x.id); som.parar(); setQuem(x.id); setMarcadas([]); setFiltro(null) }}><i className="ponto" />{x.nome}<span title="sem aprovação">{d.itens.filter((i) => i.personagem === x.id && !i.escolhida).length}</span></button>)}</div>
        <div className="imagens-filtros" role="group" aria-label="Situação">{FILTROS.map(([f, nome, icone]) => <button key={f} className="filtro" aria-pressed={f === filtro} onClick={() => { const x = dele.find((i) => mesa(i) === f); setMarcadas([]); if (x) abrir(x.id); setFiltro(f) }}><Icone n={icone} />{nome}<span>{conta(f)}</span></button>)}</div>
        <button className="filtro marca-todas" disabled={!ordem.length} title="Marcar todas à vista (Ctrl+A). Shift+clique marca até ali" onClick={marcarTodas}><Icone n="todos" />{n > 0 && n === ordem.length ? 'Desmarcar todas' : 'Marcar todas'}</button>
      </div>
      <div className="imagens-lista">
        <div className="imagens-rolagem" ref={lista}>
          {!ordem.length && <p className="vazio">{filtro === 'escolher' ? 'Nada esperando você ouvir.' : filtro === 'fazer' ? 'Nada por gerar.' : 'Nenhuma aprovada ainda.'}</p>}
          {grupos.map(([nome, g]) => { const todas = g.every((i) => marcadas.includes(i.id)); return <div key={nome} role="group" aria-label={nome}>
            <h3><span>{nome}</span><button className="limpa" onClick={() => { setFiltro(filtro); setMarcadas((m) => (todas ? m.filter((id) => !g.some((i) => i.id === id)) : [...new Set([...m, ...g.map((i) => i.id)])])) }}>{todas ? 'Desmarcar' : `Marcar estas ${g.length}`}</button></h3>
            <div className="vozes-linhas">{g.map((i) => { const s = situacao(i), x = aMostra(i, vistas[i.id]), marcada = marcadas.includes(i.id); return <div key={i.id} data-fala={i.id} className={'prompt ' + s + (marcada ? ' marcada' : '')} aria-current={i.id === atual?.id || undefined}>
              <button className="marca-peca" role="checkbox" aria-checked={marcada} aria-label={'Marcar ' + i.titulo} onClick={(e) => marcar(e, i.id)}><i>{marcada && <Icone n="aprovar" />}</i></button>
              <button className="abre" onClick={(e) => (e.ctrlKey || e.metaKey || e.shiftKey ? marcar(e, i.id) : abrir(i.id))}><span className="nome" title={i.titulo}>{i.titulo}</span><small className="situacao"><Icone n={DIZ[s][1]} /><span>{DIZ[s][0]}{s === 'fazer' ? `, ${creditos(i.custa)}` : i.versoes.length > 1 ? `, ${i.versoes.length} versões` : ''}</span></small></button>
              {x && <Tocar som={som} arquivo={x.arquivo} nome={i.titulo} />}</div> })}</div>
          </div> })}
        </div>
        <footer className="imagens-fila">
          {d.temChave && <Barra nome="Créditos do ElevenLabs" valor={resta === null || !c!.limite ? null : Math.round((1 - resta / c!.limite!) * 100)} diz={resta === null ? 'indisponível' : `restam ${mil(resta)} de ${mil(c!.limite!)}`} dica={c?.volta ? 'Renova em ' + new Date(c.volta).toLocaleDateString('pt-BR') : undefined} />}
          {d.parou && <p role="status"><Icone n="pausar" /><span>{d.parou}</span></p>}
          <div className="imagens-ajustes"><button className="limpa paga" onClick={() => setJanela('conta')}>{d.temChave ? 'Conta do ElevenLabs' : 'Sem chave do ElevenLabs'}</button></div>
        </footer>
      </div>
      <article className="imagem-aberta">
        <div className="vozes-quem"><span><small>Voz de {p.nome}</small><b>{p.voz?.nome ?? 'Nenhuma ainda'}</b></span>
          <div role="radiogroup" aria-label="Jeito de falar">{JEITOS.map(([e, nome, dica]) => <button key={e} className="filtro" role="radio" aria-checked={p.estabilidade === e} aria-pressed={p.estabilidade === e} title={dica} onClick={() => pedir('vozesPersonagem', { id: p.id, estabilidade: e }).catch(aoErro)}>{nome}</button>)}</div>
          {p.voz && <button className="botao" disabled={!d.temChave} onClick={() => setJanela('voz')}><Icone n="vozes" />Trocar a voz</button>}</div>
        {passo && <div className="imagem-sugestao vozes-passo">{passo}</div>}
        {atual ? <Aberta key={atual.id} i={atual} som={som} vista={v ?? undefined} aoVer={(a) => setVistas((x) => ({ ...x, [atual.id]: a }))} guardarAgora={guardar} aoErro={aoErro} /> : <p className="vazio">Nada aberto.</p>}
      </article>
      <div className="imagens-avisos">
        {(saindo || naFila > 0) && <><p role="status"><Icone n="trabalhando" /><span>{saindo ? 'Gerando ' + saindo.titulo.slice(0, 50) : 'Na fila'}{naFila > 0 && `, mais ${naFila} na fila`}</span></p>{naFila > 0 && <button className="botao" onClick={() => pedir('vozesCancelar').catch(aoErro)}><Icone n="parar" />Parar tudo</button>}</>}
        <div className="lugar-do-aviso" ref={lugarDoAviso} />
      </div>
      <div className="imagens-decidir" role="group" aria-label="Decidir">
        <b role={n ? 'status' : undefined}>{n ? `${n} ${n === 1 ? 'marcada' : 'marcadas'}` : atual?.titulo ?? 'Nada aberto'}</b>
        {!n && v && <button className="botao" onClick={() => som.tocar(v.arquivo)}><Icone n={som.tocando === v.arquivo ? 'parar' : 'retomar'} />{som.tocando === v.arquivo ? 'Parar' : 'Ouvir'}<kbd>Espaço</kbd></button>}
        {aprovaveis.length > 0 && <Acao key={'aprovar' + (n ? 'm' : atual?.id)} icone="aprovar" className="botao principal" aoErro={aoErro} aoClicar={aprovar}>{aprovaveis.length > 1 ? `Aprovar as ${aprovaveis.length}` : 'Aprovar'}<kbd>A</kbd></Acao>}
        {!aprovaveis.length && alvos.some((i) => i.escolhida) && <Acao key="desaprovar" icone="desfazer" aoErro={aoErro} aoClicar={desaprovar}>Tirar a aprovação</Acao>}
        {!n && atual && (atual.estado === 'fila' || atual.estado === 'gerando') ? <button className="botao" onClick={() => pedir('vozesCancelar', { id: atual.id }).catch(aoErro)}><Icone n="parar" />{atual.estado === 'fila' ? 'Tirar da fila' : 'Cancelar'}</button> : botaoGerar(!aprovaveis.length && !alvos.some((i) => i.escolhida))}
        {n > 0 && <button className="botao" onClick={() => setMarcadas([])}><Icone n="fechar" />Desmarcar<kbd>Esc</kbd></button>}
        {alvos.length > 0 && <button className="botao tirar" onClick={tirar}><Icone n="descartar" />{n > 1 ? `Tirar as ${n} da lista` : 'Tirar da lista'}<kbd>Del</kbd></button>}
      </div>
      {janela === 'conta' && <JanelaDaConta d={d} aoFechar={() => setJanela(null)} />}
      {janela === 'voz' && <JanelaDaVoz p={p} d={d} som={som} avisar={avisar} aoFechar={() => setJanela(null)} />}
    </section>
  )
}

function Aberta({ i, som, vista: v, aoVer, guardarAgora, aoErro }: { i: Fala; som: Som; vista?: Fala['versoes'][number]; aoVer: (arquivo: string) => void; guardarAgora: { current: () => Promise<unknown> }; aoErro: (e: Error) => void }) {
  const [texto, setTexto] = useState(i.texto), relogio = useRef(0), pendente = useRef<string | null>(null), daqui = useRef(i.texto), id = i.id, s = situacao(i), preso = i.estado === 'fila' || i.estado === 'gerando'
  /** Grava o que ele digitou. Antes de gerar é obrigatório: sem isto iria o texto de um segundo atrás. */
  const guardar = useCallback(async () => { clearTimeout(relogio.current); const t = pendente.current; if (t === null) return; pendente.current = null; daqui.current = t; await pedir('vozesEditar', { id, texto: t }) }, [id])
  useEffect(() => { guardarAgora.current = guardar; return () => { guardar().catch(aoErro) } }, [guardar, guardarAgora, aoErro])
  useEffect(() => { if (pendente.current === null && i.texto !== daqui.current) { daqui.current = i.texto; setTexto(i.texto) } }, [i.texto])
  const quantas = useRef(i.versoes.length)
  useEffect(() => { if (i.versoes.length > quantas.current) aoVer(i.versoes.at(-1)!.arquivo); quantas.current = i.versoes.length }, [i.versoes, aoVer])
  return <>
    <header><h2>{i.titulo}</h2><span key={s} className={'situacao troca ' + s} role="status"><Icone n={DIZ[s][1]} />{DIZ[s][0]}</span></header>
    {i.nota && <p className="dica">{i.nota}</p>}
    {i.erro && <p className="erro" role="alert">{i.erro}</p>}
    <label className="rotulo">O que ela diz, com a direção entre colchetes<textarea className="campo" spellCheck={false} value={texto} readOnly={preso} onChange={(e) => { setTexto(e.target.value); clearTimeout(relogio.current); if (!e.target.value.trim()) { pendente.current = null; return } pendente.current = e.target.value; relogio.current = window.setTimeout(() => guardar().catch(aoErro), 700) }} /></label>
    <small>{creditos([...texto.trim()].length)} por vez. A direção entre colchetes não é falada, mas entra na conta.</small>
    {i.versoes.length > 0 && <ul className="vozes-escolha" aria-label="Versões">{[...i.versoes].reverse().map((x, k) => { const num = i.versoes.length - k; return <li key={x.arquivo} aria-current={x === v || undefined}><Tocar som={som} arquivo={x.arquivo} nome={'a versão ' + num} />
      <button className="limpa" aria-pressed={x === v} onClick={() => aoVer(x.arquivo)}><b>Versão {num}</b><small>{haQuanto(x.quando)}, voz {x.voz}{x.creditos !== null && `, ${creditos(x.creditos)}`}{x.texto !== i.texto && ', com outro texto'}</small></button>
      {x.arquivo === i.escolhida ? <span className="situacao aprovada"><Icone n="aprovar" />Aprovada</span> : x === v && i.versoes.length > 1 ? <span className="situacao">É esta que o Aprovar leva</span> : <span />}</li> })}</ul>}
  </>
}
