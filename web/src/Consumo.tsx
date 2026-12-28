import { MAC } from './mac'
import { useEffect, useState } from 'react'
import { Icone } from './icones'
import { gb } from './Monitores'
import { NUCLEO_ANTIGO, pedir } from './nucleo'
import { Barra, Esqueleto, Falha } from './Pecas'

type Parte = { id: string; nome: string; cor?: string; tipo?: string; processador: number | null; memoria: number; placa: number | null }
type Tokens = { total: number; antes: number | null; gastos: { guardar: number; reler: number; escrever: number }; subagentes: number; longas: number; conversa: number; projetos: { pasta: string; nome: string; cor: string | null; peso: number; tokens: number }[] }
type Dados = { quando: number; nucleos: number; partes: Parte[]; tokens: Tokens | null; contando: boolean }
const CADA = 4000, MOSTRA = 8
const num = (n: number, casas = 0) => n.toLocaleString('pt-BR', { maximumFractionDigits: casas })
const pct = (n: number, t: number) => { const p = t ? (n / t) * 100 : 0; return (p > 0 && p < 0.1 ? 'menos de 0,1' : num(p, p < 10 ? 1 : 0)) + '%' }
const mb = (n: number | null) => (n === null ? 'indisponível' : n < 1024 ? num(n) + ' MB' : gb(n))

/** Pede de novo quando a anterior respondeu, e para com a janela escondida. Três falhas seguidas tiram os números: velho não passa por atual. */
function useConsumo() {
  const [d, setD] = useState<Dados | null>(null), [erro, setErro] = useState('')
  useEffect(() => {
    let vale = true, falhas = 0, relogio: ReturnType<typeof setTimeout>
    const f = async () => {
      if (!document.hidden) try { const x = await pedir<Dados>('consumo'); falhas = 0; if (vale) { setD(x); setErro('') } } catch (e) {
        const m = (e as Error).message, antigo = m === NUCLEO_ANTIGO
        if (vale && (antigo || ++falhas >= 3)) { setD(null); setErro(m) }
      }
      if (vale) relogio = setTimeout(f, CADA)
    }
    f()
    return () => { vale = false; clearTimeout(relogio) }
  }, [])
  return { d, erro }
}
const Fatia = ({ nome, n, t, dica, cor }: { nome: string; n: number; t: number; dica?: string; cor?: string | null }) => (
  <div className="fatia" style={cor ? { '--agente': cor } as object : undefined}><Barra nome={nome} valor={t ? Math.round((n / t) * 100) : 0} diz={pct(n, t)} dica={dica} agente="projeto" /></div>
)

export function Consumo() {
  const { d, erro } = useConsumo(), t = d?.tokens
  if (erro) return <Falha>{erro}</Falha>
  const resto = t?.projetos.slice(MOSTRA) ?? [], muda = t?.antes ? Math.round((t.total / t.antes - 1) * 100) : null
  const comPlaca = d?.partes.some((p) => p.placa !== null)
  return (
    <div className="uso">
      <section aria-label="Tokens"><h3 title="Cada tipo de token pesa conforme o preço dele na API. Serve para comparar: a assinatura não cobra por token."><Icone n="claude" />Tokens do Claude, últimos 7 dias{muda !== null && <small>{muda === 0 ? 'igual à' : `${num(Math.abs(muda))}% ${muda > 0 ? 'acima da' : 'abaixo da'}`} semana anterior</small>}</h3>
        {!d || (!t && d.contando) ? <Esqueleto linhas={5} dizer="Contando" /> : !t ? <p className="dica">Não consegui contar: não achei o registro dele neste computador.</p> : !t.total ? <p className="dica">Nenhuma resposta nesta semana.</p> : <>
          {t.projetos.slice(0, MOSTRA).map((p) => <Fatia key={p.pasta} nome={p.nome} n={p.peso} t={t.total} cor={p.cor} dica={`${p.nome}: ${num(p.tokens / 1e6, 1)} milhões de tokens, quase todos de histórico relido`} />)}
          {resto.length > 0 && <Fatia nome={`Outros ${resto.length}`} n={resto.reduce((s, p) => s + p.peso, 0)} t={t.total} dica={resto.map((p) => p.nome).join(', ')} />}
          <p className="subtitulo">Em que se gasta</p>
          <Fatia nome="Guardar contexto novo" n={t.gastos.guardar} t={t.total} dica="Instruções, arquivos lidos e saídas de comando, na primeira vez" />
          <Fatia nome="Reler o histórico" n={t.gastos.reler} t={t.total} dica="A conversa inteira volta a cada passo" />
          <Fatia nome="Escrever e pensar" n={t.gastos.escrever} t={t.total} />
          <p className="subtitulo">Do total, quanto veio de</p>
          <Fatia nome="Conversas acima de 200 mil tokens" n={t.longas} t={t.total} dica="Passar para uma conversa nova antes disso é o que mais economiza" />
          <Fatia nome="Subagentes" n={t.subagentes} t={t.total} />
          <Fatia nome="Modo conversa da FAY" n={t.conversa} t={t.total} />
        </>}
      </section>
      {!MAC && <section aria-label="Partes da FAY"><h3><Icone n="computador" />Cada parte da FAY no computador</h3>
        {!d ? <Esqueleto linhas={5} dizer="Medindo" /> : <table className="partes">
          <thead><tr><th scope="col">Parte</th><th scope="col" title={`100% é um núcleo do processador inteiro; este computador tem ${d.nucleos}`}>Processador</th><th scope="col" title="Inclui o que o sistema já mandou para o disco">Memória</th>{comPlaca && <th scope="col">Placa de vídeo</th>}</tr></thead>
          <tbody>{d.partes.map((p) => <tr key={p.id}><th scope="row" title={p.nome}>{p.cor && <i className="cor-da-parte" style={{ background: p.cor }} />}{p.nome}</th><td>{p.processador === null ? 'medindo' : num(p.processador, 1) + '%'}</td><td>{mb(p.memoria)}</td>{comPlaca && <td>{mb(p.placa)}</td>}</tr>)}</tbody>
        </table>}
      </section>}
    </div>
  )
}
