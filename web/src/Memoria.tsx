import { useEffect, useState } from 'react'
import { Icone } from './icones'
import { Abas, Acao, Esqueleto } from './Pecas'
import { Janela, type Pedido } from './Janelas'
import { haQuanto, pedir, type TerminalDados } from './nucleo'
import { PorDentro } from './PorDentro'
import { AjustesDoOuvido } from './AjustesDaFay'
import { CovilPreferencias } from './Covil'
import { AbaVoz } from './AbaVoz'
import type { Preferencias } from './preferencias'
import type { Treino } from './frases-treino'

type Achado = { trecho: string; tipo: 'conversa' | 'documento' | 'memória' | 'commit'; fonte: string; quem: string | null; projeto: string | null; quando: number; titulo: string | null; pasta: string | null }
type Gosto = { quando: number; projeto: string | null; titulo: string; veredito: string | null; comentario: string }
type Momento = { id: string; quando: number; projeto: string | null; tirada: string; reacao: string; palavras: string }
export type Dados = { central: string | null; arquivo: string | null; objetivos: string | null; gosto: Gosto[]; humor: Momento[]; trechos: number }
const ABAS = [['dentro', 'Por dentro', 'nucleo'], ['voz', 'Voz', 'som'], ['covil', 'Covil', 'covil'], ['busca', 'Buscar no passado', 'buscar'], ['objetivos', 'Objetivos', 'objetivos']] as const
export type AbaDaFay = (typeof ABAS)[number][0]
const [ABRE, FECHA] = [String.fromCharCode(1), String.fromCharCode(2)]

const entrevista = (arquivo: string) => `Me entreviste para escrever os meus objetivos em ${arquivo}. Antes, use buscar_no_passado e leia contexto/ para chegar sabendo o que já existe. Faça uma pergunta por vez, em português simples, umas dez no total: o que quero construir e por quê, o que vem primeiro nos próximos três meses, o que não quero mais fazer, como decido que algo ficou bom, como gosto de criar. Pode discordar de mim. No fim mostre o texto inteiro, curto, com as minhas palavras, e só grave depois do meu ok.`
const fecharDia = (central: string) => `Vamos fechar o dia. Veja o que aconteceu hoje nos meus projetos com git log em ~/github e buscar_no_passado. Me dê um resumo curto do que andou e do que ficou aberto. Depois proponha, em lista, só o que vale guardar para sempre: decisões, gosto, armadilhas; diga em que arquivo de ${central} ou do projeto cada uma entraria. Não grave nada antes de eu aprovar item por item. Não mexa em global/CLAUDE.md sem me mostrar a mudança.`

/** O trecho vem com o que casou entre dois sinais invisíveis: pinta sem interpretar HTML de conversa. */
const pintar = (s: string) => s.split(ABRE).flatMap((p, i) => { if (!i) return [p]; const [m, ...resto] = p.split(FECHA); return [<mark key={i}>{m}</mark>, resto.join('')] })

