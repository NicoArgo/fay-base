import { useEffect, useState } from 'react'
import { tam } from './Computador'
import { Icone } from './icones'
import { haQuanto, pedir, type Cartao } from './nucleo'
import { Abas, Acao, Segurar } from './Pecas'
import { cheio, daPaginaViva, pesados, resolvidos, velhos, DIAS_PARADO, type Pesos, type Viva } from './peso'

type NaJanela = { cpu: number | null; mb: number; vivas: Viva[]; fotos: number }
const CADA = 4000, MOSTRA = 8
const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 1 : 0 })
const disco = (b?: number) => (b === undefined ? 'medindo' : b ? tam(b / 1024) : '0 MB')
const pct = (n: number | null | undefined) => (n == null ? 'medindo' : num(n) + '%')

/** Mede com o painel aberto e a janela à vista; fechado, não custa nada. Uma falha some no pedido seguinte; três tiram os números. */
function useGasto() {
  const [pesos, setPesos] = useState<Pesos | null>(null), [janela, setJanela] = useState<NaJanela | null>(null), [erro, setErro] = useState('')
  useEffect(() => {
    let vale = true, falhas = 0, relogio: ReturnType<typeof setTimeout>
    const f = async () => {
      if (!document.hidden) try {
        const [p, j] = await Promise.all([pedir<Pesos>('pesosDoQuadro'), pedir<NaJanela>('gastoDaJanela')]); falhas = 0
        if (vale) { setPesos(p); setJanela(j); setErro('') }
      } catch (e) { if (vale && ++falhas >= 3) { setPesos(null); setJanela(null); setErro((e as Error).message) } }
      if (vale) relogio = setTimeout(f, pesos ? CADA : 1200) // o processador só tem número na segunda medida
    }
    f()
    return () => { vale = false; clearTimeout(relogio) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!pesos])
  return { pesos, janela, erro }
}

const daCopia = (a: string) => 'fay-quadro://a/' + a
const Mini = ({ c }: { c: Cartao }) => (c.arquivo && (c.tipo === 'imagem' || c.tipo === 'comparacao')
  ? <img src={daCopia(c.arquivo2 ?? c.arquivo)} alt="" loading="lazy" decoding="async" draggable={false} /> : <span className="mini"><Icone n={c.tipo === 'pagina' ? 'janelas' : c.tipo === 'nota' ? 'nota' : c.tipo === 'audio' ? 'som' : c.tipo === 'link' ? 'irPara' : 'quadro'} /></span>)

/** Quanto o quadro gasta, o que dá para arquivar, e o que já foi arquivado (dono, 27/12/2026: "pra gente não ficar com um quadro gigante e sem saber o que fazer"). */
export function GastoDoQuadro({ cartoes, arquivados, ir, abrir, arquivar, trazer, apagar, aoFechar, aoErro }: {
  cartoes: Cartao[]; arquivados: Cartao[]; ir: (c: Cartao) => void; abrir: (c: Cartao) => void; arquivar: (l: Cartao[]) => Promise<unknown>; trazer: (l: Cartao[]) => Promise<unknown>; apagar: (l: Cartao[]) => void; aoFechar: () => void; aoErro: (e: Error) => void
}) {
  const { pesos, janela, erro } = useGasto(), [aba, setAba] = useState<'gasto' | 'arquivados'>('gasto'), [busca, setBusca] = useState('')
  const soltos = cartoes.filter((c) => c.tipo !== 'pilha'), feitos = resolvidos(soltos), antigos = velhos(soltos, Date.now()), peso = (l: Cartao[]) => pesos ? l.reduce((n, c) => n + (pesos.cartoes[c.id] ?? 0), 0) : undefined
  const ePeso = (l: Cartao[]) => (peso(l) ? ', ' + disco(peso(l)) : '')
  const vivas = (janela?.vivas ?? []).flatMap((v) => { const c = daPaginaViva(v, soltos); return c ? [{ c, v }] : [] })
  const achados = [...arquivados].sort((a, b) => (b.arquivado ?? 0) - (a.arquivado ?? 0)).filter((c) => !busca || `${c.titulo} ${c.projeto?.nome ?? ''}`.toLowerCase().includes(busca.toLowerCase()))
  const linha = (c: Cartao, diz: string, botoes: React.ReactNode, aoClicar: () => void) => (
    <li key={c.id} style={{ '--cor': c.cor ?? c.projeto?.cor ?? 'var(--faint)' } as object}><button className="qual" title={c.titulo} onClick={aoClicar}><Mini c={c} /><b>{c.titulo}</b><small>{diz}</small></button>{botoes}</li>)
  const guardar = (c: Cartao) => <Acao icone="arquivar" className="botao-icone" aria-label={'Arquivar ' + c.titulo} title="Arquivar" aoErro={aoErro} aoClicar={() => arquivar([c])}>{null}</Acao>
  return (
    <aside className="gasto-do-quadro" aria-label="Quanto o quadro gasta" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); aoFechar() } }}>
      <header><Abas className="abas pequenas" role="radiogroup" aria-label="O que ver">
        <button role="radio" aria-checked={aba === 'gasto'} onClick={() => setAba('gasto')}><Icone n="consumo" />Gasto</button>
        <button role="radio" aria-checked={aba === 'arquivados'} onClick={() => setAba('arquivados')}><Icone n="arquivar" />Arquivados{arquivados.length ? ` (${arquivados.length})` : ''}</button></Abas>
        <button className="botao-icone" aria-label="Fechar o painel" title="Fechar (Esc)" autoFocus onClick={aoFechar}><Icone n="fechar" /></button></header>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {aba === 'gasto' ? <div className="rola">
        <dl>
          <div data-alto={cheio(soltos.length) || undefined}><dt>À vista</dt><dd>{soltos.length}</dd></div>
          <div title={pesos ? `À vista ${disco(peso(soltos))}, arquivados ${disco(peso(arquivados))}, fotos das páginas ${disco(janela?.fotos)}, guardado para o Desfazer ${disco(pesos.outros)}` : undefined}><dt>No disco</dt><dd>{pesos && janela ? disco(pesos.total + janela.fotos) : 'medindo'}</dd></div>
          <div title="A janela da Fay inteira, com os terminais. 100% é um núcleo do processador"><dt>Processador</dt><dd>{pct(janela?.cpu)}</dd></div>
          <div title="A janela da Fay inteira, com os terminais"><dt>Memória</dt><dd>{janela ? tam(janela.mb * 1024) : 'medindo'}</dd></div>
        </dl>
        {(feitos.length > 0 || antigos.length > 0) && <section><h3><Icone n="arquivar" />Dá para arquivar</h3>
          {feitos.length > 0 && <Acao icone="terminou" aoErro={aoErro} aoClicar={() => arquivar(feitos)} title="Os que já têm aprovado ou rejeitado">Resolvidos: {feitos.length}{ePeso(feitos)}</Acao>}
          {antigos.length > 0 && <Acao icone="historico" aoErro={aoErro} aoClicar={() => arquivar(antigos)} title="Sem resposta e sem versão nova desde então">Parados há {DIAS_PARADO} dias: {antigos.length}{ePeso(antigos)}</Acao>}
        </section>}
        {vivas.length > 0 && <section><h3 title="Página viva é um programa rodando. Com o mouse fora ela vira foto e não gasta"><Icone n="processador" />Páginas vivas agora</h3><ul>{vivas.map(({ c, v }) => linha(c, `${pct(v.cpu)}, ${tam(v.mb * 1024)}`, guardar(c), () => ir(c)))}</ul></section>}
        {pesos && <section><h3><Icone n="uso" />Os que mais pesam no disco</h3><ul>{pesados(soltos, pesos, MOSTRA).map((c) => linha(c, disco(pesos.cartoes[c.id]), guardar(c), () => ir(c)))}</ul></section>}
        <p className="dica">Arquivar tira da tela e não apaga. Para soltar espaço no disco, apague em Arquivados.</p>
      </div> : <div className="rola">
        {arquivados.length > MOSTRA && <input className="campo" type="search" placeholder="Buscar nos arquivados" aria-label="Buscar nos arquivados" value={busca} onChange={(e) => setBusca(e.target.value)} />}
        {!achados.length ? <p className="dica">{arquivados.length ? 'Nada com esse nome.' : 'Nada arquivado ainda. O botão direito num cartão tem Arquivar.'}</p> : <ul>{achados.map((c) => linha(c, `${haQuanto(c.arquivado!)}${pesos?.cartoes[c.id] ? ', ' + disco(pesos.cartoes[c.id]) : ''}`, <>
          <Acao icone="desfazer" className="botao-icone" aria-label={'Trazer de volta ' + c.titulo} title="Trazer de volta ao quadro" aoErro={aoErro} aoClicar={() => trazer([c])}>{null}</Acao>
          <Segurar icone="descartar" className="botao-icone" aria-label={'Apagar ' + c.titulo} title="Segure para apagar do quadro e do disco" aoFazer={() => apagar([c])} /></>, () => abrir(c)))}</ul>}
        {achados.length > 1 && <Acao icone="desfazer" aoErro={aoErro} aoClicar={() => trazer(achados)}>Trazer {busca ? 'estes' : 'todos'} de volta</Acao>}
      </div>}
    </aside>
  )
}
