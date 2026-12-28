import { useEffect, useState } from 'react'
import { Icone } from '../../web/src/icones'
import { ICONE_DO_ESTADO, haQuanto, nomeDe, type TerminalDados } from '../../web/src/nucleo'
import { dizerNaTela, falhou, naTelaCom, pedir, souConvidado, useCentral, visiveis, type Terminal } from './central'
import { lerPartilha, subir, type Partilha } from './anexos'
import { Anexos, useDitado } from './Ditado'
import { Acao, Topo, Vazio, vibrar } from './Pecas'
import { ajustar, prefs, usePrefs, type DoGesto } from './preferencias'
import { abrir, irPara, trocar, voltar } from './rota'
import { Cartao, mandarPara, todos, ultimoUsado } from './Terminais'
import { calar, dizer } from './voz'

const nome = (t: Terminal) => nomeDe(t as unknown as TerminalDados)
export const fixo = (t: Terminal) => prefs().fixos.includes(t.projeto.nome)
export function fixar(projeto: string) { const l = prefs().fixos, tem = l.includes(projeto); ajustar({ fixos: tem ? l.filter((x) => x !== projeto) : [...l, projeto] }); dizerNaTela(tem ? `${projeto} saiu do topo.` : `${projeto} fica no topo.`) }
async function fechar(t: Terminal) {
  await pedir(t.pc, 'fechar', { t: t.id })
  naTelaCom(`${t.projeto.nome} fechado. ${souConvidado() ? 'O que ele mudou no projeto fica.' : 'A conversa fica guardada.'}`, 'Desfazer', () => pedir(t.pc, 'desfazerFechar', { t: t.id }).catch(falhou), 9000)
}
/** O que deslizar um terminal faz. Quem fecha tem Desfazer. */
export function fazer(g: DoGesto, t: Terminal) {
  vibrar()
  if (g === 'falar') abrir({ q: 'falar', alvo: { pc: t.pc, t: t.id } })
  if (g === 'fixar') fixar(t.projeto.nome)
  if (g === 'visto') pedir(t.pc, 'visto', { t: t.id }).catch(falhou)
  if (g === 'revisar') abrir({ q: 'revisar', pc: t.pc, t: t.id })
  if (g === 'fechar') fechar(t).catch(falhou)
}
const useTerminal = (pc: string, id: string) => visiveis(useCentral()).find((c) => c.id === pc)?.dados?.terminais.find((t) => t.id === id)