/** A janela da Fay: como ela funciona, o que ela lembra e os objetivos do dono. Era a Memória (dono, 22/12/2026). */
export function Memoria({ aba: comeco, ts, treino, p, mudar, aoAbrir, aoFechar }: { aba: AbaDaFay; ts: TerminalDados[]; treino: Treino | null; p: Preferencias; mudar: (p: Preferencias) => void; aoAbrir: (p: Pedido) => Promise<void>; aoFechar: () => void }) {
  const [aba, setAba] = useState<AbaDaFay>(comeco)
  const [q, setQ] = useState('')
  const [achados, setAchados] = useState<Achado[] | null>(null)
  const [d, setD] = useState<Dados | null>(null)
  const [erro, setErro] = useState('')
  const falhou = (e: Error) => setErro(e.message)
  useEffect(() => { pedir<Dados>('memoria').then(setD).catch(falhou) }, [])
  useEffect(() => {
    if (q.trim().length < 2) return setAchados(null)
    let vale = true
    const r = setTimeout(() => pedir<Achado[]>('buscarPassado', { q }).then((a) => { if (vale) { setAchados(a); setErro('') } }).catch(falhou), 180)
    return () => { vale = false; clearTimeout(r) }
  }, [q])
  const usar = (a: Achado) => (a.tipo === 'conversa' ? aoAbrir({ pasta: a.pasta!, conversa: a.fonte }) : pedir('abrirDocumento', a.fonte))
  const naCentral = (pedido: string) => aoAbrir({ pasta: d!.central!, pedido })

  return (
    <Janela titulo="Fay" imensa aoFechar={aoFechar}>
      <Abas className="abas" role="tablist">{ABAS.map(([id, n, i]) => <button key={id} role="tab" aria-selected={aba === id} onClick={() => setAba(id)}><Icone n={i} />{n}</button>)}</Abas>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {aba === 'busca' && <>
        <input data-foco className="campo" type="search" placeholder="Uma decisão, um nome, um erro" aria-label="Buscar no passado" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="lista achados">
          {!achados && !d && !erro && <Esqueleto linhas={4} dizer="Lendo" />}
          {!achados && d && <p className="vazio">{ d.trechos ? `${d.trechos.toLocaleString('pt-BR')} trechos de conversas, documentos, memórias e commits, só neste computador.` : 'Montando o índice pela primeira vez. Leva menos de um minuto.'}</p>}
          {achados?.map((a, i) => <article key={i} className="achado">
            <small>{[a.tipo === 'conversa' ? (a.quem === 'dono' ? 'Você' : 'Claude') + (a.titulo ? ' em "' + a.titulo + '"' : '') : a.tipo === 'commit' ? 'Commit' : (a.tipo === 'memória' ? 'Memória ' : 'Documento ') + a.fonte.split('/').pop(), a.projeto, haQuanto(a.quando)].filter(Boolean).join(' · ')}</small>
            <p>{pintar(a.trecho)}</p>
            {(a.tipo === 'conversa' ? !!a.pasta : a.tipo !== 'commit') && <Acao icone={a.tipo === 'conversa' ? 'retomar' : 'documento'} aoErro={falhou} aoClicar={() => usar(a)}>{a.tipo === 'conversa' ? 'Retomar' : 'Abrir'}</Acao>}
          </article>)}
          {achados?.length === 0 && <p className="vazio">Nada com essas palavras.</p>}
        </div>
      </>}
      {aba === 'dentro' && <PorDentro d={d} ts={ts} treino={treino} ajustes={{ ouvido: <AjustesDoOuvido p={p} mudar={mudar} /> }} aoErro={falhou} aoBuscar={() => setAba('busca')} aoEsquecer={(id) => pedir('apagarMomento', { id }).then(() => setD((x) => x && { ...x, humor: x.humor.filter((y) => y.id !== id) }))} />}
      {aba === 'voz' && <AbaVoz p={p} mudar={mudar} treino={treino} />}
      {aba === 'covil' && <CovilPreferencias />}
      {aba === 'objetivos' && <>
        <div className="lista">{!d ? !erro && <Esqueleto linhas={4} dizer="Lendo" /> : d.objetivos ? <pre className="texto">{d.objetivos}</pre> : <p className="vazio">Ainda não estão escritos. Na entrevista, o Claude pergunta, você responde, e nada é gravado sem o seu ok.</p>}</div>
        {d && !d.central && <p className="erro">Não achei a central em ~/.claude/master-claude.</p>}
        <div className="acoes"><Acao icone="entrevista" className="botao principal" disabled={!d?.central} aoErro={falhou} aoClicar={() => naCentral(entrevista(d!.arquivo!))}>{d?.objetivos ? 'Refazer a entrevista' : 'Fazer a entrevista'}</Acao><Acao icone="fecharDia" disabled={!d?.central} aoErro={falhou} aoClicar={() => naCentral(fecharDia(d!.central!))}>Fechar o dia</Acao></div>
        <p className="dica">Os dois abrem um terminal do Claude na central e gastam a cota da sua assinatura.</p>
      </>}
    </Janela>
  )
}
