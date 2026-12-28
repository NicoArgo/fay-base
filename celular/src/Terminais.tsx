import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icone, type NomeDeIcone } from '../../web/src/icones'
import { ICONE_DO_ESTADO, PALAVRA, haQuanto, naFila, nomeDe, type TerminalDados } from '../../web/src/nucleo'
import { agora, aoEvento, avisosLigados, descartarDaFila, dizerNaTela, falhou, ligarAvisos, mandar, naTelaCom, pedir, porQueSemFio, prazo, mudarDestino, semTerminal, souConvidado, temAviso, visiveis, useCentral, type Fala, type NaFila, type Permissao, type Terminal } from './central'
import { Acao, Texto, Topo, Vazio, vibrar } from './Pecas'
import { abrir, trocar } from './rota'
import { PADRAO, ajustar, type Pronto, prefs, usePrefs, type Bloco, type DoGesto } from './preferencias'
import { fazer, saudacao } from './Acoes'
import { Anexos, Clipe, useDitado } from './Ditado'
import type { Alvo } from './rota'
import { subir } from './anexos'

const comoJanela = (t: Terminal) => t as unknown as TerminalDados
export const todos = () => visiveis(agora()).flatMap((c) => c.dados?.terminais ?? [])
/** Os que pedi daqui: são os que ela responde em voz alta. */
export const meus = new Set<string>()
const ULTIMO = 'ultimoTerminal'
/** O terminal com que ele falou por último, para o botão da espada. */
export const usei = (a: Alvo) => { if (!agora().demo) localStorage.setItem(ULTIMO, JSON.stringify(a)) }
export function ultimoUsado() { let a: Alvo | null = null; try { a = JSON.parse(localStorage.getItem(ULTIMO) ?? 'null') } catch { /* nenhum */ } return todos().find((t) => t.pc === a?.pc && t.id === a.t) ?? null }
export async function mandarPara(t: Terminal, texto: string, arquivos: File[] = [], falado = false) { meus.add(t.id); usei({ pc: t.pc, t: t.id }); if ((await mandar(t, texto, arquivos, falado)) === 'guardado') dizerNaTela(agora().pcs.find((c) => c.id === t.pc)?.estado === 'ligado' ? 'O computador não confirmou. O recado ficou guardado, e eu tento de novo.' : 'O computador está fora. O recado vai quando ele voltar.') }

const rascunhos = new Map<string, string>(), anexados = new Map<string, File[]>(), RASCUNHO = 'fay-rascunho'
/** O que não foi volta para o campo daquele terminal, atrás do que já estiver escrito lá. */
export function guardarRascunho(id: string, texto: string, arquivos: File[] = []) { rascunhos.set(id, [rascunhos.get(id), texto].filter(Boolean).join('\n')); if (arquivos.length) anexados.set(id, [...(anexados.get(id) ?? []), ...arquivos]); dispatchEvent(new CustomEvent(RASCUNHO, { detail: id })) }
/** Envia depois do prazo de Desfazer, ou já, se ele o desligou. `aoPartir`: a partir daqui não há mais o que desfazer. `aoIr` só serve a
    quem ainda está na tela; sem ela, a falha aparece no aviso e o texto fica no campo. */
export function mandarComPrazo(t: Terminal, texto: string, aoIr: (e?: Error) => boolean, falado = false, aoPartir = () => {}) {
  const ir = () => { aoPartir(); mandarPara(t, texto, [], falado).then(() => { vibrar(); aoIr() }, (e: Error) => { if (!aoIr(e)) { guardarRascunho(t.id, texto); falhou(e) } }) }
  if (prefs().desfazer) prazo.por(ir, prefs().desfazer * 1000); else ir()
}
/** Saiu da tela com o prazo correndo: o envio segue, e o Desfazer vai junto. */
export function seguirDeFora(t: Terminal, texto: string) {
  if (prazo.pendente) naTelaCom(`Vai para ${t.projeto.nome}.`, 'Desfazer', () => { if (prazo.desfazer()) guardarRascunho(t.id, texto); else dizerNaTela('Já tinha ido.') }, prefs().desfazer * 1000)
}

