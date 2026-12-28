import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { AnelVivo } from './AnelVivo'
import { Aprendido } from './Aprendido'
import { Cultura, type CulturaDados } from './Cultura'
import type { ModoDoDesenho } from './desenho-anel'
import { falta, progressoDe, type Treino } from './frases-treino'
import { Esquecida, useEsquecer } from './Esquecer'
import { Icone, type NomeDeIcone } from './icones'
import type { Dados } from './Memoria'
import { haQuanto, pedir, type Aprendizado, type Passos, type TerminalDados } from './nucleo'
import { Acao, Barra, Esqueleto } from './Pecas'

type Dentro = { passos: Passos; personalidade: string; regras: string[]; memoria: Record<string, number>; lidoAte: number | null; voz: { ouve: boolean; propria: boolean; leve?: boolean; ouvindo: boolean } }
export type Parte = 'personalidade' | 'aprendizado' | 'cultura' | 'gosto' | 'memoria' | 'ouvido' | 'raciocinio' | 'voz'
const PARTES: [Parte, string, NomeDeIcone, string][] = [
  ['personalidade', 'Personalidade', 'humor', 'Quem eu sou na linha que falo, e o humor que funcionou com você.'],
  ['aprendizado', 'Aprendizado', 'aprendizado', 'O que anotei do seu jeito, lendo as nossas conversas uma vez por dia.'],
  ['cultura', 'Cultura', 'cultura', 'As referências brasileiras que eu conheço e posso usar com você. Só vale o que você aprovou.'],
  ['gosto', 'Seu gosto', 'gosto', 'O que você aprovou e rejeitou no quadro, e as regras que saíram disso.'],
  ['memoria', 'Memória', 'memoria', 'O que eu consigo buscar no passado. Fica só nos seus computadores.'],
  ['ouvido', 'Ouvido', 'microfone', 'Transforma a sua voz em texto, neste computador.'],
  ['raciocinio', 'Raciocínio', 'nucleo', 'É o Claude. Vem pronto e não é treinado aqui: o que muda é o que ele lê antes de responder.'],
  ['voz', 'Voz', 'som', 'Lê em voz alta a última linha de cada resposta. É a única parte que se treina aqui.'],
]
/** A natureza de cada parte, em quatro sinais com palavra (dono, 23/12/2026: "mais ícones explicando o que cada parte significa"), e a
    ficha técnica, que só aparece com a chave ligada: em 22/12 ele deixou o técnico de fora "por ruído", e a vista calma continua existindo.
    Cada linha foi conferida no código que cita; mudou lá, muda aqui. */
