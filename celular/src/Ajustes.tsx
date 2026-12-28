import { useEffect, useState, type ReactNode } from 'react'
import { Icone, type NomeDeIcone } from '../../web/src/icones'
import { TEMAS, VOZES } from '../../web/src/preferencias'
import { PALAVRA_DO_FIO, avisosLigados, desligarAvisos, dizerNaTela, esquecer, falhou, ligarAvisos, pedir, souConvidado, temAviso, useCentral } from './central'
import { Acao, Topo } from './Pecas'
import { ABAS_TODAS, BLOCOS, ESPADAS, GESTOS, PADRAO, ajustar, destravar, ligarTrava, temTrava, usePrefs, type Preferencias } from './preferencias'
import { abrir, voltar, type Aba, type Parte } from './rota'
import { calar, dizer } from './voz'

export const NOME_DA_ABA: Record<Aba, [string, NomeDeIcone]> = { agora: ['Agora', 'casa'], terminais: ['Terminais', 'terminal'], quadro: ['Quadro', 'quadro'], painel: ['Painel', 'uso'], memoria: ['Memória', 'memoria'], agentes: ['Agentes', 'agentes'] }

function Escolha<T extends string | number | boolean>({ nome, valor, opcoes, aoMudar, dica }: { nome: string; valor: T; opcoes: [T, string][]; aoMudar: (v: T) => void; dica?: string }) {
  return <div className="ajuste"><span>{nome}</span><div className="abas" role="radiogroup" aria-label={nome}>{opcoes.map(([v, n]) => <button type="button" key={String(v)} role="radio" aria-checked={v === valor} onClick={() => aoMudar(v)}>{n}</button>)}</div>{dica && <small>{dica}</small>}</div>
}
const Lista = <T extends string>({ nome, valor, opcoes, aoMudar }: { nome: string; valor: T; opcoes: [T, string][]; aoMudar: (v: T) => void }) => <label>{nome}<select className="campo" value={valor} onChange={(e) => aoMudar(e.target.value as T)}>{opcoes.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
/** Um toque só apagava até vinte pedidos prontos. Por uns segundos o mesmo botão desfaz. `aplicar` devolve o que põe tudo como estava. */
function VoltarAoPadrao({ aplicar }: { aplicar: () => (() => void) | Promise<() => void> }) {
  const [antes, setAntes] = useState<{ voltar: () => void } | null>(null)
  useEffect(() => { if (!antes) return; const r = setTimeout(() => setAntes(null), 8000); return () => clearTimeout(r) }, [antes])
  return antes ? <Acao icone="desfazer" forte aoTocar={() => { antes.voltar(); setAntes(null) }}>Desfazer</Acao>
    : <Acao icone="reiniciar" aoTocar={async () => { setAntes({ voltar: await aplicar() }); dizerNaTela('Esta página voltou ao padrão.') }}>Voltar ao padrão</Acao>
}
const Padrao = ({ campos }: { campos: (keyof Preferencias)[] }) => { const p = usePrefs(); return <VoltarAoPadrao aplicar={() => { const era = Object.fromEntries(campos.map((c) => [c, p[c]])); ajustar(Object.fromEntries(campos.map((c) => [c, PADRAO[c]]))); return () => ajustar(era) }} /> }
/** O que aparece e em que ordem. O que está fora fica embaixo, apagado. */
function Ordem<T extends string>({ todas, valor, presas = [], max = 99, aoMudar }: { todas: [T, string][]; valor: T[]; presas?: T[]; max?: number; aoMudar: (l: T[]) => void }) {
  const nome = (x: T) => todas.find(([k]) => k === x)![1]
  return <div className="ordem">{[...valor, ...todas.map(([k]) => k).filter((k) => !valor.includes(k))].map((k) => {
    const i = valor.indexOf(k), tem = i >= 0
    return <div key={k} className={tem ? '' : 'fora'}><button type="button" className="nomeia" role="switch" aria-checked={tem} disabled={presas.includes(k)} onClick={() => { if (!tem && valor.length >= max) return dizerNaTela(`Cabem ${max}. Tire uma antes.`, true); aoMudar(tem ? valor.filter((x) => x !== k) : [...valor, k]) }}><Icone n={tem ? 'aprovar' : 'mais'} />{nome(k)}{presas.includes(k) && <small>sempre</small>}</button>
      {tem && <button type="button" className="sobe" aria-label={`Subir ${nome(k)}`} disabled={i === 0} onClick={() => { const l = [...valor]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; aoMudar(l) }}><Icone n="dobrar" /></button>}</div>
  })}</div>
}

type Amostra = { ground: string; surface: string; accent: string; ink: string }
let amostras: Record<string, Amostra> | null = null
/** As cores de cada tema, lidas do próprio CSS: troca e volta antes de a tela ser desenhada. */
function lerAmostras() {
  const h = document.documentElement, tema = h.dataset.tema, cor = h.style.getPropertyValue('--accent'); h.style.removeProperty('--accent')
  const r = Object.fromEntries(TEMAS.map(([t]) => { h.dataset.tema = t; const c = getComputedStyle(h), v = (n: string) => c.getPropertyValue(n).trim(); return [t, { ground: v('--ground'), surface: v('--surface'), accent: v('--accent'), ink: v('--ink') }] }))
  h.dataset.tema = tema; if (cor) h.style.setProperty('--accent', cor); return r
}
const CORES = ['#ff4fb8', '#b48cff', '#6fb5ff', '#4fd6a5', '#a3e635', '#f2b45c', '#ff7a5c', '#ff5c6c']
function Aparencia() {
  const p = usePrefs(); amostras ??= lerAmostras()
  return <>
    <h2>Tema</h2><div className="temas" role="radiogroup" aria-label="Tema">{TEMAS.map(([t, n]) => { const a = amostras![t]; return <button type="button" key={t} role="radio" aria-checked={p.tema === t} onClick={() => ajustar({ tema: t })} style={{ background: a.ground, color: a.ink }}><i style={{ background: a.surface }} /><i style={{ background: a.accent }} />{n}</button> })}</div>
    <h2>Cor de destaque</h2><div className="cores" role="radiogroup" aria-label="Cor de destaque"><button type="button" role="radio" aria-checked={!p.destaque} onClick={() => ajustar({ destaque: null })}>Do tema</button>{CORES.map((c) => <button type="button" key={c} role="radio" aria-label={'Cor ' + c} aria-checked={p.destaque === c} style={{ background: c }} onClick={() => ajustar({ destaque: c })} />)}<label className="outra">Outra<input type="color" value={p.destaque ?? amostras[p.tema].accent} aria-label="Outra cor" onChange={(e) => ajustar({ destaque: e.target.value })} /></label></div>
    <Escolha nome="Tamanho da letra" valor={p.letra} opcoes={[[0.9, 'Pequena'], [1, 'Normal'], [1.15, 'Grande'], [1.3, 'Maior']]} aoMudar={(letra) => ajustar({ letra })} />
    <Escolha nome="Espaço entre as coisas" valor={p.espaco} opcoes={[[0.6, 'Compacto'], [1, 'Normal'], [1.4, 'Folgado']]} aoMudar={(espaco) => ajustar({ espaco })} />
    <Padrao campos={['tema', 'destaque', 'letra', 'espaco']} /></>
}
function Barra() {
  const p = usePrefs()
  return <><h2>Barra de baixo</h2><p className="fraco">Até quatro. O Painel fica, porque é por ele que se chega aqui.</p>
    <Ordem todas={ABAS_TODAS.map((a) => [a, NOME_DA_ABA[a][0]])} valor={p.barra} presas={['painel']} max={4} aoMudar={(barra) => { if (barra.length < 2) return dizerNaTela('A barra precisa de pelo menos duas.', true); ajustar({ barra }) }} />
    <Lista nome="O aplicativo abre em" valor={p.inicial} opcoes={p.barra.map((a) => [a, NOME_DA_ABA[a][0]])} aoMudar={(inicial) => ajustar({ inicial })} />
    <h2>O que aparece em Agora</h2><Ordem todas={BLOCOS} valor={p.blocos} presas={['esperam']} aoMudar={(blocos) => ajustar({ blocos })} />
    <h2>Projetos fixos no topo</h2>{p.fixos.length ? p.fixos.map((f) => <Acao key={f} icone="descartar" aoTocar={() => ajustar({ fixos: p.fixos.filter((x) => x !== f) })}>Tirar {f}</Acao>) : <p className="fraco">Nenhum. Deslize um terminal para o lado, ou abra Mais ações nele.</p>}
    <Padrao campos={['barra', 'inicial', 'blocos']} /></>
}
function Gestos() {
  const p = usePrefs()
  return <><h2>Botão da espada</h2><Lista nome="Um toque" valor={p.toque} opcoes={ESPADAS} aoMudar={(toque) => ajustar({ toque })} /><Lista nome="Segurar" valor={p.segurar} opcoes={ESPADAS} aoMudar={(segurar) => ajustar({ segurar })} />
    <h2>Deslizar um terminal</h2><Lista nome="Para a direita" valor={p.direita} opcoes={GESTOS} aoMudar={(direita) => ajustar({ direita })} /><Lista nome="Para a esquerda" valor={p.esquerda} opcoes={GESTOS} aoMudar={(esquerda) => ajustar({ esquerda })} />
    <p className="fraco">Fechar tem Desfazer por alguns segundos, e a conversa fica guardada.</p>
    <Escolha nome="Vibração" valor={p.vibra} opcoes={[[true, 'Ligada'], [false, 'Desligada']]} aoMudar={(vibra) => ajustar({ vibra })} />
    <Padrao campos={['toque', 'segurar', 'direita', 'esquerda', 'vibra']} /></>
}
function MeusProntos() {
  const p = usePrefs(), mudar = (i: number, x: Partial<{ nome: string; texto: string }>) => ajustar({ prontos: p.prontos.map((y, n) => (n === i ? { ...y, ...x } : y)) })
  return <><p className="fraco">Aparecem em cima do teclado, em cada conversa. Um toque manda o pedido.</p>
    {p.prontos.map((x, i) => <div key={i} className="ficha dentro"><label>Nome no botão<input className="campo" maxLength={24} value={x.nome} onChange={(e) => mudar(i, { nome: e.target.value })} /></label><label>O que ele manda<textarea className="campo" rows={2} value={x.texto} onChange={(e) => mudar(i, { texto: e.target.value })} /></label><Acao icone="descartar" aoTocar={() => ajustar({ prontos: p.prontos.filter((_, n) => n !== i) })}>Tirar</Acao></div>)}
    <Acao icone="mais" forte disabled={p.prontos.length >= 20} aoTocar={() => ajustar({ prontos: [...p.prontos, { nome: 'Novo', texto: '' }] })}>Novo pedido pronto</Acao>
    <Padrao campos={['prontos']} /></>
}
function Voz() {
  const p = usePrefs()
  useEffect(() => calar, [])
  return <><Lista nome="Quem fala" valor={p.voz} opcoes={[...VOZES, ['muda', 'Ninguém, só texto']] as [string, string][]} aoMudar={(voz) => ajustar({ voz })} />
    <Escolha nome="Velocidade" valor={p.velocidade} opcoes={[[0.85, 'Calma'], [1, 'Normal'], [1.15, 'Rápida'], [1.3, 'Mais rápida']]} aoMudar={(velocidade) => ajustar({ velocidade })} />
    <Acao icone="som" disabled={p.voz === 'muda'} aoTocar={async () => { calar(); await dizer('É assim que eu falo com você daqui.') }}>Ouvir</Acao>
    <Escolha nome="Quando um terminal termina" valor={p.falar} opcoes={[['meus', 'Fala se pedi daqui'], ['tudo', 'Fala sempre'], ['nada', 'Calada']]} aoMudar={(v) => ajustar({ falar: v })} />
    <Escolha nome="Silêncio que encerra a fala" valor={p.silencio} opcoes={[[1.5, '1,5 s'], [2.5, '2,5 s'], [4, '4 s'], [0, 'Só no toque']]} aoMudar={(v) => ajustar({ silencio: v })} />
    <Escolha nome="Tempo para desfazer o envio" valor={p.desfazer} opcoes={[[0, 'Nenhum'], [3, '3 s'], [6, '6 s']]} aoMudar={(v) => ajustar({ desfazer: v })} />
    <Escolha nome="Na conversa, depois que ela fala" valor={p.continua} opcoes={[[true, 'Volta a ouvir'], [false, 'Espera o toque']]} aoMudar={(v) => ajustar({ continua: v })} />
    <Padrao campos={['voz', 'velocidade', 'falar', 'silencio', 'desfazer', 'continua']} /></>
}

type Tipo = 'espera' | 'erro' | 'terminou'
type Regras = { calados: Tipo[]; mudos: string[]; silencio: { de: string; ate: string } | null }
type Avisa = { avisar: 'longe' | 'sempre' | 'nunca'; minutos: number; nomes: boolean; regras?: Regras }
function Avisos() {
  const s = useCentral(), [avisa, setAvisa] = useState<boolean | null>(null), [a, setA] = useState<Record<string, Avisa>>({}), ligados = s.pcs.filter((c) => c.estado === 'ligado').map((c) => c.id).join(), ids = ligados.split(',').filter(Boolean)
  useEffect(() => { avisosLigados().then(setAvisa) }, [])
  useEffect(() => { for (const id of ligados.split(',').filter(Boolean)) pedir<Avisa>(id, 'avisos').then((x) => setA((y) => ({ ...y, [id]: x }))).catch(() => {}) }, [ligados])
  const um = Object.values(a)[0], mexer = (x: Partial<Omit<Avisa, 'regras'>> & { regras?: Partial<Regras> }) => { for (const id of ids) pedir<Avisa>(id, 'ajustarAvisos', x).then((r) => setA((y) => ({ ...y, [id]: r }))).catch(falhou) }
  if (!temAviso()) return <p className="fraco">Este navegador não recebe avisos.</p>
  // O mesmo projeto pode morar em pastas diferentes nos dois computadores: silencia pelo nome, em todas.
  const r = um?.regras, projetos = new Map<string, Set<string>>(); for (const x of s.pcs.flatMap((c) => [...(c.dados?.terminais.map((t) => t.projeto) ?? []), ...(c.dados?.projetos ?? [])])) projetos.set(x.nome, (projetos.get(x.nome) ?? new Set()).add(x.pasta))
  const mudos = new Set(Object.values(a).flatMap((x) => x.regras?.mudos ?? [])), calado = (n: string) => [...projetos.get(n)!].some((x) => mudos.has(x))
  return <><div className="dois"><Acao icone={avisa ? 'aprovar' : 'espera'} forte={!avisa} aoTocar={async () => { if (avisa) await desligarAvisos(); else await ligarAvisos(); setAvisa(await avisosLigados()) }}>{avisa ? 'Desligar avisos' : 'Ligar avisos'}</Acao><Acao icone="enviar" disabled={!avisa || !ligados} aoTocar={async () => { await pedir(ids[0], 'provarAviso'); dizerNaTela('Pedi um aviso de prova.') }}>Provar</Acao></div>
    {souConvidado() ? <p className="fraco">Eu chamo quando o seu Claude terminar, precisar de você ou parar com erro.</p> : !um ? <p className="fraco">O resto se ajusta com um computador ligado.</p> : <>
      <Escolha nome="Quando avisar" valor={um.avisar} opcoes={[['longe', 'Longe do computador'], ['sempre', 'Sempre'], ['nunca', 'Nunca']]} aoMudar={(v) => mexer({ avisar: v })} />
      {um.avisar === 'longe' && <Escolha nome="Longe é ficar sem mexer nele por" valor={um.minutos} opcoes={[[1, '1 min'], [2, '2 min'], [5, '5 min'], [15, '15 min']]} aoMudar={(v) => mexer({ minutos: v })} />}
      <Escolha nome="Na tela bloqueada" valor={um.nomes} opcoes={[[false, 'Sem nomes'], [true, 'Com o projeto']]} aoMudar={(v) => mexer({ nomes: v })} />
      {!r ? <p className="fraco">Escolher por projeto, por tipo e por horário pede a FAY nova no computador. Feche e abra a janela dela.</p> : <>
        <h2>Do que avisar</h2><div className="ordem">{([['espera', 'Espera você'], ['erro', 'Parou com erro'], ['terminou', 'Terminou']] as const).map(([k, n]) => { const sim = !r.calados.includes(k); return <div key={k} className={sim ? '' : 'fora'}><button type="button" className="nomeia" role="switch" aria-checked={sim} onClick={() => mexer({ regras: { calados: sim ? [...r.calados, k] : r.calados.filter((x) => x !== k) } })}><Icone n={sim ? 'aprovar' : 'mais'} />{n}</button></div> })}</div>
        <Escolha nome="Horário de silêncio" valor={!!r.silencio} opcoes={[[false, 'Nenhum'], [true, 'Todo dia']]} aoMudar={(v) => mexer({ regras: { silencio: v ? { de: '22:00', ate: '08:00' } : null } })} dica={r.silencio ? 'Nesse horário nada chega, nem o que espera você.' : undefined} />
        {r.silencio && <div className="dois"><label>Das<input type="time" className="campo" value={r.silencio.de} onChange={(e) => e.target.value && mexer({ regras: { silencio: { ...r.silencio!, de: e.target.value } } })} /></label><label>Até<input type="time" className="campo" value={r.silencio.ate} onChange={(e) => e.target.value && mexer({ regras: { silencio: { ...r.silencio!, ate: e.target.value } } })} /></label></div>}
        <h2>De quais projetos</h2><div className="ordem">{[...projetos.keys()].sort((x, y) => x.localeCompare(y)).map((n) => { const sim = !calado(n); return <div key={n} className={sim ? '' : 'fora'}><button type="button" className="nomeia" role="switch" aria-checked={sim} onClick={() => mexer({ regras: { mudos: sim ? [...mudos, ...projetos.get(n)!] : [...mudos].filter((x) => !projetos.get(n)!.has(x)) } })}><Icone n={sim ? 'aprovar' : 'mais'} />{n}</button></div> })}</div></>}
      <VoltarAoPadrao aplicar={async () => { const era = { avisar: um.avisar, minutos: um.minutos, nomes: um.nomes, ...(r && { regras: r }) }; await mexer({ avisar: 'longe', minutos: 2, nomes: false, regras: { calados: [], mudos: [], silencio: null } }); return () => { mexer(era) } }} /></>}</>
}
function Trava() {
  const p = usePrefs(), [pode, setPode] = useState(false); useEffect(() => { temTrava().then(setPode) }, [])
  return !pode ? <p className="fraco">Este aparelho não oferece digital, rosto ou PIN ao aplicativo.</p> : <><Acao icone={p.trava ? 'descartar' : 'aprovar'} forte={!p.trava} aoTocar={async () => { if (!p.trava) return ligarTrava(); if (await destravar()) ajustar({ trava: null }) }}>{p.trava ? 'Tirar a trava' : 'Pedir digital, rosto ou PIN'}</Acao>
    {p.trava && <Escolha nome="Pedir de novo depois de" valor={p.travaDepois} opcoes={[[0, 'Sempre'], [1, '1 min'], [5, '5 min'], [30, '30 min']]} aoMudar={(v) => ajustar({ travaDepois: v })} />}</>
}
function MeusComputadores() {
  const s = useCentral(), [tirar, setTirar] = useState('')
  return <>{s.pcs.map((c) => <div key={c.id} className="ficha dentro"><p><Icone n="computador" /> {c.nome}: {PALAVRA_DO_FIO[c.estado].toLowerCase()}</p>{tirar === c.id ? <div className="dois"><Acao icone="anterior" aoTocar={() => setTirar('')}>Deixar</Acao><Acao icone="descartar" aoTocar={async () => { const so = s.pcs.length < 2; await esquecer(c.id); setTirar(''); if (so) voltar() }}>Tirar mesmo</Acao></div> : <Acao icone="descartar" aoTocar={() => setTirar(c.id)}>Tirar deste celular</Acao>}</div>)}
    <Acao icone="enquadrar" aoTocar={() => abrir({ q: 'ler' })}>Ler o QR de outro computador</Acao>
    <p className="fraco">O QR aparece nele em Preferências, Celular, Parear um celular.</p></>
}
const PARTES: [Parte, string, NomeDeIcone, string, () => ReactNode][] = [
  ['aparencia', 'Aparência', 'aparencia', 'Tema, cor, letra e espaço', Aparencia], ['barra', 'Barra e tela inicial', 'casa', 'Abas, blocos e projetos fixos', Barra], ['gestos', 'Espada e gestos', 'foco', 'Tocar, segurar e deslizar', Gestos], ['prontos', 'Pedidos prontos', 'enviar', 'Os botões de um toque', MeusProntos],
  ['voz', 'Voz', 'som', 'Quem fala, quando e com que pressa', Voz], ['avisos', 'Avisos', 'espera', 'Quando, do quê e de quem', Avisos], ['trava', 'Trava', 'aprovar', 'Digital, rosto ou PIN', Trava], ['computadores', 'Computadores', 'computador', 'Juntar ou tirar', MeusComputadores],
]
const DO_CONVIDADO: Parte[] = ['aparencia', 'prontos', 'avisos', 'trava', 'computadores']
export function Ajustes({ parte }: { parte?: Parte }) {
  const x = PARTES.find(([k]) => k === parte), Corpo = x?.[4]
  if (Corpo) return <><Topo titulo={x[1]} /><main><Corpo /></main></>
  return <><Topo titulo="Preferências" /><main>{PARTES.filter(([k]) => !souConvidado() || DO_CONVIDADO.includes(k)).map(([k, n, ic, d]) => <button type="button" key={k} className="faixa parte" onClick={() => abrir({ q: 'ajustes', parte: k })}><Icone n={ic} /><span>{n}<small>{d}</small></span><Icone n="proximo" /></button>)}</main></>
}