/** O pedido por inteiro. Só libera o Permitir depois que o fim dele apareceu na tela. */
function UmaPermissao({ t, p }: { t: Terminal; p: Permissao }) {
  const caixa = useRef<HTMLPreElement>(null), [leu, setLeu] = useState(false), [r, setR] = useState<Record<string, string>>({})
  const conferir = useCallback(() => { const c = caixa.current; if (c && c.scrollTop + c.clientHeight >= c.scrollHeight - 8) setLeu(true) }, [])
  useLayoutEffect(conferir, [conferir])
  const responder = async (permitir: boolean, respostas?: Record<string, string>) => { await pedir(t.pc, 'permissao', { t: t.id, id: p.id, permitir, respostas }); vibrar(20); meus.add(t.id) }
  if (p.perguntas) {
    const falta = p.perguntas.some((q) => !r[q.pergunta]?.trim()), uma = p.perguntas.length === 1 && !p.perguntas[0].varias
    return <div className="permissao">{p.perguntas.map((q) => (
      <fieldset key={q.pergunta}><legend>{q.pergunta}</legend>
        {q.opcoes.map((o) => { const tem = q.varias ? (r[q.pergunta] ?? '').split(', ').includes(o.nome) : r[q.pergunta] === o.nome
          return <button type="button" key={o.nome} className="opcao" aria-pressed={tem} onClick={() => { if (uma) return void responder(true, { [q.pergunta]: o.nome }).catch(falhou); setR((x) => { if (!q.varias) return { ...x, [q.pergunta]: o.nome }; const l = (x[q.pergunta] ?? '').split(', ').filter(Boolean); return { ...x, [q.pergunta]: (tem ? l.filter((y) => y !== o.nome) : [...l, o.nome]).join(', ') } }) }}><b>{o.nome}</b>{o.dica && <small>{o.dica}</small>}</button> })}
        <input className="campo" placeholder="Outra resposta" aria-label={'Outra resposta para ' + q.pergunta} onChange={(e) => setR((x) => ({ ...x, [q.pergunta]: e.target.value }))} />
      </fieldset>))}
      <div className="dois"><Acao icone="fechar" aoTocar={() => responder(false)}>Não responder</Acao><Acao icone="enviar" forte disabled={falta} aoTocar={() => responder(true, r)}>Responder</Acao></div></div>
  }
  return <div className="permissao"><p>{p.sobre || `Quer usar ${p.ferramenta}`}</p><pre ref={caixa} onScroll={conferir} tabIndex={0}>{p.texto}</pre>
    {p.cortado ? <p className="fraco">O pedido não coube inteiro. Para permitir, leia no computador.</p> : !leu && <p className="fraco">Role até o fim para poder permitir.</p>}
    <div className="dois"><Acao icone="fechar" aoTocar={() => responder(false)}>Negar</Acao><Acao icone="aprovar" forte disabled={!leu || p.cortado} aoTocar={() => responder(true)}>Permitir</Acao></div></div>
}
export function Espera({ t }: { t: Terminal }) {
  if (t.estado !== 'espera') return null
  if (t.permissoes?.length) return <>{t.permissoes.map((p) => <UmaPermissao key={p.id} t={t} p={p} />)}</>
  if (t.tipo === 'convidado') return <div className="permissao"><p>Falta a pessoa que convidou você liberar esta pasta, na tela do computador. É só na primeira vez, e o seu pedido segue sozinho depois.</p></div>
  return <div className="permissao"><p>{t.motivo || 'Espera uma resposta sua'}</p>
    {t.tipo === 'claude' ? <a className="bt" href="https://claude.ai/code" target="_blank" rel="noopener noreferrer"><Icone n="irPara" />Responder no aplicativo do Claude</a> : <p className="fraco">Este agente só aceita a resposta no computador.</p>}</div>
}

