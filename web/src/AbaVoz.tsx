import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Icone } from './icones'
import { Abas, Acao, Esqueleto, Falha } from './Pecas'
import { pedir } from './nucleo'
import type { Preferencias } from './preferencias'
import { analisar, calar } from './Voz'
import { anel } from './anel'
import { AnelVivo } from './AnelVivo'
import { AjustesDaVoz } from './AjustesDaFay'
import type { Treino } from './frases-treino'
import { ehDora } from './comando'

type Par = [string, string]
type Frase = { arquivo: string; texto: string; nota: 'boa' | 'ruim' | null; motivos: string[]; gostos: string[]; palavra: string; comentario: string; tipos: string[] }
/** As marcas vêm do núcleo (`nucleo/juizo.mjs`): a janela e o celular mostram a mesma lista. */
type Base = { base: string; meta: number | null; fechada: boolean; frases: Frase[]; vozes: Record<string, boolean>; opcoes?: { motivos: Par[]; antigos: Par[]; gostos: Par[] } }
type Filtro = 'falta' | 'ruins' | 'boas' | 'todas'
type Juizo = { motivos?: string[]; gostos?: string[]; palavra?: string; comentario?: string }

/** As três da casa, da mais barata à mais cara. As de sotaque ficam logo abaixo, nos ajustes. */
const TRES: [string, string, string, string][] = [
  ['pf_dora', 'Dora', 'Outra voz e outro jeito: curta, seca e sem piada. Fala na hora e não usa a placa de vídeo.', 'A Dora não está instalada neste computador.'],
  ['fay_leve', 'Fay leve', 'A minha voz num modelo pequeno. Fala na hora e não usa a placa de vídeo.', 'Esta voz não veio com a cópia. Enquanto falta, quem fala por mim é a Dora.'],
]
const FILTROS: [Filtro, string][] = [['falta', 'Sem julgar'], ['ruins', 'Ruins'], ['boas', 'Boas'], ['todas', 'Todas']]
/** Um tipo por vez: a pergunta é onde ele mais reprova (11 de 27, em 23/12/2026), e julgar só elas rende mais. */
const TIPOS: Par[] = [['', 'Qualquer frase'], ['pergunta', 'Perguntas'], ['performatica', 'Performáticas'], ['curta', 'Curtas'], ['nome', 'Com nome']]
const AMOSTRA = 'Ei, essa sou eu falando.', AMOSTRA_DA_DORA = 'Dora. Tá ouvindo.'
const NOME = Object.fromEntries(TRES.map(([id, n]) => [id, n]))
const conta = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`

/** Um som por vez: o que ela estiver falando se cala, e o anterior para. */
let tocando: HTMLAudioElement | null = null
/** Com a frase na legenda, o anel segue este som como segue a fala dela: o da aba e o do canto. */
async function tocar(base64: string, aoFim: () => void, legenda = '') {
  calar(); tocando?.pause()
  const src = URL.createObjectURL(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'audio/wav' })), a = new Audio(src)
  // O aviso de pausa do som anterior chega depois de o seguinte começar: só quem ainda é o da vez apaga o anel.
  const fim = () => { URL.revokeObjectURL(src); if (tocando === a) { tocando = null; anel(null) } aoFim() }
  a.onended = fim; a.onerror = fim; a.onpause = fim
  // Na tela de prova, sem saída de som, o fim não chegou em 45 s para um som de 13 s, e o anel ficava falando: o relógio do próprio som fecha.
  a.onloadedmetadata = () => { if (Number.isFinite(a.duration)) setTimeout(() => { if (tocando === a) a.pause() }, a.duration * 1000 + 600) }
  tocando = a
  const an = await analisar(a); if (tocando === a) anel({ modo: 'fala', quem: 'Fay', texto: legenda }, an)
  return a.play()
}

/** A aba Voz da janela Fay: com que voz ela fala, e o juízo dele sobre as frases de onde a leve aprende. Tudo pelo teclado: são mais de mil. */
export function AbaVoz({ p, mudar, treino }: { p: Preferencias; mudar: (p: Preferencias) => void; treino: Treino | null }) {
  const [b, setB] = useState<Base | null>(null), [erro, setErro] = useState(''), [disse, setDisse] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('falta'), [tipo, setTipo] = useState(''), [atual, setAtual] = useState<string | null>(null), [soando, setSoando] = useState<string | null>(null)
  const lista = useRef<HTMLDivElement>(null)
  const falhou = (e: Error) => setErro(e.message)
  // A base cresce enquanto ela grava: relê de 10 em 10 s, sem mexer no que ele está julgando.
  useEffect(() => { const ler = () => pedir<Base>('vozBase').then(setB).catch(falhou); ler(); const r = setInterval(ler, 10000); return () => { clearInterval(r); tocando?.pause() } }, [])

  // A lista só se refaz ao trocar de filtro: a frase julgada fica onde está até lá, senão ela sumiria debaixo do dedo.
  const [ordem, setOrdem] = useState<string[]>([])
  const feitas = b?.frases.length ?? 0
  useEffect(() => { if (b) setOrdem(b.frases.filter((f) => (filtro === 'falta' ? !f.nota : filtro === 'ruins' ? f.nota === 'ruim' : filtro === 'boas' ? f.nota === 'boa' : true) && (!tipo || f.tipos?.includes(tipo))).map((f) => f.arquivo)) }, [filtro, tipo, feitas, !b])
  const motivos = b?.opcoes?.motivos ?? [], gostos = b?.opcoes?.gostos ?? [], nomeDe = new Map([...motivos, ...(b?.opcoes?.antigos ?? [])]), gostoDe = new Map(gostos)
  const comentario = useRef<HTMLInputElement>(null)
  // A janela põe o foco ao abrir, e esta aba chega depois: sem isto a primeira tecla iria para a aba de cima.
  useEffect(() => { if (b) lista.current?.focus() }, [!b])
  const porNome = useMemo(() => new Map(b?.frases.map((f) => [f.arquivo, f])), [b])
  const visiveis = ordem.map((a) => porNome.get(a)).filter((f): f is Frase => !!f)
  const f = visiveis.find((x) => x.arquivo === atual) ?? visiveis[0] ?? null
  useEffect(() => { lista.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }) }, [f?.arquivo])

  const ouvir = async (x: Frase) => {
    setErro(''); setAtual(x.arquivo); setSoando(x.arquivo)
    try { const r = await pedir<{ som: string }>('vozFrase', { arquivo: x.arquivo }); await tocar(r.som, () => setSoando((s) => (s === x.arquivo ? null : s)), x.texto) } catch (e) { setSoando(null); falhou(e as Error) }
  }
  /** A mesma frase na voz que está escolhida agora, para comparar com a gravada. */
  const naVozDeAgora = async (x: Frase) => {
    setErro(''); setAtual(x.arquivo); setSoando(x.arquivo)
    try { const r = await pedir<{ som: string }>('dizer', { texto: x.texto, voz: p.voz, velocidade: p.velocidade }); await tocar(r.som, () => setSoando((s) => (s === x.arquivo ? null : s)), x.texto) } catch (e) { setSoando(null); falhou(e as Error) }
  }
  /** O que não vier fica como estava: marcar um motivo não apaga o comentário. */
  const julgar = async (x: Frase, nota: Frase['nota'], j: Juizo = {}) => {
    setErro('')
    const r = await pedir<Frase>('vozJulgar', { arquivo: x.arquivo, nota, motivos: j.motivos ?? x.motivos, gostos: j.gostos ?? x.gostos, palavra: j.palavra ?? x.palavra, comentario: j.comentario ?? x.comentario })
    setB((y) => y && { ...y, frases: y.frases.map((z) => (z.arquivo === r.arquivo ? r : z)) })
  }
  const ir = (passo: number, tocando = false) => {
    if (!f) return
    const x = visiveis[Math.max(0, Math.min(visiveis.length - 1, visiveis.indexOf(f) + passo))]
    setAtual(x.arquivo); if (tocando && x !== f) void ouvir(x)
  }
  const troca = (l: string[], m: string) => (l.includes(m) ? l.filter((y) => y !== m) : [...l, m])
  const motivo = (x: Frase, m: string) => { const novos = troca(x.nota === 'ruim' ? x.motivos : [], m); return julgar(x, 'ruim', { motivos: novos, palavra: novos.includes('palavra') ? x.palavra : '' }) }
  const gosto = (x: Frase, g: string) => julgar(x, 'boa', { gostos: troca(x.nota === 'boa' ? x.gostos : [], g) })
  /** Uma tecla por juízo: B é boa e já toca a seguinte, X é ruim; de 1 a 9, o defeito, e com Shift, por que ficou boa. Dentro de um campo, as letras são dele. */
  const tecla = (e: KeyboardEvent) => {
    if (!f || e.ctrlKey || e.altKey || e.metaKey || (e.target as HTMLElement).tagName === 'INPUT') return
    const k = e.key.toLowerCase(), n = Number(k)
    const feito = () => { e.preventDefault(); e.stopPropagation() }
    if (k === ' ' || k === 'enter') { feito(); void ouvir(f) }
    else if (k === 'arrowdown' || k === 'j') { feito(); ir(1) }
    else if (k === 'arrowup' || k === 'k') { feito(); ir(-1) }
    else if (k === 'b') { feito(); julgar(f, 'boa').then(() => ir(1, true)).catch(falhou) }
    else if (k === 'x') { feito(); julgar(f, 'ruim').catch(falhou) }
    else if (k === 'v') { feito(); void naVozDeAgora(f) }
    else if (k === 'c' && f.nota) { feito(); comentario.current?.focus() }
    else if (k === 'p' || k === 'r') { feito(); motivo(f, k === 'p' ? 'palavra' : 'corte').catch(falhou) }
    else if (e.shiftKey && /^Digit[1-9]$/.test(e.code) && gostos[+e.code[5] - 1]) { feito(); gosto(f, gostos[+e.code[5] - 1][0]).catch(falhou) }
    else if (!e.shiftKey && n >= 1 && n <= Math.min(9, motivos.length)) { feito(); motivo(f, motivos[n - 1][0]).catch(falhou) }
    else if (k === 'backspace' || k === '0') { feito(); julgar(f, null).catch(falhou) }
  }

  const escolher = async (id: string) => {
    setErro(''); setDisse('')
    mudar({ ...p, voz: id, vozConversa: id })
    const r = await pedir<{ som: string; como?: string }>('dizer', { texto: ehDora(id) ? AMOSTRA_DA_DORA : AMOSTRA, voz: id, velocidade: p.velocidade })
    // Sem lugar na placa a original cai na Dora: ele precisa saber quem falou, e não só ouvir a diferença.
    const troca = ehDora(id) !== ehDora(p.voz) ? `O jeito ${ehDora(id) ? 'da Dora' : 'da Fay'} vale nos próximos terminais. Os que já estão abertos mudam quando reabrirem.` : ''
    setDisse(r.como && r.como !== id ? `Agora quem falou foi a ${NOME[r.como] ?? 'reserva'}: a ${NOME[id]} não conseguiu, e volta sozinha quando der.` : troca)
    await tocar(r.som, () => {})
  }

  const boas = b?.frases.filter((x) => x.nota === 'boa').length ?? 0, ruins = b?.frases.filter((x) => x.nota === 'ruim').length ?? 0
  return (
    <div className="aba-voz">
      <Abas className="abas" role="radiogroup" aria-label="Com que voz eu falo">
        {TRES.map(([id, nome, , falta]) => <button key={id} role="radio" aria-checked={p.voz === id} disabled={!!b && !b.vozes[id]} title={b && !b.vozes[id] ? falta : undefined} onClick={() => { escolher(id).catch(falhou) }}><Icone n="som" />{nome}</button>)}
      </Abas>
      <p className="dica">{TRES.find(([id]) => id === p.voz)?.[2] ?? 'Está escolhida uma voz de sotaque, nos ajustes logo abaixo.'}{p.vozConversa !== p.voz ? ' No modo conversa a escolhida é outra, logo abaixo.' : ''}</p>
      {disse && <p className="dica" role="status">{disse}</p>}
      {erro && <Falha>{erro}</Falha>}
      {/* Recolhidos: em 1366 x 730 os ajustes abertos tiravam a lista de frases da tela, e julgar é o que mais se faz aqui. */}
      <details className="inteiro ajustes-recolhidos"><summary><Icone n="ajustes" />Como eu falo: quando, voz da conversa, sotaque e velocidade</summary><AjustesDaVoz p={p} mudar={mudar} treino={treino} aoErro={falhou} /></details>

      <div className="par aprender">
        <h3>De onde a voz leve aprende</h3>
        <Abas className="abas pequenas" role="radiogroup" aria-label="De que tipo">{TIPOS.map(([id, n]) => <button key={id} role="radio" aria-checked={tipo === id} onClick={() => setTipo(id)}>{n}</button>)}</Abas>
        <Abas className="abas pequenas" role="radiogroup" aria-label="Quais frases">{FILTROS.map(([id, n]) => <button key={id} role="radio" aria-checked={filtro === id} onClick={() => setFiltro(id)}>{n}</button>)}</Abas>
      </div>
      {b && <p className="dica" role="status">{conta(feitas, 'frase gravada', 'frases gravadas')}{b.meta ? ` de ${b.meta.toLocaleString('pt-BR')}` : ''}: {conta(boas, 'boa', 'boas')}, {conta(ruins, 'ruim', 'ruins')}, {conta(feitas - boas - ruins, 'sem julgar', 'sem julgar')}. {b.fechada ? 'O treino desta rodada já fechou a lista: o que você julgar agora vale para a próxima.' : 'A ruim fica fora do treino.'}</p>}
      <div className="lista falas-base" ref={lista} tabIndex={0} data-foco role="listbox" aria-label="Frases da base" onKeyDown={tecla}>
        {!b && !erro && <Esqueleto linhas={6} dizer="Lendo" />}
        {b && visiveis.length === 0 && <p className="vazio">{feitas === 0 ? 'Ainda não há frase gravada nesta rodada.' : tipo ? 'Nenhuma frase desse tipo aqui.' : filtro === 'falta' ? 'Você já julgou todas as que estão gravadas.' : filtro === 'ruins' ? 'Nenhuma marcada como ruim.' : filtro === 'boas' ? 'Nenhuma marcada como boa.' : ''}</p>}
        {visiveis.map((x) => <button key={x.arquivo} className="linha fala-base" role="option" aria-selected={x === f} aria-current={x === f} data-nota={x.nota ?? undefined} tabIndex={-1} onClick={() => { void ouvir(x) }}>
          <Icone n={soando === x.arquivo ? 'som' : x.nota === 'boa' ? 'aprovar' : x.nota === 'ruim' ? 'rejeitar' : 'continuar'} /><b>{x.texto}</b>
          <small key={x.nota ?? ''} className="troca">{x.nota === 'boa' ? ['boa', ...x.gostos.map((g) => (gostoDe.get(g) ?? g).toLowerCase())].join(' · ') : x.nota === 'ruim' ? ['ruim', ...x.motivos.map((m) => (nomeDe.get(m) ?? m).toLowerCase())].join(' · ') : ''}{x.comentario ? ' · comentada' : ''}</small>
        </button>)}
      </div>
      {f && <div className="julgar">
        <div className="julgar-cena"><AnelVivo modo={soando ? 'fala' : 'pausa'} /><p className="julgar-frase">{f.texto}</p>
        <div className="acoes">
          <Acao icone="continuar" aoErro={falhou} aoClicar={() => ouvir(f)}>Ouvir</Acao>
          <Acao icone="som" aoErro={falhou} aoClicar={() => naVozDeAgora(f)}>Na voz de agora</Acao>
          <Acao icone="aprovar" aria-pressed={f.nota === 'boa'} aoErro={falhou} aoClicar={() => julgar(f, f.nota === 'boa' ? null : 'boa')}>Boa</Acao>
          <Acao icone="rejeitar" aria-pressed={f.nota === 'ruim'} aoErro={falhou} aoClicar={() => julgar(f, f.nota === 'ruim' ? null : 'ruim')}>Ruim</Acao>
        </div></div>
        {!!b && !b.opcoes && <p className="dica">As marcas novas pedem o núcleo novo: falta atualizar.</p>}
        {f.nota === 'boa' && <div className="acoes julgar-marcas" role="group" aria-label="Por que ficou boa">{gostos.map(([id, n]) => <Acao key={id} icone="aprovar" aria-pressed={f.gostos.includes(id)} aoErro={falhou} aoClicar={() => gosto(f, id)}>{n}</Acao>)}</div>}
        {f.nota !== 'boa' && <div className="acoes julgar-marcas" role="group" aria-label="O que tem de errado">{motivos.map(([id, n]) => <Acao key={id} icone="rejeitar" aria-pressed={f.motivos.includes(id)} aoErro={falhou} aoClicar={() => motivo(f, id)}>{n}</Acao>)}</div>}
        {f.motivos.includes('palavra') && <input key={f.arquivo} className="campo" maxLength={60} aria-label="Qual palavra saiu errada" placeholder="Qual palavra saiu errada" defaultValue={f.palavra}
          onBlur={(e) => { if (e.target.value.trim() !== f.palavra) julgar(f, 'ruim', { palavra: e.target.value }).catch(falhou) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); lista.current?.focus() } }} />}
        {f.nota && <input key={'c' + f.arquivo} ref={comentario} className="campo" maxLength={200} aria-label="Comentário" placeholder={f.nota === 'boa' ? 'O que ficou bom, com as suas palavras' : 'O que ficou ruim, com as suas palavras'} defaultValue={f.comentario}
          onBlur={(e) => { if (e.target.value.trim() !== f.comentario) julgar(f, f.nota, { comentario: e.target.value }).catch(falhou) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); lista.current?.focus() } }} />}
        <details className="inteiro teclas-do-juizo"><summary><Icone n="teclado" />Teclas</summary><p className="dica">Espaço ouve, V ouve na voz de agora, B é boa e toca a seguinte, X é ruim, de 1 a 9 marca o defeito (P palavra, R ruído), Shift com número diz por que ficou boa, C comenta, seta troca de frase, Apagar desfaz.</p></details>
      </div>}
    </div>
  )
}
