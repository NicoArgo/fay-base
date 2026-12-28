// Julgar as frases da base da voz, no celular: uma por vez, ela toca sozinha, e o dedo decide. Para a direita gostou, para a
// esquerda não; depois aparecem as marcas do porquê. As marcas e os tipos vêm do computador (`nucleo/juizo.mjs`), iguais aos da janela.
import { useEffect, useRef, useState } from 'react'
import { Icone } from '../../web/src/icones'
import { falhou, pedir, useCentral, visiveis } from './central'
import { Acao, Anel, Topo, Vazio, vibrar } from './Pecas'
import { aoFalar, calar, tocarSom } from './voz'

type Par = [string, string]
type Nota = 'boa' | 'ruim' | null
type Frase = { arquivo: string; texto: string; nota: Nota; motivos: string[]; gostos: string[]; palavra: string; comentario: string; tipos: string[] }
type Base = { meta: number | null; frases: Frase[]; opcoes: { motivos: Par[]; antigos: Par[]; gostos: Par[] } }
type Estado = 'falta' | 'ruins' | 'boas'
const TIPOS: Par[] = [['', 'Todas'], ['pergunta', 'Perguntas'], ['performatica', 'Performáticas'], ['curta', 'Curtas'], ['nome', 'Com nome']]
const ESTADOS: [Estado, string][] = [['falta', 'Sem julgar'], ['ruins', 'Não gostei'], ['boas', 'Gostei']]
/** Quanto o dedo anda para valer; menos que isso, o cartão volta. É um terço da largura de um celular estreito. */
const LIMIAR = 110
const troca = (l: string[], m: string) => (l.includes(m) ? l.filter((y) => y !== m) : [...l, m])

