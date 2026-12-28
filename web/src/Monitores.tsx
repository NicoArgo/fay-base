import { useEffect, useState } from 'react'
import { Icone } from './icones'
import { pedir } from './nucleo'
import { Barra, nivel } from './Pecas'

type Disco = { nome: string; onde: string; usado: number | null; livre: number | null }
export type Maquina = { placa: { nome: string; usado: number; total: number; uso: number } | null; memoria: { usado: number; total: number; cache?: number; troca?: { usado: number; total: number } }; processador: number; discos?: Disco[] }
/** O que se pode mostrar na lateral. Quem escolhe é o dono, nas Preferências. */
export const MONITORES: [string, string][] = [['memoria', 'Memória do computador'], ['placa', 'Memória da placa de vídeo'], ['discos', 'Espaço dos discos'], ['processador', 'Processador']]
export type Linha = { id: string; tipo: string; nome: string; inteiro: string; valor: number | null; curto: string; detalhe: string }

/** "8,7 GB", "790 GB", "1,2 TB": uma casa só onde ela ainda diz alguma coisa. */
export function gb(mb: number) {
  const g = mb / 1024, t = g >= 1000, n = t ? g / 1024 : g
  return n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 || t ? 1 : 0 }) + (t ? ' TB' : ' GB')
}
/** A barra enche com o usado e o texto diz o que sobra: é o que decide se cabe mais um jogo ou mais um modelo. */
export function linhasDe(m: Maquina): Linha[] {
  const de = (tipo: string, id: string, nome: string, inteiro: string, usado: number | null, livre: number | null, mais = ''): Linha => {
    if (usado === null || livre === null) return { id, tipo, nome, inteiro, valor: null, curto: 'indisponível', detalhe: 'indisponível' }
    return { id, tipo, nome, inteiro, valor: Math.min(100, Math.ceil((usado / Math.max(1, usado + livre)) * 100)), curto: gb(livre) + ' livres', detalhe: `${gb(usado)} de ${gb(usado + livre)}, ${gb(livre)} livres${mais}` }
  }
  return [
    de('memoria', 'memoria', 'Memória', 'Memória', m.memoria.usado, m.memoria.total - m.memoria.usado),
    ...(m.placa ? [de('placa', 'placa', 'Vídeo', 'Placa de vídeo, ' + m.placa.nome, m.placa.usado, m.placa.total - m.placa.usado, `, trabalhando a ${m.placa.uso}%`)] : []),
    ...(m.discos ?? []).map((d) => de('discos', 'disco ' + d.onde, d.nome, d.onde === '/' ? 'Disco do sistema' : 'Disco ' + d.nome, d.usado, d.livre)),
    { id: 'processador', tipo: 'processador', nome: 'Processador', inteiro: 'Processador', valor: m.processador, curto: m.processador + '%', detalhe: m.processador + '%' },
  ]
}
/** Mede de tempo em tempo, e não mede com a janela escondida. Leitura que falha guarda a anterior por pouco: depois some, para não passar por atual. */
export function useMaquina(cada: number) {
  const [m, setM] = useState<Maquina | null>(null)
  useEffect(() => {
    let vale = true, falhas = 0
    const f = () => { if (!document.hidden) pedir<Maquina>('maquina').then((x) => { falhas = 0; if (vale) setM(x) }).catch(() => { if (vale && ++falhas >= 3) setM(null) }) }
    f(); const r = setInterval(f, cada); document.addEventListener('visibilitychange', f)
    return () => { vale = false; clearInterval(r); document.removeEventListener('visibilitychange', f) }
  }, [cada])
  return m
}

/** Bloco próprio no pé da lateral, separado da cota: uma linha por monitor, para caber mesmo em janela baixa. */
export function ResumoDoComputador({ mostrar, aoAbrir, dobrado, aoDobrar }: { mostrar: string[]; aoAbrir: () => void; dobrado: boolean; aoDobrar: () => void }) {
  const m = useMaquina(dobrado ? 30000 : 5000), linhas = m ? linhasDe(m).filter((l) => mostrar.includes(l.tipo)) : []
  if (!mostrar.length) return null
  // Dobrado, só fala o que está no aperto, com o nome: 92% de quê?
  const pior = linhas.reduce<Linha | null>((a, l) => ((l.valor ?? 0) > (a?.valor ?? 0) ? l : a), null), n = pior?.valor ?? 0
  return (
    <div className="pe-uso">
      <button className="resumo-uso maquina" aria-label="Computador" onClick={aoAbrir} title={dobrado && n >= 90 ? `${pior!.inteiro}: ${pior!.detalhe}` : 'Abrir o computador: medidas, limpeza do disco e programas abertos (Ctrl+Shift+D)'}>
        <span className={'situacao ' + nivel(n)}><Icone n="computador" /><span>Computador</span>{dobrado && n >= 90 && <b className="medidor-valor">{pior!.nome} {n}%</b>}</span>
        {!dobrado && (m ? linhas.map((l) => <Barra key={l.id} nome={l.nome} valor={l.valor} diz={l.curto} dica={`${l.inteiro}: ${l.detalhe}`} />) : <small className="medidor-valor">medindo</small>)}
      </button>
      <button className="botao-icone dobra" aria-label={dobrado ? 'Mostrar as barras do computador' : 'Recolher as barras do computador'} title={dobrado ? 'Mostrar' : 'Recolher'} aria-expanded={!dobrado} onClick={aoDobrar}><Icone n="dobrar" /></button>
    </div>
  )
}