const DO_GESTO: Record<DoGesto, [string, NomeDeIcone]> = { nada: ['', 'fechar'], falar: ['Falar', 'microfone'], fixar: ['Fixar', 'objetivos'], visto: ['Visto', 'aprovar'], revisar: ['Segunda opinião', 'revisar'], fechar: ['Fechar', 'fechar'] }
/** Deslizar para os lados faz o que ele escolheu; o que vai acontecer aparece antes de soltar. */
function Deslizar({ t, children }: { t: Terminal; children: React.ReactNode }) {
  const todas = usePrefs(), semVoz = (g: DoGesto): DoGesto => (souConvidado() && (g === 'falar' || g === 'revisar') ? 'nada' : g), p = { direita: semVoz(todas.direita), esquerda: semVoz(todas.esquerda) }, el = useRef<HTMLDivElement>(null), ini = useRef<[number, number, number] | null>(null), [x, setX] = useState(0), certo = 84
  const g = x > 0 ? p.direita : p.esquerda, [nome, icone] = DO_GESTO[g]
  const fim = (faz: boolean) => { const anda = Math.abs(x) >= certo && g !== 'nada'; ini.current = null; setX(0); if (faz && anda) fazer(g, t) }
  return <div className="desliza" ref={el}
    onPointerDown={(e) => { if (!(e.target as Element).closest('pre, .permissao')) ini.current = [e.clientX, e.clientY, 0] }}
    onPointerMove={(e) => { const i = ini.current; if (!i) return; const dx = e.clientX - i[0]; if (!i[2]) { if (Math.abs(e.clientY - i[1]) > 12) return void (ini.current = null); if (Math.abs(dx) < 12) return; i[2] = 1; el.current!.setPointerCapture(e.pointerId) } setX((dx > 0 ? p.direita : p.esquerda) === 'nada' ? 0 : Math.max(-130, Math.min(130, dx))) }}
    onPointerUp={() => fim(true)} onPointerCancel={() => fim(false)} onClickCapture={(e) => { if (x) { e.stopPropagation(); e.preventDefault() } }}>
    {x !== 0 && <span className={'sob' + (x < 0 ? ' dir' : '') + (Math.abs(x) >= certo ? ' vai' : '')}><Icone n={icone} />{nome}</span>}
    <div style={x ? { translate: x + 'px' } : undefined}>{children}</div></div>
}
export function Cartao({ t, sempre = false }: { t: Terminal; sempre?: boolean }) {
  const fixos = usePrefs().fixos
  const varios = visiveis(useCentral()).length > 1, pc = visiveis(agora()).find((c) => c.id === t.pc)?.nome
  return <Deslizar t={t}><article className={'ficha e-' + t.estado} style={{ ['--cor' as string]: t.projeto.cor }}>
    <button type="button" className="abre" onClick={() => abrir({ q: 'terminal', pc: t.pc, t: t.id })}>
      <h3><Icone n={ICONE_DO_ESTADO[t.estado]} /><span>{t.projeto.nome}</span>{fixos.includes(t.projeto.nome) && <i className="preso" title="Fixo no topo"><Icone n="objetivos" /></i>}<small>{haQuanto(t.desde)}</small></h3>
      <p className="tit">{nomeDe(comoJanela(t))}</p>
      {(t.estado === 'terminou' || t.estado === 'erro') && t.motivo && <p>{t.fala || t.motivo}</p>}
      {sempre && <small>{PALAVRA[t.estado]}{varios && `, no ${pc}`}</small>}
    </button>
    {!sempre && <Espera t={t} />}
  </article></Deslizar>
}
export function Agora() {
  const s = useCentral(), ts = visiveis(s).flatMap((c) => c.dados?.terminais ?? []), fila = naFila(ts.map(comoJanela)) as unknown as Terminal[], vivos = ts.filter((t) => t.estado === 'trabalhando' || t.estado === 'iniciando')
  const novos = visiveis(s).flatMap((c) => c.dados?.cartoes ?? []).filter((c) => !c.veredito && !c.respostas.length && Date.now() - c.criado < 864e5)
  const p = usePrefs(), fixos = ts.filter((t) => p.fixos.includes(t.projeto.nome) && !fila.some((f) => f.id === t.id) && !vivos.includes(t)), [convite, setConvite] = useState(false)
  useEffect(() => { if (!p.semConvite && !s.demo && temAviso()) avisosLigados().then((l) => setConvite(!l)) }, [p.semConvite, s.demo])
  const BLOCO: Record<Bloco, React.ReactNode> = {
    resumo: ts.length > 0 && !souConvidado() && <button type="button" className="faixa" onClick={() => abrir({ q: 'resumo' })}><Icone n="som" />{saudacao()}. Como está tudo<Icone n="proximo" /></button>,
    esperam: fila.length > 0 && <><h2>Esperam você</h2>{fila.map((t) => <Cartao key={t.pc + t.id} t={t} />)}</>,
    quadro: novos.length > 0 && <button type="button" className="faixa" onClick={() => abrir({ q: 'cartao', id: novos[0].id })}><Icone n="quadro" />{novos.length === 1 ? '1 cartão novo no quadro' : `${novos.length} cartões novos no quadro`}<Icone n="proximo" /></button>,
    trabalhando: vivos.length > 0 && <><h2>Trabalhando</h2>{vivos.map((t) => <Cartao key={t.pc + t.id} t={t} />)}</>,
    terminais: fixos.length > 0 && <><h2>Projetos fixos</h2>{fixos.map((t) => <Cartao key={t.pc + t.id} t={t} sempre />)}</>,
  }
  return <main>
    {convite && <div className="ficha dentro"><p>Ligue os avisos para eu chamar você com o aplicativo fechado.</p><div className="dois"><Acao icone="fechar" aoTocar={() => { ajustar({ semConvite: true }); setConvite(false) }}>Agora não</Acao><Acao icone="espera" forte aoTocar={async () => { await ligarAvisos(); setConvite(false); dizerNaTela('Avisos ligados.') }}>Ligar avisos</Acao></div></div>}
    {semTerminal(s).map((f) => <SemTerminal key={f.quando} f={f} />)}
    {p.blocos.map((b) => <Fragment key={b}>{BLOCO[b]}</Fragment>)}
    {!fila.length && !vivos.length && <><Vazio icone="terminou">{ts.length ? 'Ninguém espera você, e ninguém trabalha.' : 'Nenhum terminal aberto.'}</Vazio><Acao icone="mais" aoTocar={() => abrir({ q: 'novo' })}>Novo terminal</Acao></>}
  </main>
}
export function Terminais() {
  const s = useCentral(), pcs = visiveis(s), { fixos } = usePrefs(), topo = (t: Terminal) => Number(fixos.includes(t.projeto.nome))
  return <main><Acao icone="mais" aoTocar={() => abrir({ q: 'novo' })}>Novo terminal</Acao>
    {pcs.map((c) => <section key={c.id}>{pcs.length > 1 && <h2>{c.nome}</h2>}{c.dados?.terminais.length ? [...c.dados.terminais].sort((a, b) => topo(b) - topo(a) || Number(a.estado === 'dormindo') - Number(b.estado === 'dormindo') || b.desde - a.desde).map((t) => <Cartao key={t.id} t={t} sempre />) : <p className="fraco">Nenhum terminal aberto.</p>}</section>)}</main>
}

