import { useEffect, useState } from 'react'
import { Icone } from '../../web/src/icones'
import { haQuanto } from '../../web/src/nucleo'
import { ritmo, tempo, viva } from '../../web/src/relogio'
import { PALAVRA_DO_FIO, dizerNaTela, falhou, mostrar, pedir, useCentral, visiveis, type Terminal } from './central'
import { Acao, Texto, Topo, Vazio } from './Pecas'
import { destravar } from './preferencias'
import { abrir, irPara } from './rota'

const Barra = ({ nome, por, cor, dica }: { nome: string; por: number | null; cor?: string; dica?: string }) => <div className="barra"><span>{nome}</span><b>{por === null ? 'sem leitura' : Math.round(por) + '%'}</b><i style={{ ['--v' as string]: Math.min(100, por ?? 0) + '%', ['--c' as string]: cor ?? (por !== null && por >= 90 ? 'var(--bad)' : por !== null && por >= 70 ? 'var(--warn)' : 'var(--ok)') }} />{dica && <small>{dica}</small>}</div>
type Maquina = { placa: { nome: string; usado: number; total: number } | null; memoria: { usado: number; total: number }; discos?: { nome: string; onde: string; usado: number | null; livre: number | null }[] }
type Tokens = { total: number; projetos: { nome: string; cor: string | null; peso: number }[] } | null

export function Computadores() {
  const s = useCentral()
  return <div className="pcs">{visiveis(s).map((c) => <button type="button" key={c.id} className={'pc' + (c.estado === 'ligado' && c.nucleo ? '' : ' fora')} onClick={() => irPara('painel')} aria-label={`${c.nome}: ${c.estado === 'ligado' && !c.nucleo ? 'Fay fechada' : PALAVRA_DO_FIO[c.estado]}`}><Icone n={c.estado === 'ligado' && c.nucleo ? 'computador' : c.estado === 'conectando' ? 'iniciando' : 'dormindo'} />{c.nome}</button>)}</div>
}
export function Painel() {
  const s = useCentral(), pcs = visiveis(s), [maq, setMaq] = useState<Record<string, Maquina>>({}), [tokens, setTokens] = useState<Tokens>(null), ligados = pcs.filter((c) => c.estado === 'ligado' && c.nucleo).map((c) => c.id).join()
  useEffect(() => {
    const l = ligados.split(',').filter(Boolean), ler = () => { if (!document.hidden) for (const id of l) pedir<Maquina>(id, 'maquina').then((m) => setMaq((x) => ({ ...x, [id]: m }))).catch(() => {}) }
    ler(); if (l[0]) pedir<Tokens>(l[0], 'consumo', undefined, 60000).then(setTokens).catch(() => {})
    const r = setInterval(ler, 5000); return () => clearInterval(r)
  }, [ligados])
  const agora = Date.now(), comCota = pcs.filter((c) => c.dados?.uso?.some((a) => a.cotas.length)).sort((a, b) => b.lido - a.lido)[0], pct = (u: number, t: number) => (u / t) * 100
  return <main>
    {comCota?.dados!.uso.filter((a) => a.cotas.length).map((a) => <section key={a.id}><h2>Cota do {a.nome}</h2><div className="ficha dentro">{a.cotas.map((c) => viva(c, agora)).map((c, i) => <Barra key={i} nome={(c.grupo && c.grupo !== a.nome ? c.grupo + ', ' : '') + c.nome} por={c.usado} dica={[c.volta && c.volta > agora ? `Renova em ${tempo(c.volta - agora)}.` : '', ritmo(c, a.lido, agora)?.diz].filter(Boolean).join(' ')} />)}</div></section>)}
    {tokens?.projetos?.length ? <section><h2>Quem consome, na semana</h2><div className="ficha dentro">{tokens.projetos.slice(0, 5).map((p) => <Barra key={p.nome} nome={p.nome} por={pct(p.peso, tokens.total || 1)} cor={p.cor ?? 'var(--faint)'} />)}</div></section> : null}
    {pcs.map((c) => { const m = maq[c.id]; return <section key={c.id}><h2>{c.nome}</h2><div className="ficha dentro">
      {c.estado !== 'ligado' ? <p className="fraco">{PALAVRA_DO_FIO[c.estado]}{c.desde ? `, ${haQuanto(c.desde)}` : ''}.{c.lido ? ` O que você vê dele é de ${haQuanto(c.lido)}.` : ''}</p> : !c.nucleo ? <p className="fraco">Ligado, com a Fay fechada.</p> : !m ? <p className="fraco">Medindo.</p>
        : <><Barra nome="Memória" por={pct(m.memoria.usado, m.memoria.total)} />{m.placa && <Barra nome="Memória da placa" por={pct(m.placa.usado, m.placa.total)} />}{m.discos?.filter((d) => d.usado !== null).map((d) => <Barra key={d.onde} nome={d.onde === '/' ? 'Disco do sistema' : 'Disco ' + d.nome} por={pct(d.usado!, d.usado! + d.livre!)} />)}</>}</div></section> })}
    <div className="dois"><Acao icone="memoria" aoTocar={() => abrir({ q: 'memoria' })}>Memória</Acao><Acao icone="agentes" aoTocar={() => abrir({ q: 'agentes' })}>Agentes</Acao>
      {!s.demo && <><Acao icone="som" aoTocar={() => abrir({ q: 'julgar' })}>Julgar a voz</Acao><Acao icone="mostrar" aoTocar={() => { mostrar(true); irPara('agora') }}>Mostrar a alguém</Acao><Acao icone="ajustes" aoTocar={() => abrir({ q: 'ajustes' })}>Preferências</Acao></>}</div>
  </main>
}
export const sairDaDemonstracao = async () => { if (await destravar()) mostrar(false); else dizerNaTela('Para sair, use a trava do celular.', true) }

