import { useEffect, useState } from 'react'
import { Icone, type NomeDeIcone } from './icones'
import { Janela } from './Janelas'
import { nomeDe, pedir, type Agente, type TerminalDados } from './nucleo'
import { Abas, Acao } from './Pecas'

export type ModoDaParceria = 'revisar' | 'passar'
const MODOS: [ModoDaParceria, string, NomeDeIcone, string][] = [
  ['revisar', 'Segunda opinião', 'revisar', 'O outro agente lê o que foi feito e aponta defeitos, sem mexer. No fim, você decide se manda o parecer para quem fez.'],
  ['passar', 'Passar a tarefa', 'passar', 'O outro agente continua de onde este parou, na mesma pasta. Serve para quando a cota acaba.'],
]
const icone = (id: string): NomeDeIcone => (id === 'agy' ? 'antigravity' : id === 'opencode' ? 'opencode' : 'claude')

/** Só o clique começa: o outro agente gasta a cota dele, e o texto da conversa vai para a empresa dele. */
export function Parceria({ t, modo: comeco, uso, aoAbrir, aoFechar }: { t: TerminalDados; modo: ModoDaParceria; uso: Agente[]; aoAbrir: (n: TerminalDados) => void; aoFechar: () => void }) {
  const [modo, setModo] = useState(comeco)
  const [agentes, setAgentes] = useState<{ id: string; nome: string; dica: string }[]>([])
  const [quem, setQuem] = useState('')
  const [texto, setTexto] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    let vale = true
    setTexto(null); setErro('')
    pedir<{ texto: string; agentes: typeof agentes }>('prepararParceria', { t: t.id, modo }).then((r) => { if (!vale) return; setTexto(r.texto); setAgentes(r.agentes); setQuem((q) => q || r.agentes[0]?.id || '') }).catch((e) => { if (vale) setErro(e.message) })
    return () => { vale = false }
  }, [t.id, modo])
  const cota = (id: string) => { const n = (uso.find((a) => a.id === id)?.cotas ?? []).filter((c) => c.usado != null); return n.map((c) => `${c.grupo ? c.grupo + ', ' : ''}${c.nome}: ${Math.round(c.usado!)}% usados`).join('; ') }
  const escolhido = agentes.find((a) => a.id === quem)
  return (
    <Janela titulo="Chamar outro agente" aoFechar={aoFechar} larga>
      <Abas className="abas" role="radiogroup" aria-label="Para quê">{MODOS.map(([m, n, i]) => <button key={m} role="radio" aria-checked={modo === m} onClick={() => setModo(m)}><Icone n={i} />{n}</button>)}</Abas>
      <p>{MODOS.find(([m]) => m === modo)![3]}</p>
      <p className="dica">De: {t.projeto.nome}, {nomeDe(t)}</p>
      <Abas className="abas pequenas" role="radiogroup" aria-label="Quem">{agentes.map((a) => <button key={a.id} role="radio" aria-checked={quem === a.id} onClick={() => setQuem(a.id)}><Icone n={icone(a.id)} />{a.nome}</button>)}</Abas>
      {escolhido && <p className="dica">{cota(escolhido.id) || 'Cota não informada.'} {escolhido.dica}</p>}
      <label className="rotulo">O que ele vai receber. Confira: vai para a empresa do agente escolhido.<textarea className="campo" rows={11} value={texto ?? ''} disabled={texto === null} placeholder={erro ? '' : 'Montando'} onChange={(e) => setTexto(e.target.value)} /></label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <footer><Acao icone="enviar" className="botao principal" disabled={!texto?.trim() || !quem} aoErro={(e) => setErro(e.message)} aoClicar={async () => aoAbrir(await pedir<TerminalDados>('abrirParceria', { t: t.id, modo, tipo: quem, texto }))}>{modo === 'revisar' ? 'Pedir a segunda opinião' : 'Passar a tarefa'}</Acao></footer>
    </Janela>
  )
}