export function Acoes({ pc, t: id }: { pc: string; t: string }) {
  const t = useTerminal(pc, id), p = usePrefs(), [titulo, setTitulo] = useState<string | null>(null), [armado, setArmado] = useState(false)
  if (!t) return <><Topo titulo="Terminal" /><main><Vazio icone="terminal">Esse terminal foi fechado.</Vazio></main></>
  const ocupado = !['pronto', 'terminou', 'erro', 'dormindo'].includes(t.estado)
  return <><Topo titulo={t.projeto.nome} cor={t.projeto.cor} sobre={nome(t)} /><main>
    {t.par?.modo === 'revisar' && <Acao icone="passar" forte disabled={ocupado || t.par.devolvido} aoTocar={async () => { await pedir(pc, 'devolverParecer', { t: id }); dizerNaTela('O parecer voltou para quem fez o trabalho.'); voltar() }}>{t.par.devolvido ? 'Parecer devolvido' : 'Devolver o parecer a quem fez'}</Acao>}
    <Acao icone={p.fixos.includes(t.projeto.nome) ? 'descartar' : 'objetivos'} aoTocar={() => fixar(t.projeto.nome)}>{p.fixos.includes(t.projeto.nome) ? 'Tirar o projeto do topo' : 'Fixar o projeto no topo'}</Acao>
    {titulo === null ? <Acao icone="editar" aoTocar={() => setTitulo(nome(t))}>Mudar o nome</Acao>
      : <form className="escrever" onSubmit={(e) => { e.preventDefault(); pedir(pc, 'renomear', { t: id, titulo }).then(() => setTitulo(null), falhou) }}><input className="campo" autoFocus value={titulo} aria-label="Nome do terminal" onChange={(e) => setTitulo(e.target.value)} /><button className="bt so forte" aria-label="Guardar o nome"><Icone n="aprovar" /></button></form>}
    {!souConvidado() && <Acao icone="revisar" disabled={ocupado} aoTocar={() => trocar({ q: 'revisar', pc, t: id })}>Pedir segunda opinião</Acao>}
    {ocupado && !souConvidado() && <p className="fraco">A segunda opinião espera ele terminar.</p>}
    {!!t.recados?.length && <><Acao icone="enviar" aoTocar={() => pedir(pc, 'recadosAgora', { t: id })}>Entregar a fila agora</Acao><Acao icone="descartar" aoTocar={() => pedir(pc, 'recadosTirar', { t: id })}>{t.recados.length === 1 ? 'Tirar o recado da fila' : `Tirar os ${t.recados.length} recados da fila`}</Acao></>}
    <Acao perigo icone={armado ? 'erro' : 'fechar'} aoTocar={async () => { if (ocupado && !armado) return setArmado(true); await fechar(t); irPara('terminais') }}>{armado ? 'Ele está trabalhando. Fechar mesmo' : 'Fechar o terminal'}</Acao>
    <p className="fraco">{souConvidado() ? 'Fechar encerra o agente e a conversa. O que ele mudou no projeto fica.' : 'Fechar encerra o agente. A conversa fica guardada, e volta em Novo terminal, Retomar conversa.'}</p>
  </main></>
}
export function Revisar({ pc, t: id }: { pc: string; t: string }) {
  const t = useTerminal(pc, id), [r, setR] = useState<{ texto: string; agentes: { id: string; nome: string; dica: string }[] } | null>(null), [erro, setErro] = useState('')
  useEffect(() => { pedir<typeof r>(pc, 'parceria', { t: id }, 60000).then(setR, (e) => setErro(e.message)) }, [pc, id])
  return <><Topo titulo="Segunda opinião" cor={t?.projeto.cor} sobre={t?.projeto.nome} /><main>
    {erro ? <Vazio icone="erro">{erro}</Vazio> : !r ? <Vazio icone="iniciando">Juntando o que ele fez.</Vazio> : <>
      <label>O que o outro agente vai receber<textarea className="campo" rows={12} value={r.texto} onChange={(e) => setR({ ...r, texto: e.target.value })} /></label>
      {r.agentes.length ? r.agentes.map((a) => <Acao key={a.id} icone="revisar" aoTocar={async () => { const n = await pedir<Terminal>(pc, 'revisar', { t: id, tipo: a.id, texto: r.texto }, 60000); trocar({ q: 'terminal', pc, t: n.id }) }}>Pedir ao {a.nome}</Acao>) : <p className="fraco">Nenhum outro agente instalado nesse computador.</p>}</>}
  </main></>
}

// ---------- pedidos prontos ----------
export function Prontos() {
  const p = usePrefs(), demo = useCentral().demo, [alvo, setAlvo] = useState<Terminal | null>(() => ultimoUsado()), ts = todos()
  return <><Topo titulo="Pedidos prontos" /><main>
    <label>Para<select className="campo" value={alvo ? alvo.pc + alvo.id : ''} onChange={(e) => setAlvo(ts.find((t) => t.pc + t.id === e.target.value) ?? null)}><option value="" disabled>Escolha o terminal</option>{ts.map((t) => <option key={t.pc + t.id} value={t.pc + t.id}>{t.projeto.nome}: {nome(t).slice(0, 40)}</option>)}</select></label>
    {(demo ? [] : p.prontos).map((x, i) => <Acao key={i} icone="enviar" disabled={!alvo} aoTocar={async () => { await mandarPara(alvo!, x.texto); vibrar(); trocar({ q: 'terminal', pc: alvo!.pc, t: alvo!.id }) }}>{x.nome}</Acao>)}
    <Acao icone="editar" aoTocar={() => abrir({ q: 'ajustes', parte: 'prontos' })}>Mudar os pedidos</Acao>
  </main></>
}