export function Julgar() {
  const s = useCentral(), pc = visiveis(s).find((c) => c.estado === 'ligado' && c.nucleo)?.id
  const [b, setB] = useState<Base | null>(null), [tipo, setTipo] = useState(''), [estado, setEstado] = useState<Estado>('falta'), [filtrando, setFiltrando] = useState(false), [volta, setVolta] = useState(0)
  const [fila, setFila] = useState<string[]>([]), [i, setI] = useState(0), [dx, setDx] = useState(0), [falando, setFalando] = useState(false)
  const ini = useRef<[number, number, number] | null>(null), sons = useRef(new Map<string, Promise<string>>())
  useEffect(() => { if (pc) pedir<Base>(pc, 'frases').then(setB).catch(falhou) }, [pc])
  useEffect(() => aoFalar(setFalando), [])
  useEffect(() => calar, [])
  // A fila só se refaz quando o filtro muda: a frase julgada fica na tela para receber o porquê.
  useEffect(() => { if (b) { setFila(b.frases.filter((f) => (estado === 'falta' ? !f.nota : estado === 'ruins' ? f.nota === 'ruim' : f.nota === 'boa') && (!tipo || f.tipos.includes(tipo))).map((f) => f.arquivo)); setI(0) } }, [tipo, estado, volta, !b])
  const f = b?.frases.find((x) => x.arquivo === fila[i]) ?? null
  /** O som já pedido fica guardado, e o da frase seguinte é pedido antes: ao passar, ela toca na hora. */
  const somDe = (a: string) => {
    const m = sons.current
    if (!m.has(a)) { if (m.size > 6) m.delete(m.keys().next().value!); const p = pedir<{ som: string }>(pc!, 'ouvirFrase', { arquivo: a }, 30000).then((r) => r.som); p.catch(() => m.delete(a)); m.set(a, p) }
    return m.get(a)!
  }
  const ouvir = (a: string) => somDe(a).then(tocarSom).catch(falhou)
  useEffect(() => { if (!f || !pc) return; void ouvir(f.arquivo); const depois = fila[i + 1]; if (depois) somDe(depois).catch(() => {}) }, [f?.arquivo])

  const julgar = async (x: Frase, nota: Nota, j: Partial<Pick<Frase, 'motivos' | 'gostos' | 'palavra' | 'comentario'>> = {}) => {
    const r = await pedir<Frase>(pc!, 'julgarFrase', { arquivo: x.arquivo, nota, motivos: j.motivos ?? x.motivos, gostos: j.gostos ?? x.gostos, palavra: j.palavra ?? x.palavra, comentario: j.comentario ?? x.comentario })
    setB((v) => v && { ...v, frases: v.frases.map((y) => (y.arquivo === r.arquivo ? r : y)) })
  }
  /** O botão desfaz no segundo toque; o deslize só marca. */
  const decidir = (x: Frase, nota: Nota, desfaz: boolean) => { vibrar(nota === 'boa' ? 20 : 40); return julgar(x, desfaz && x.nota === nota ? null : nota).catch(falhou) }
  const ir = (d: number) => { if (i + d < 0) return; calar(); setDx(0); setI(i + d) }
  const soltar = (vale: boolean) => { const p = ini.current, x = dx; ini.current = null; setDx(0); if (f && vale && p?.[2] && Math.abs(x) >= LIMIAR) void decidir(f, x > 0 ? 'boa' : 'ruim', false) }

  const nomeDoTipo = TIPOS.find(([k]) => k === tipo)![1].toLowerCase(), nomeDoEstado = ESTADOS.find(([k]) => k === estado)![1].toLowerCase()
  const topo = <Topo titulo="Julgar a voz" sobre={b ? `${f ? `${i + 1} de ${fila.length}, ` : ''}${nomeDoTipo}, ${nomeDoEstado}` : undefined}><button type="button" className="ic" aria-label="Filtrar" aria-pressed={filtrando} onClick={() => setFiltrando(!filtrando)}><Icone n="ajustes" /></button></Topo>
  if (!pc) return <><Topo titulo="Julgar a voz" /><main><Vazio icone="computador">Nenhum computador ligado com a Fay aberta.</Vazio></main></>
  if (!b) return <><Topo titulo="Julgar a voz" /><main><Vazio icone="iniciando">Procurando as frases.</Vazio></main></>
  const filtros = filtrando && <>
    <div className="abas" role="radiogroup" aria-label="Tipo de frase">{TIPOS.map(([k, n]) => <button type="button" key={k} role="radio" aria-checked={tipo === k} onClick={() => setTipo(k)}>{n}</button>)}</div>
    <div className="abas" role="radiogroup" aria-label="Quais frases">{ESTADOS.map(([k, n]) => <button type="button" key={k} role="radio" aria-checked={estado === k} onClick={() => setEstado(k)}>{n}</button>)}</div>
  </>
  if (!f) return <>{topo}<main>{filtros}
    <Vazio icone="som">{!b.frases.length ? 'Ainda não há frase gravada nesta rodada.' : !fila.length ? 'Nenhuma frase com esse filtro.' : `Acabaram as ${fila.length} deste filtro.`}</Vazio>
    {fila.length > 0 && <div className="dois"><Acao icone="anterior" aoTocar={() => ir(-1)}>Anterior</Acao><Acao icone="retomar" aoTocar={() => setVolta(volta + 1)}>Ver o que falta</Acao></div>}
  </main></>

  const boa = f.nota === 'boa', vai = dx > 40 ? 'boa' : dx < -40 ? 'ruim' : f.nota
  const marcas = boa ? b.opcoes.gostos : [...b.opcoes.motivos, ...b.opcoes.antigos.filter(([k]) => f.motivos.includes(k))]
  return <>{topo}<main className="julgar-voz">{filtros}
    <div key={f.arquivo} className={'carta-voz' + (vai ? ' ' + vai : '')} data-toca={falando || undefined} style={{ translate: `${dx}px 0`, opacity: 1 - Math.min(0.5, Math.abs(dx) / 400), transition: dx ? 'none' : undefined }}
      onPointerDown={(e) => { if (e.isPrimary) ini.current = [e.clientX, e.clientY, 0] }}
      onPointerMove={(e) => { const p = ini.current; if (!p) return; const x = e.clientX - p[0]; if (!p[2]) { if (Math.abs(e.clientY - p[1]) > 12) { ini.current = null; return } if (Math.abs(x) < 12) return; p[2] = 1; e.currentTarget.setPointerCapture(e.pointerId) } setDx(x) }}
      onPointerUp={() => soltar(true)} onPointerCancel={() => soltar(false)}>
      <div className="anel-da-carta"><Anel modo={falando ? 'fala' : 'pausa'} /></div>
      <p>{f.texto}</p>
      <b className="selo-voz">{vai ? <><Icone n={vai === 'boa' ? 'aprovar' : 'rejeitar'} />{vai === 'boa' ? 'Gostei' : 'Não gostei'}</> : 'Deslize: direita gostei, esquerda não gostei'}</b>
    </div>
    <div className="dois"><Acao icone="anterior" disabled={!i} aoTocar={() => ir(-1)}>Anterior</Acao><Acao icone="proximo" forte={!!f.nota} aoTocar={() => ir(1)}>{f.nota ? 'Próxima' : 'Pular'}</Acao></div>
    {f.nota && <>
      <h2>{boa ? 'Por que ficou boa' : 'O que tem de errado'}</h2>
      <div className="marcas-voz" role="group" aria-label={boa ? 'Por que ficou boa' : 'O que tem de errado'}>{marcas.map(([k, n]) => <Acao key={k} icone={boa ? 'aprovar' : 'rejeitar'} aria-pressed={(boa ? f.gostos : f.motivos).includes(k)} aoTocar={() => julgar(f, f.nota, boa ? { gostos: troca(f.gostos, k) } : { motivos: troca(f.motivos, k) })}>{n}</Acao>)}</div>
      {f.motivos.includes('palavra') && <input key={'p' + f.arquivo} className="campo" maxLength={60} enterKeyHint="done" aria-label="Qual palavra saiu errada" placeholder="Qual palavra saiu errada" defaultValue={f.palavra}
        onBlur={(e) => { if (e.target.value.trim() !== f.palavra) julgar(f, 'ruim', { palavra: e.target.value }).catch(falhou) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />}
      <input key={'c' + f.arquivo} className="campo" maxLength={200} enterKeyHint="done" aria-label="Comentário" placeholder="Com as suas palavras, se quiser" defaultValue={f.comentario}
        onBlur={(e) => { if (e.target.value.trim() !== f.comentario) julgar(f, f.nota, { comentario: e.target.value }).catch(falhou) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
    </>}
  </main>
  <div className="pe tres pe-voz">
    <Acao icone="rejeitar" aria-pressed={f.nota === 'ruim'} aoTocar={() => decidir(f, 'ruim', true)}>Não gostei</Acao>
    <Acao icone="continuar" aoTocar={() => ouvir(f.arquivo)}>Ouvir</Acao>
    <Acao icone="aprovar" aria-pressed={boa} aoTocar={() => decidir(f, 'boa', true)}>Gostei</Acao>
  </div></>
}