type Tronco = { id: string; fazendo: string; alvo: string; tokens: number; subagentes: { id: string; tarefa: string; fazendo: string; alvo: string; modelo: string | null; terminou: boolean; mudo: boolean; ultimo: number }[] }
export function Agentes() {
  const s = useCentral(), [l, setL] = useState<Record<string, Tronco[]>>({}), pcs = visiveis(s).filter((c) => c.estado === 'ligado' && c.nucleo), ids = pcs.map((c) => c.id).join()
  useEffect(() => { const ler = () => { if (!document.hidden) for (const id of ids.split(',').filter(Boolean)) pedir<{ terminais: Tronco[] }>(id, 'agentes').then((r) => setL((x) => ({ ...x, [id]: r.terminais }))).catch(() => {}) }; ler(); const r = setInterval(ler, 3000); return () => clearInterval(r) }, [ids])
  const ts = pcs.flatMap((c) => (l[c.id] ?? []).flatMap((a) => { const t = c.dados?.terminais.find((x) => x.id === a.id); return t && t.estado !== 'dormindo' ? [{ a, t }] : [] }))
  return <><Topo titulo="Agentes" /><main>{ts.length ? ts.map(({ a, t }) => <Tronco key={t.pc + t.id} a={a} t={t} />) : <Vazio icone="agentes">Nenhum terminal do Claude acordado.</Vazio>}</main></>
}
const Tronco = ({ a, t }: { a: Tronco; t: Terminal }) => <article className="ficha" style={{ ['--cor' as string]: t.projeto.cor }}><button type="button" className="abre" onClick={() => abrir({ q: 'terminal', pc: t.pc, t: t.id })}><h3><Icone n="terminal" /><span>{t.projeto.nome}</span><small>{(a.tokens / 1e6).toFixed(1).replace('.', ',')} mi</small></h3><p>{t.estado === 'trabalhando' ? `${a.fazendo} ${a.alvo}` : 'Parado'}</p></button>
  {a.subagentes.filter((x) => !x.terminou || Date.now() - x.ultimo < 6e5).map((x) => <div key={x.id} className="galho"><b>{x.tarefa || 'Subagente'}</b><small>{x.terminou ? 'Terminou' : x.mudo ? 'Calado há um tempo' : `${x.fazendo} ${x.alvo}`}{x.modelo && `, ${x.modelo}`}</small></div>)}</article>

type Trecho = { trecho: string; tipo: string; projeto: string | null; quando: number; titulo?: string | null }
export function Memoria() {
  const s = useCentral(), pc = visiveis(s).find((c) => c.estado === 'ligado' && c.nucleo)?.id, [q, setQ] = useState(''), [r, setR] = useState<Trecho[] | null>(null), [m, setM] = useState<{ objetivos: string | null; gosto: { quando: number; projeto: string | null; titulo: string; veredito: string | null; comentario: string }[] } | null>(null), [aba, setAba] = useState<'buscar' | 'gosto' | 'objetivos'>('buscar')
  useEffect(() => { if (pc) pedir<typeof m>(pc, 'memoria').then(setM).catch(falhou) }, [pc])
  if (!pc) return <><Topo titulo="Memória" /><main><Vazio icone="computador">Nenhum computador ligado com a Fay aberta.</Vazio></main></>
  const limpo = (x: string) => x.replace(/[\u0001\u0002]/g, '')
  return <><Topo titulo="Memória" /><main>
    <div className="abas" role="radiogroup" aria-label="O que ver">{([['buscar', 'Buscar'], ['gosto', 'Gosto'], ['objetivos', 'Objetivos']] as const).map(([k, n]) => <button type="button" key={k} role="radio" aria-checked={aba === k} onClick={() => setAba(k)}><Icone n={k} />{n}</button>)}</div>
    {aba === 'buscar' && <><form className="escrever" onSubmit={(e) => { e.preventDefault(); if (q.trim()) pedir<Trecho[]>(pc, 'buscar', { q }).then(setR).catch(falhou) }}><input className="campo" type="search" value={q} placeholder="Palavras de uma conversa ou documento" aria-label="Buscar no passado" onChange={(e) => setQ(e.target.value)} /><button className="bt so forte" aria-label="Buscar"><Icone n="buscar" /></button></form>
      {r?.map((x, i) => <article key={i} className="ficha dentro"><small>{[x.titulo || x.tipo, x.projeto, x.quando ? haQuanto(x.quando) : ''].filter(Boolean).join(', ')}</small><p>{limpo(x.trecho)}</p></article>)}{r && !r.length && <Vazio icone="buscar">Nada com essas palavras.</Vazio>}</>}
    {aba === 'gosto' && (m?.gosto.length ? m.gosto.map((g, i) => <article key={i} className="ficha dentro"><small>{[g.projeto, haQuanto(g.quando)].filter(Boolean).join(', ')}</small><p>{g.veredito && <Icone n={g.veredito === 'aprovado' ? 'aprovar' : 'rejeitar'} />} {g.titulo}</p>{g.comentario && <p className="fraco">{g.comentario}</p>}</article>) : <Vazio icone="gosto">Nada guardado ainda.</Vazio>)}
    {aba === 'objetivos' && (m?.objetivos ? <div className="ela larga"><Texto>{m.objetivos}</Texto></div> : <Vazio icone="objetivos">Os objetivos ainda não foram escritos.</Vazio>)}
  </main></>
}