const ICONE_DO_PASSO: Record<string, NomeDeIcone> = { ler: 'documento', buscar: 'buscar', editar: 'editar', rodar: 'terminal', agente: 'agentes', quadro: 'quadro', perguntar: 'comentar', usar: 'ajustes' }
/** Recado guardado de um terminal que foi fechado: ele escolhe outro ou joga fora. Antes, sumia com as fotos junto. */
function SemTerminal({ f }: { f: NaFila }) {
  const [escolhe, setEscolhe] = useState(false), ts = todos()
  return <div className="ficha dentro"><p className="tit">Este recado ficou sem terminal: ele foi fechado.</p><Texto>{f.texto}</Texto>{!!f.arquivos?.length && <small>{f.arquivos.length === 1 ? 'Com 1 arquivo' : `Com ${f.arquivos.length} arquivos`}</small>}
    {escolhe ? ts.map((t) => <Acao key={t.pc + t.id} icone="terminal" aoTocar={() => mudarDestino(f, t)}>{t.projeto.nome}{t.titulo && `: ${t.titulo.slice(0, 40)}`}</Acao>)
      : <div className="dois"><Acao icone="descartar" aoTocar={() => descartarDaFila(f)}>Descartar</Acao><Acao icone="terminal" forte disabled={!ts.length} aoTocar={() => setEscolhe(true)}>Outro terminal</Acao></div>}</div>
}
export function UmTerminal({ pc, t: id }: { pc: string; t: string }) {
  const s = useCentral(), c = visiveis(s).find((x) => x.id === pc), t = c?.dados?.terminais.find((x) => x.id === id)
  const [falas, setFalas] = useState<Fala[] | null>(null), [texto, setTexto] = useState(rascunhos.get(id) ?? ''), [arquivos, setArquivos] = useState<File[]>(anexados.get(id) ?? []), [vai, setVai] = useState<(Pronto & { foi?: boolean }) | null>(null), [q, setQ] = useState<string | null>(null), indo = useRef<{ t: Terminal; texto: string } | null>(null), p = usePrefs(), fim = useRef<HTMLDivElement>(null), rolo = useRef<HTMLElement>(null), noFim = useRef(true)
  const estado = t?.estado, ligado = c?.estado === 'ligado', guardados = s.fila.filter((f) => f.t === id && f.pc === pc)
  const ler = useCallback(() => pedir<Fala[]>(pc, 'falas', { t: id }).then(setFalas), [pc, id])
  useEffect(() => {
    if (!ligado) return
    let viva = true; const uma = () => { if (!document.hidden && viva) ler().catch(() => {}) }; ler().catch(falhou)
    // Trabalhando, os passos aparecem de 3 em 3 s; parado, só quando algo muda.
    const r = estado === 'trabalhando' ? setInterval(uma, 3000) : undefined
    const fora = aoEvento((m) => { if (m.ev === 'terminal' && (m.t as Terminal).id === id) setTimeout(uma, 400) })
    return () => { viva = false; clearInterval(r); fora() }
  }, [ler, ligado, estado, id])
  useEffect(() => { if (estado === 'terminou' || estado === 'erro') pedir(pc, 'visto', { t: id }).catch(() => {}) }, [estado, pc, id])
  useLayoutEffect(() => { if (noFim.current) fim.current?.scrollIntoView({ block: 'end' }) }, [falas, t?.recados?.length, t?.permissoes?.length])
  useEffect(() => { usei({ pc, t: id }); return () => { const v = indo.current; indo.current = null; if (v) seguirDeFora(v.t, v.texto) } }, [pc, id])
  useEffect(() => { const f = (e: Event) => { if ((e as CustomEvent).detail === id) { setTexto(rascunhos.get(id) ?? ''); setArquivos(anexados.get(id) ?? []) } }; addEventListener(RASCUNHO, f); return () => removeEventListener(RASCUNHO, f) }, [id])
  useEffect(() => { if (texto) rascunhos.set(id, texto); else rascunhos.delete(id) }, [texto, id])
  useEffect(() => { if (arquivos.length) anexados.set(id, arquivos); else anexados.delete(id) }, [arquivos, id])
  if (!t) return <><Topo titulo="Terminal" /><main><Vazio icone="terminal">{c?.dados ? 'Esse terminal foi fechado.' : 'Abrindo.'}</Vazio></main></>
  const limpo = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), achadas = q?.trim() ? (falas ?? []).filter((f) => limpo(f.texto).includes(limpo(q.trim()))) : [], mostra = q?.trim() ? achadas : falas
  /** Pedido pronto vai com um toque e o mesmo prazo de desfazer da voz. Vai para a fila, e nunca responde a uma permissão. */
  const pronto = (x: Pronto) => {
    const v = (indo.current = { t, texto: x.texto }); setVai(x)
    mandarComPrazo(t, x.texto, () => { if (indo.current === v) { indo.current = null; setVai(null) } return false }, false, () => { if (indo.current === v) setVai({ ...x, foi: true }) })
  }
  return <>
    <Topo titulo={t.projeto.nome} cor={t.projeto.cor} sobre={<><Icone n={ICONE_DO_ESTADO[t.estado]} />{PALAVRA[t.estado]}{c && `, no ${c.nome}`}{t.cheio != null && `, conversa ${t.cheio}% cheia`}</>}><button type="button" className="ic" aria-label="Buscar na conversa" aria-pressed={q !== null} onClick={() => setQ(q === null ? '' : null)}><Icone n="buscar" /></button>{!s.demo && <button type="button" className="ic" aria-label="Mais ações" onClick={() => abrir({ q: 'acoes', pc, t: id })}><Icone n="ajustes" /></button>}</Topo>
    {q !== null && <div className="busca"><input className="campo" type="search" autoFocus value={q} placeholder="Buscar no que está aberto aqui" aria-label="Buscar na conversa" onChange={(e) => setQ(e.target.value)} /><small>{q.trim() ? `${achadas.length} ${achadas.length === 1 ? 'trecho' : 'trechos'}` : ''}</small></div>}
    <main className="chat" ref={rolo} onScroll={(e) => { const x = e.currentTarget; noFim.current = x.scrollTop + x.clientHeight > x.scrollHeight - 80 }}>
      <p className="fraco">{nomeDe(comoJanela(t))}</p>
      {falas === null ? <Vazio icone="iniciando">{ligado ? 'Lendo a conversa.' : porQueSemFio(c)}</Vazio> : !falas.length && <Vazio icone="comentar">Ainda sem conversa.</Vazio>}
      {mostra?.map((f, i) => (f.quem === 'passo' ? <div key={i} className="passo"><Icone n={ICONE_DO_PASSO[f.icone ?? 'usar'] ?? 'ajustes'} /><span>{f.texto}</span></div> : <div key={i} className={f.quem === 'dono' ? 'eu' : 'ela'}><Texto>{f.texto}</Texto>{f.quem === 'agente' && <button type="button" className="copia" aria-label="Copiar a resposta" onClick={() => navigator.clipboard.writeText(f.texto).then(() => dizerNaTela('Copiado.'), () => dizerNaTela('O Android não deixou copiar.', true))}><Icone n="copiar" /></button>}</div>))}
      {t.estado === 'trabalhando' && <div className="passo vivo"><Icone n="trabalhando" />Trabalhando</div>}
      {t.estado === 'erro' && <div className="passo ruim"><Icone n="erro" /><span>{t.motivo || 'Parou com erro'}</span></div>}
      {t.recados?.map((r, i) => <div key={'r' + i} className="eu espera"><Texto>{r}</Texto><small>Na fila, entra quando ele puder</small></div>)}
      {guardados.map((f) => <div key={f.quando} className="eu espera"><Texto>{f.texto}</Texto>{!!f.arquivos?.length && <small>{f.arquivos.length === 1 ? 'Com 1 arquivo' : `Com ${f.arquivos.length} arquivos`}</small>}<small>{f.erro ? 'Não foi: ' + f.erro : ligado ? 'Enviando' : 'Vai quando o computador voltar'}</small>{(f.erro || !ligado) && <Acao icone="descartar" aoTocar={() => descartarDaFila(f)}>Não mandar</Acao>}</div>)}
      <Espera t={t} /><div ref={fim} />
    </main>
    {vai ? <div className="pe">{vai.foi ? <span className="bt" role="status">Enviando</span> : <Acao icone="desfazer" aoTocar={() => { if (!prazo.desfazer()) return dizerNaTela('Já tinha ido.'); indo.current = null; setVai(null) }}>Desfazer</Acao>}<span className={'bt' + (vai.foi ? '' : ' prazo')} style={{ ['--prazo' as string]: p.desfazer + 's' }}>{vai.nome}</span></div>
      : !texto && !arquivos.length && t.estado !== 'espera' && p.prontos.length > 0 && <div className="prontos">{(s.demo ? PADRAO.prontos : p.prontos).map((x, i) => <button type="button" key={i} onClick={() => pronto(x)}>{x.nome}</button>)}</div>}
    <Anexos arquivos={arquivos} por={setArquivos} />
    <form className={'pe escrever' + (s.demo ? '' : ' com')} onSubmit={async (e) => { e.preventDefault(); const x = texto.trim(), l = arquivos; if (!x && !l.length) return; setTexto(''); setArquivos([]); noFim.current = true; if (l.length) dizerNaTela('Mandando o arquivo.'); try { await mandarPara(t, x, l) } catch (er) { guardarRascunho(id, x, l); falhou(er) } /* ele pode ter saído, ou começado outro texto */ }}>
      {!s.demo && <Clipe arquivos={arquivos} por={setArquivos} />}
      <textarea className="campo" rows={1} value={texto} placeholder={`Escreva para ${t.projeto.nome}`} aria-label="Recado" onChange={(e) => setTexto(e.target.value)} ref={(el) => { if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight + 2, 160) + 'px' } }} />
      {texto.trim() || arquivos.length ? <button className="bt so forte" aria-label="Enviar"><Icone n="enviar" /></button> : souConvidado() ? <button className="bt so forte" aria-label="Enviar" disabled><Icone n="enviar" /></button> : <button type="button" className="bt so" aria-label={'Falar com ' + t.projeto.nome} onClick={() => abrir({ q: 'falar', alvo: { pc, t: id } })}><Icone n="microfone" /></button>}
    </form></>
}