// ---------- como está tudo ----------
export const saudacao = () => { const h = new Date().getHours(); return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' }
const lista = (l: string[]) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l.at(-1))
export function ComoEsta() {
  const s = useCentral(), pcs = visiveis(s), ts = pcs.flatMap((c) => c.dados?.terminais ?? []), de = (...e: string[]) => ts.filter((t) => e.includes(t.estado)), [falando, setFalando] = useState(false)
  const espera = de('espera'), erro = de('erro'), fim = de('terminou'), vivos = de('trabalhando', 'iniciando'), fora = pcs.filter((c) => c.estado !== 'ligado' || !c.nucleo), novos = pcs.flatMap((c) => c.dados?.cartoes ?? []).filter((c) => !c.veredito && !c.respostas.length && Date.now() - c.criado < 864e5)
  const nomes = (l: Terminal[]) => lista([...new Set(l.map((t) => t.projeto.nome))])
  const texto = [saudacao() + '.', espera.length && `${espera.length === 1 ? 'Espera você' : 'Esperam você'}: ${nomes(espera)}.`, erro.length && `Parou com erro: ${nomes(erro)}.`, fim.length && `Terminou: ${nomes(fim)}.`, ...fim.slice(0, 3).map((t) => t.fala && `${t.projeto.nome}: ${t.fala}`), vivos.length && `Ainda trabalhando: ${nomes(vivos)}.`, novos.length && (novos.length === 1 ? 'Tem um cartão novo no quadro.' : `Tem ${novos.length} cartões novos no quadro.`), !espera.length && !erro.length && !fim.length && 'Nada espera você.', fora.length && `Sem contato com: ${lista(fora.map((c) => c.nome))}.`].filter(Boolean).join(' ')
  useEffect(() => calar, [])
  const parte = (n: string, l: Terminal[]) => l.length > 0 && <><h2>{n}</h2>{l.map((t) => <Cartao key={t.pc + t.id} t={t} />)}</>
  return <><Topo titulo={saudacao()} sobre={new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })} /><main>
    <Acao icone={falando ? 'parar' : 'som'} forte aoTocar={() => { if (falando) { calar(); return setFalando(false) } setFalando(true); dizer(texto).catch(falhou).finally(() => setFalando(false)) }}>{falando ? 'Parar' : 'Ouvir'}</Acao>
    {parte('Esperam você', espera)}{parte('Pararam com erro', erro)}{parte('Terminaram', fim)}
    {novos.length > 0 && <button type="button" className="faixa" onClick={() => abrir({ q: 'cartao', id: novos[0].id })}><Icone n="quadro" />{novos.length === 1 ? '1 cartão novo no quadro' : `${novos.length} cartões novos no quadro`}<Icone n="proximo" /></button>}
    {parte('Ainda trabalhando', vivos)}
    {fora.map((c) => <p key={c.id} className="fraco">Sem contato com o {c.nome}{c.lido ? `. O que você vê dele é de ${haQuanto(c.lido)}.` : '.'}</p>)}
    {!espera.length && !erro.length && !fim.length && !vivos.length && !novos.length && <Vazio icone="terminou">Nada espera você.</Vazio>}
  </main></>
}