type Sinal = [NomeDeIcone, string]
const PLACA: Sinal = ['placa', 'Roda na placa de vídeo'], CPU: Sinal = ['processador', 'Roda no processador'], TEXTO: Sinal = ['documento', 'É texto, não é modelo'], ANTHROPIC: Sinal = ['fora', 'Roda nos servidores da Anthropic']
const DAQUI: Sinal = ['casa', 'Fica neste computador'], DOIS: Sinal = ['computador', 'Vai aos seus dois computadores'], SAI: Sinal = ['fora', 'Sai para a internet']
const PRONTO: Sinal = ['pronto', 'Vem pronto'], TREINADA: Sinal = ['treino', 'Treinada aqui'], ESCRITA: Sinal = ['editar', 'Escrita por você e por mim']
const AJUSTA: Sinal = ['ajustes', 'Você ajusta aqui'], AINDA: Sinal = ['trava', 'Ainda não se ajusta aqui']
const NATUREZA: Record<Parte, Sinal[]> = {
  personalidade: [TEXTO, DOIS, ESCRITA, AINDA], aprendizado: [ANTHROPIC, DOIS, ESCRITA, AJUSTA], cultura: [TEXTO, DOIS, ESCRITA, AJUSTA], gosto: [TEXTO, DOIS, ESCRITA, AINDA],
  memoria: [CPU, DAQUI, ESCRITA, AINDA], ouvido: [PLACA, CPU, DAQUI, PRONTO, AJUSTA], raciocinio: [ANTHROPIC, SAI, PRONTO, AINDA], voz: [CPU, PLACA, DAQUI, TREINADA, AJUSTA],
}
const TECNICA: Record<Parte, [string, string][]> = {
  personalidade: [['Texto', 'PERSONA, ou DORA com a voz dela, em nucleo/fala.mjs'], ['Humor', '~/.config/fay/momentos.json, até 300 reações'], ['Como chega', 'Colada à instrução de cada terminal do Claude, ao abrir'], ['Linha falada', 'Uma ou duas frases, até 200 caracteres']],
  aprendizado: [['Quem propõe', 'Claude Sonnet, sem ferramenta, uma vez por dia'], ['Quem decide', 'O código: só entra com frase sua, vista em dois dias'], ['Arquivo', '~/.config/fay/perfil.json'], ['Código', 'nucleo/aprendiz.mjs']],
  cultura: [['Arquivo', '~/.config/fay/cultura.json'], ['Rodízio', '12 fichas por dia de fábrica, teto de 30'], ['Como chega', 'Só as aprovadas, na instrução de cada terminal'], ['Código', 'nucleo/cultura.mjs']],
  gosto: [['Regras', 'A pasta jeito/ da central, um arquivo por assunto'], ['Ferramentas', 'ler_gosto e antes_de_fazer, que o Claude chama'], ['Código', 'nucleo/jeito.mjs e nucleo/quadro.mjs']],
  memoria: [['Banco', 'SQLite com busca de texto (FTS5)'], ['Arquivo', '~/.config/fay/indice.db'], ['Processo', 'nucleo/indice.mjs, à parte, para não travar os terminais'], ['Ferramenta', 'buscar_no_passado, que o Claude chama']],
  ouvido: [['O bom', 'faster-whisper large-v3-turbo, na placa, com mais de 1,8 GB livres'], ['O leve', 'faster-whisper small, no processador'], ['Idioma', 'Português, com corte de silêncio antes de transcrever'], ['Processo', 'voz/servico.py, o mesmo da Dora e da voz leve']],
  raciocinio: [['Programa', 'Claude Code, um processo por terminal'], ['Modo conversa', 'Claude Sonnet, esforço baixo'], ['Subagentes', 'Haiku lista, Sonnet busca, Opus faz o resto; Fable só com o seu sim'], ['O que muda aqui', 'Só o que ele lê antes de responder']],
  voz: [['Leve', 'Piper (VITS), 63 MB, 22.050 Hz, no processador'], ['Original', 'OmniVoice, na placa, uns 2,3 GB de vídeo, num processo à parte'], ['Dora', 'Kokoro, no mesmo processo do ouvido'], ['Ritmo da leve', 'Esticada em 1,2, com 0,2 s de pausa na vírgula'], ['Treino', 'Lote de 8, ponto salvo a cada 10 voltas; tools/treinar-voz.py']],
}
const LE: Parte[] = ['personalidade', 'aprendizado', 'cultura', 'gosto', 'memoria']
const TIPOS: [string, string][] = [['documento', 'Documentos'], ['commit', 'Commits'], ['conversa', 'Conversas'], ['memória', 'Memórias do Claude']]
const num = (n: number) => n.toLocaleString('pt-BR')
const conta = (n: number, um: string, varios: string) => `${num(n)} ${n === 1 ? um : varios}`
const seg = (ms: number) => (ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s'
/** Abaixo disto a fala não foi feita na hora: já estava guardada no disco. */
const GUARDADA = 60

/** Em que pé está o treino, dito sem termo técnico. Sem leitura, diz que não sabe em vez de mostrar zero. */
export function situacaoDoTreino(t: Treino): string {
  const onde = t.volta && t.voltas ? `Volta ${num(t.volta)} de ${num(t.voltas)}.` : '', resta = falta(t), min = Math.max(1, Math.round(t.espera / 60))
  switch (t.fase) {
    case 'outro': return 'Está com o outro computador. O andamento aparece na FAY de lá.'
    case 'pronto': return 'Terminou.'
    case 'base': return 'Ainda gravando as frases de onde ela aprende.'
    case 'treinando': return [onde || 'Começando.', resta && `Faltam umas ${resta} de placa.`].filter(Boolean).join(' ')
    case 'espera': return [onde, t.motivo === 'placa' ? 'Esperando a placa de vídeo livrar.' : `Em pausa: continua com você ${min} min longe.`].filter(Boolean).join(' ')
    case 'parou': return [onde, t.motivo === 'voltou' ? 'Parou porque você voltou, e continua sozinho.' : 'Tropeçou, e tenta de novo sozinho.'].filter(Boolean).join(' ')
    default: return [onde, 'Desligado agora.'].filter(Boolean).join(' ')
  }
}

export function PorDentro({ d, ts, treino, ajustes, aoEsquecer, aoBuscar, aoErro }: { ajustes?: Partial<Record<Parte, ReactNode>>; d: Dados | null; ts: TerminalDados[]; treino: Treino | null; aoEsquecer: (id: string) => Promise<void>; aoBuscar: () => void; aoErro: (e: Error) => void }) {
  const [parte, setParte] = useState<Parte>('raciocinio')
  const [x, setX] = useState<Dentro | null>(null), [passos, setPassos] = useState<Passos | null>(null), [ap, setAp] = useState<Aprendizado | null>(null)
  const [demo, setDemo] = useState<Parte | null>(null), relogios = useRef<number[]>([]), [cu, setCu] = useState<CulturaDados | null>(null)
  useEffect(() => {
    pedir<Dentro>('porDentro').then((r) => { setX(r); setPassos(r.passos) }).catch(aoErro)
    pedir<Aprendizado>('aprendizado').then(setAp).catch(() => {}) // a parte dela diz o erro
    pedir<CulturaDados>('cultura').then(setCu).catch(() => {})
    return window.fay.aoEvento((m) => { if (m.ev === 'passos') setPassos(m.passos); if (m.ev === 'aprendizado') setAp(m.a) })
  }, [])
  const parar = () => { relogios.current.forEach(clearTimeout); relogios.current = []; setDemo(null) }
  useEffect(() => () => relogios.current.forEach(clearTimeout), [])
  /** O caminho de uma fala, devagar, para ver a ordem. Clicar em qualquer parte interrompe. */
  const mostrar = () => {
    parar()
    const vez = (p: Parte | null, em: number) => relogios.current.push(window.setTimeout(() => { setDemo(p); if (p) setParte(p) }, em))
    vez('ouvido', 0); vez('raciocinio', 2000); vez('voz', 4500); vez(null, 7000)
  }

  const trabalhando = ts.filter((t) => t.estado === 'trabalhando'), abertos = ts.filter((t) => t.estado !== 'dormindo')
  const aceso = (p: Parte) => demo ? demo === p || (demo === 'raciocinio' && LE.includes(p))
    : p === 'ouvido' ? !!passos?.ouvir.agora : p === 'voz' ? !!passos?.falar.agora : p === 'raciocinio' && (!!passos?.pensar.agora || trabalhando.length > 0)
  const modo: ModoDoDesenho = aceso('ouvido') ? 'ouve' : aceso('voz') ? 'fala' : aceso('raciocinio') ? 'pensa' : 'pausa'
  const total = x ? Object.values(x.memoria).reduce((a, b) => a + b, 0) : 0, emUso = ap?.itens.filter((i) => i.vale).length ?? 0
  const funcionou = d?.humor.filter((m) => m.reacao === 'funcionou').length ?? 0
  const curto: Record<Parte, string> = {
    personalidade: d ? conta(funcionou, 'piada aprovada', 'piadas aprovadas') : '', aprendizado: !ap ? '' : !ap.ligado ? 'Desligado' : conta(emUso, 'lição em uso', 'lições em uso'),
    cultura: !cu ? '' : cu.itens.some((i) => i.estado === 'fila') ? conta(cu.itens.filter((i) => i.estado === 'fila').length, 'na fila', 'na fila') : conta(cu.itens.length, 'referência', 'referências'),
    gosto: d ? conta(d.gosto.length, 'resposta sua', 'respostas suas') : '', memoria: x ? conta(total, 'trecho', 'trechos') : '',
    ouvido: passos?.ouvir.agora ? 'Ouvindo' : passos?.ouvir.ms ? seg(passos.ouvir.ms) + ' na última' : 'Em silêncio',
    raciocinio: trabalhando.length ? conta(trabalhando.length, 'terminal trabalhando', 'terminais trabalhando') : 'Claude',
    voz: passos?.falar.agora ? 'Preparando a fala' : treino?.fase === 'treinando' && treino.volta && treino.voltas ? `Treinando: ${Math.floor(progressoDe(treino) * 100)}%` : passos?.falar.ms ? (passos.falar.ms < GUARDADA ? 'Na hora' : seg(passos.falar.ms) + ' na última') : 'Calada',
  }
  const no = (p: Parte) => { const [, nome, icone] = PARTES.find(([id]) => id === p)!; return (
    <button key={p} className={'orgao' + (aceso(p) ? ' aceso' : '')} data-parte={p} aria-pressed={parte === p} onClick={() => { parar(); setParte(p) }}>
      {p === 'raciocinio' ? <AnelVivo modo={modo} /> : <Icone n={icone} />}<b>{nome}</b><small>{curto[p] || '\u00a0'}</small></button>) }

  // Os fios saem da medida das peças e param na borda do anel, que ocupa 0,29 do lado do desenho: o fundo dele deixa ver atrás.
  const mapa = useRef<HTMLDivElement>(null), [fios, setFios] = useState<{ de: Parte; para: Parte; d: string }[]>([])
  useLayoutEffect(() => {
    const m = mapa.current!
    const medir = () => {
      const o = m.getBoundingClientRect(), c = (p: Parte) => { const r = (m.querySelector(`[data-parte="${p}"]${p === 'raciocinio' ? ' .anel-vivo' : ''}`) as Element).getBoundingClientRect(); return { x: r.x - o.x + r.width / 2, y: r.y - o.y + r.height / 2, baixo: r.bottom - o.y, lado: Math.min(r.width, r.height) } }
      const r = c('raciocinio'), raio = r.lado * 0.29, desce = (Math.max(...LE.map((p) => c(p).baixo)) + r.y - r.lado / 2) / 2, ou = c('ouvido'), vo = c('voz')
      setFios([...LE.map((p) => { const a = c(p); return { de: p, para: 'raciocinio' as Parte, d: `M${a.x} ${a.y}V${desce}H${r.x}V${r.y - raio}` } }),
        { de: 'ouvido', para: 'raciocinio', d: `M${ou.x} ${ou.y}H${r.x - raio}` }, { de: 'raciocinio', para: 'voz', d: `M${r.x + raio} ${vo.y}H${vo.x}` }])
    }
    const o = new ResizeObserver(medir); o.observe(m); medir()
    return () => o.disconnect()
  }, [])
  const correndo = (f: { de: Parte; para: Parte }) => aceso(f.para) && (f.para === 'voz' || !!demo || f.de === 'ouvido' && !!passos?.pensar.agora)

  const esq = useEsquecer(aoEsquecer, aoErro)
  const [, nome, icone, sobre] = PARTES.find(([id]) => id === parte)!
  // Ligada de início (dono, 23/12/2026); desligada, fica guardado.
  const [tecnico, setTecnico] = useState(() => localStorage.getItem('fay.tecnico') !== 'nao')
  const mudarTecnico = (v: boolean) => { setTecnico(v); localStorage.setItem('fay.tecnico', v ? 'sim' : 'nao') }
  const medida = (p: keyof Passos, nada: string, diz: (ms: number) => string) => { const m = passos?.[p]; return <p>{m?.ms != null && m.quando ? `${diz(m.ms)}, ${haQuanto(m.quando)}.` : nada}</p> }
  const espera = <Esqueleto linhas={4} dizer="Lendo" />
  const corpo: Record<Parte, () => ReactNode> = {
    personalidade: () => <>
      <h3>O humor, pelas suas reações</h3>
      {!d ? espera : d.humor.length === 0 ? <p className="vazio">Quando você reagir a uma piada minha, "boa" ou "essa foi ruim", fica aqui, e os próximos terminais já abrem sabendo.</p>
        : <div className="achados">{d.humor.map((m) => esq.indo(m.id) ? <Esquecida key={m.id} nome={m.tirada} aoDesfazer={() => esq.desfazer(m.id)} /> : <article key={m.id} className="achado"><small>{[m.reacao === 'funcionou' ? 'Funcionou' : 'Não colou', m.projeto, haQuanto(m.quando)].filter(Boolean).join(' · ')}</small><p><b>{m.tirada}</b> Você: {m.palavras}</p>
          <Acao icone="descartar" aoClicar={() => esq.esquecer(m.id)}>Esquecer</Acao></article>)}</div>}
      {x && <details className="inteiro"><summary><Icone n="documento" />O texto que me define, inteiro</summary><pre className="texto">{x.personalidade}</pre></details>}
    </>,
    aprendizado: () => <Aprendido />,
    cultura: () => <Cultura aoMudar={setCu} />,
    gosto: () => <>
      {!!x?.regras.length && <><h3>Regras por assunto</h3><p className="assuntos">{x.regras.map((r) => <span key={r}>{r}</span>)}</p></>}
      <h3>No quadro</h3>
      {!d ? espera : d.gosto.length === 0 ? <p className="vazio">O que você aprovar e rejeitar no quadro aparece aqui, e o Claude lê antes de propor.</p>
        : <div className="achados">{d.gosto.map((g, i) => <article key={i} className="achado"><small>{[g.veredito === 'aprovado' ? 'Aprovado' : g.veredito === 'rejeitado' ? 'Rejeitado' : 'Comentado', g.projeto, haQuanto(g.quando)].filter(Boolean).join(' · ')}</small><p><b>{g.titulo}</b>{g.comentario && ': ' + g.comentario}</p></article>)}</div>}
    </>,
    memoria: () => !x ? espera : <>
      <h3>{total ? conta(total, 'trecho', 'trechos') : 'Montando o índice pela primeira vez'}</h3>
      {total > 0 && TIPOS.map(([t, n]) => <Barra key={t} nome={n} valor={Math.round((x.memoria[t] ?? 0) / total * 100)} diz={num(x.memoria[t] ?? 0)} agente="fay" />)}
      <p>{x.lidoAte ? `Última leitura ${haQuanto(x.lidoAte)}.` : 'Ainda não reli desde que o núcleo abriu.'}</p>
      <div className="acoes"><button className="botao" onClick={aoBuscar}><Icone n="buscar" />Buscar no passado</button></div>
    </>,
    ouvido: () => <>
      <h3>Agora</h3>
      {x && !x.voz.ouve ? <p>A voz ainda não está instalada neste computador.</p> : medida('ouvir', 'Nenhuma fala ouvida desde que o núcleo abriu.', (ms) => `A última frase virou texto em ${seg(ms)}`)}
      <h3>Dois modelos, conforme a placa de vídeo</h3>
      <dl className="ficha-parte">
        <dt>O bom{passos?.ouvir.como === 'bom' && <small>usado na última</small>}</dt><dd>Quando a placa tem espaço. Erra menos.</dd>
        <dt>O leve{passos?.ouvir.como === 'leve' && <small>usado na última</small>}</dt><dd>Quando um jogo ou o treino ocupa a placa. Demora mais e troca mais palavras.</dd>
      </dl>
    </>,
    raciocinio: () => <>
      <h3>Quem pensa em cada lugar</h3>
      <dl className="ficha-parte">
        {abertos.map((t) => <div key={t.id} className="linha-parte"><dt>{t.projeto.nome}</dt><dd>{t.modelo || (t.agente ?? (t.tipo === 'shell' ? 'Terminal comum' : 'Claude, ainda sem dizer o modelo'))}{t.estado === 'trabalhando' && ', trabalhando'}</dd></div>)}
        <div className="linha-parte"><dt>Modo conversa</dt><dd>Sonnet, que começa a responder mais rápido</dd></div>
      </dl>
      {medida('pensar', 'Nenhuma conversa por voz desde que o núcleo abriu.', (ms) => `Na conversa, comecei a responder em ${seg(ms)}`)}
      <h3>O que ele lê</h3>
      <dl className="ficha-parte">{([['personalidade', 'Sempre, ao abrir o terminal'], ['aprendizado', 'Sempre, ao abrir o terminal'], ['cultura', 'Algumas por dia, ao abrir o terminal'], ['gosto', 'Quando vai mexer em tela'], ['memoria', 'Quando precisa buscar']] as const).map(([p, q]) => <div key={p} className="linha-parte"><dt><button className="elo" onClick={() => { parar(); setParte(p) }}>{PARTES.find(([id]) => id === p)![1]}</button></dt><dd>{q}</dd></div>)}</dl>
    </>,
    voz: () => <>
      <h3>Agora</h3>
      {medida('falar', 'Ainda não falei desde que o núcleo abriu.', (ms) => (ms < GUARDADA ? 'A última fala já estava guardada' : `A última fala ficou pronta em ${seg(ms)}`))}
      <dl className="ficha-parte">
        <dt>Voz sete leve{passos?.falar.como === 'fay_leve' && <small>usada na última</small>}</dt><dd>{x && !x.voz.leve ? 'Não está neste computador: fala a original.' : 'A de fábrica. Não usa a placa de vídeo.'}</dd>
        <dt>Dora{passos?.falar.como === 'pf_dora' && <small>usada na última</small>}</dt><dd>A reserva, quando falta espaço na placa ou ela é do treino.</dd>
      </dl>
      <h3>{x?.voz.leve ? 'O treino da voz sete leve' : 'Em treino: a voz sete leve'}</h3>
      <p>A mesma voz num modelo menor, que não precisa da placa e responde mais cedo.</p>
      {!treino ? espera : !treino.instalado ? <p>O treino não está instalado neste computador.</p> : <>
        <p className="treino-agora">{situacaoDoTreino(treino)}</p>
        {!!treino.volta && !!treino.voltas && treino.fase !== 'outro' && <Barra nome="Treino da voz" valor={Math.floor(progressoDe(treino) * 100)} agente="fay" />}
        <ol className="etapas-voz">{['Gravar as frases', 'Treinar', 'Entra no lugar da atual'].map((e, i) => { const vai = treino.fase === 'pronto' ? (x?.voz.leve ? 3 : 2) : treino.fase === 'base' ? 0 : 1; return <li key={e} data-ponto={i < vai ? 'feito' : i === vai ? 'agora' : 'depois'}><Icone n={i < vai ? 'aprovar' : i === vai ? 'irPara' : 'pronto'} />{e}</li> })}</ol>
      </>}
    </>,
  }
  return (
    <div className="por-dentro">
      <div className="mapa" ref={mapa}>
        <svg className="fios-do-mapa" aria-hidden="true">{fios.map((f) => <path key={f.de + f.para} d={f.d} className={correndo(f) ? 'aceso' : undefined} />)}</svg>
        <div className="mapa-le">{LE.map(no)}</div>
        <div className="mapa-fala">{no('ouvido')}{no('raciocinio')}{no('voz')}</div>
        <button className="botao ver-fala" disabled={!!demo} onClick={mostrar}><Icone n="continuar" />Ver o caminho de uma fala</button>
        <label className="chave chave-tecnica"><input type="checkbox" checked={tecnico} onChange={(e) => mudarTecnico(e.target.checked)} /> Técnico</label>
      </div>
      <section className="detalhe" key={parte} aria-label={nome} data-parte-aberta={parte}>
        <h3 className="detalhe-nome"><Icone n={icone} />{nome}</h3><p>{sobre}</p>
        <ul className="natureza" aria-label="A natureza desta parte">{NATUREZA[parte].map(([i, t]) => <li key={t}><Icone n={i} />{t}</li>)}</ul>
        {corpo[parte]()}
        {ajustes?.[parte]}
        {tecnico && <div className="tecnica"><h3><Icone n="nucleo" />Ficha técnica</h3><dl className="ficha-parte">{TECNICA[parte].map(([a, b]) => <div key={a} className="linha-parte"><dt>{a}</dt><dd>{b}</dd></div>)}</dl></div>}
      </section>
    </div>
  )
}