/** Só projeto que ele já usa: pasta nova pergunta "confia nela?", e isso se responde no computador. */
export function Novo({ pedido = '', pasta, falar = false }: { pedido?: string; pasta?: string; falar?: boolean }) {
  const { fixos } = usePrefs(), [arquivos, setArquivos] = useState<File[]>([])
  const s = useCentral(), pcs = visiveis(s).filter((c) => c.estado === 'ligado' && c.nucleo && c.dados), [pc, setPc] = useState(pcs[0]?.id ?? ''), [texto, setTexto] = useState(pedido), [busca, setBusca] = useState(''), [tipo, setTipo] = useState('claude'), ditado = useDitado(pc, visiveis(s).flatMap((x) => x.dados?.projetos.map((y) => y.nome) ?? []), setTexto)
  useEffect(() => { if (falar && !souConvidado()) ditado.falar('') }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const c = pcs.find((x) => x.id === pc) ?? pcs[0]
  if (!c) return <><Topo titulo="Novo terminal" /><main><Vazio icone="computador">Nenhum computador ligado com a Fay aberta.</Vazio></main></>
  const limpo = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), lista = c.dados!.projetos.filter((p) => (pasta && !busca ? p.pasta === pasta : limpo(p.nome).includes(limpo(busca)))).sort((a, b) => Number(fixos.includes(b.nome)) - Number(fixos.includes(a.nome)))
  const criar = async (p: string) => { const anexos = await subir(c.id, arquivos), t = await pedir<Terminal>(c.id, 'abrir', { pasta: p, tipo, pedido: texto, anexos }, 60000); meus.add(t.id); usei({ pc: c.id, t: t.id }); trocar({ q: 'terminal', pc: c.id, t: t.id }) }
  return <><Topo titulo="Novo terminal" /><main>
    {pcs.length > 1 && <div className="abas" role="radiogroup" aria-label="Computador">{pcs.map((x) => <button type="button" key={x.id} role="radio" aria-checked={x.id === c.id} onClick={() => setPc(x.id)}><Icone n="computador" />{x.nome}</button>)}</div>}
    {c.dados!.agentes.length > 1 && <div className="abas" role="radiogroup" aria-label="Agente">{c.dados!.agentes.map((a) => <button type="button" key={a.id} role="radio" aria-checked={a.id === tipo} onClick={() => setTipo(a.id)}>{a.nome}</button>)}</div>}
    {!s.demo && !souConvidado() && <Acao icone="retomar" aoTocar={() => abrir({ q: 'retomar' })}>Retomar conversa</Acao>}
    <label>Pedido, se já souber<textarea className="campo" rows={4} value={texto} placeholder={ditado.ouvindo ? 'Ouvindo' : ''} onChange={(e) => setTexto(e.target.value)} /></label>
    <Anexos arquivos={arquivos} por={setArquivos} />
    <div className="dois">{!s.demo && <label className="bt"><Icone n="mais" />Foto ou arquivo<input className="escondido" type="file" multiple aria-label="Escolher foto ou arquivo" onChange={(e) => setArquivos([...arquivos, ...(e.target.files ?? [])].slice(0, 10))} /></label>}{!souConvidado() && <Acao icone={ditado.ouvindo ? 'parar' : 'microfone'} aoTocar={() => { ditado.falar(texto) }}>{ditado.ouvindo ? 'Parar' : 'Falar o pedido'}</Acao>}</div>
    <label>Projeto<input className="campo" type="search" value={busca} placeholder="Buscar" onChange={(e) => setBusca(e.target.value)} /></label>
    {lista.slice(0, 40).map((p) => <Acao key={p.pasta} icone="pasta" aoTocar={() => criar(p.pasta)}>{p.nome}</Acao>)}{!lista.length && <p className="fraco">Nenhum projeto com esse nome.</p>}
  </main></>
}
export const prefereOuvir = (id: string) => prefs().falar === 'tudo' || (prefs().falar === 'meus' && meus.has(id))