// ---------- o que veio de outro aplicativo, ou uma foto direto para o quadro ----------
export function Enviar() {
  const s = useCentral(), pcs = visiveis(s).filter((c) => c.estado === 'ligado' && c.nucleo), [p, setP] = useState<Partilha | null>(null), [nota, setNota] = useState(''), ditado = useDitado(null, [], setNota)
  useEffect(() => { lerPartilha().then((x) => setP(x ?? { titulo: '', texto: '', endereco: '', arquivos: [] }), falhou) }, [])
  if (!p) return <><Topo titulo="Mandar para a Fay" /><main /></>
  const texto = [nota.trim(), p.titulo && p.titulo !== p.texto ? p.titulo : '', p.texto, p.endereco].filter(Boolean).join('\n'), nada = !texto && !p.arquivos.length
  const aoQuadro = async (pc: string) => {
    const ids = await subir(pc, p.arquivos), titulo = p.titulo || nota.trim().slice(0, 60) || 'Do celular'
    if (ids.length) for (const anexo of ids) await pedir(pc, 'porNoQuadro', { anexo, titulo, nota }); else await pedir(pc, 'porNoQuadro', p.endereco ? { endereco: p.endereco, titulo, nota: [nota, p.texto].filter(Boolean).join('\n') } : { texto: texto, titulo })
    vibrar(); dizerNaTela('Está no quadro.'); voltar()
  }
  return <><Topo titulo="Mandar para a Fay" /><main>
    <Anexos arquivos={p.arquivos} por={(arquivos) => setP({ ...p, arquivos })} />
    {(p.texto || p.endereco) && <p className="ficha dentro">{[p.titulo, p.texto, p.endereco].filter(Boolean).join('\n')}</p>}
    <label className="bt"><Icone n="mais" />Escolher foto ou arquivo<input className="escondido" type="file" multiple aria-label="Escolher foto ou arquivo" onChange={(e) => setP({ ...p, arquivos: [...p.arquivos, ...(e.target.files ?? [])].slice(0, 10) })} /></label>
    <div className="escrever"><textarea className="campo" rows={2} value={nota} placeholder={ditado.ouvindo ? 'Ouvindo' : 'O que é para fazer com isto'} aria-label="Recado" onChange={(e) => setNota(e.target.value)} /><Acao icone={ditado.ouvindo ? 'parar' : 'microfone'} rotulo={ditado.ouvindo ? 'Parar de ouvir' : 'Falar'} aoTocar={() => { ditado.falar(nota) }} /></div>
    {!pcs.length ? <p className="fraco">Nenhum computador ligado. Deixe esta tela aberta até um deles voltar.</p> : <>
      {pcs.map((c) => <Acao key={c.id} icone="quadro" disabled={nada} aoTocar={() => aoQuadro(c.id)}>Pôr no quadro{pcs.length > 1 && ` do ${c.nome}`}</Acao>)}
      <h2>Ou mandar para um terminal</h2>
      {todos().filter((t) => pcs.some((c) => c.id === t.pc)).map((t) => <Acao key={t.pc + t.id} icone={ICONE_DO_ESTADO[t.estado]} disabled={nada} aoTocar={async () => { await mandarPara(t, texto, p.arquivos); vibrar(); trocar({ q: 'terminal', pc: t.pc, t: t.id }) }}>{t.projeto.nome}: {nome(t).slice(0, 40)}</Acao>)}</>}
  </main></>
}

type Antiga = { id: string; titulo: string; quando: number; projeto: string }
export function Retomar() {
  const pcs = visiveis(useCentral()).filter((c) => c.estado === 'ligado' && c.nucleo), ids = pcs.map((c) => c.id).join(), [l, setL] = useState<(Antiga & { pc: string })[] | null>(null), [q, setQ] = useState('')
  useEffect(() => { Promise.all(ids.split(',').filter(Boolean).map((pc) => pedir<Antiga[]>(pc, 'conversas').then((x) => x.map((c) => ({ ...c, pc }))))).then((x) => setL(x.flat().sort((a, b) => b.quando - a.quando)), (e) => { setL([]); falhou(e) }) }, [ids])
  const limpo = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), achadas = l?.filter((c) => limpo(c.titulo + ' ' + c.projeto).includes(limpo(q))) ?? []
  return <><Topo titulo="Retomar conversa" /><main><input className="campo" type="search" value={q} placeholder="Buscar" aria-label="Buscar conversa" onChange={(e) => setQ(e.target.value)} />
    {l === null ? <Vazio icone="iniciando">Procurando.</Vazio> : !achadas.length ? <Vazio icone="historico">Nenhuma conversa guardada com esse nome.</Vazio> : achadas.map((c) => <article key={c.pc + c.id} className="ficha dentro"><p>{c.titulo}</p><small>{[c.projeto, haQuanto(c.quando)].filter(Boolean).join(', ')}</small><Acao icone="retomar" aoTocar={async () => { const t = await pedir<Terminal>(c.pc, 'retomar', { id: c.id }, 60000); trocar({ q: 'terminal', pc: c.pc, t: t.id }) }}>Retomar</Acao></article>)}
  </main></>
}
