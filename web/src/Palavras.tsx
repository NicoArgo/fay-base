import { comCtrl } from './mac'
import { useEffect, useRef, useState } from 'react'
import { DE_FABRICA, igualPoder, poderesDe, porQueNaoServe, type Jeito, type Mudancas, type Poder } from './comando'
import { Icone } from './icones'
import { ListaViva } from './ListaViva'

/** As palavras de poder, do jeito dele: o que se diz de um lado, o que o terminal recebe do outro. Serve para ajustar a frase
    quando um agente novo, ou mais fraco, entender mal (dono, 23/12/2026). As regras estão em `comando.ts`. */
const JEITOS: [Jeito, string][] = [['troca', 'Dita sozinha, vira este texto'], ['soma', 'Junto de um pedido, acrescenta este texto'], ['envia', 'No fim da fala, envia; sozinha, vira este texto']]

export function Palavras({ mud, mudar }: { mud: Mudancas; mudar: (m: Mudancas) => void }) {
  const [aberta, setAberta] = useState<string | null>(null), [antes, setAntes] = useState<{ m: Mudancas; oque: string } | null>(null)
  const lista = useRef<HTMLDivElement>(null), ps = poderesDe(mud), fora = DE_FABRICA.filter((p) => !ps.some((x) => x.id === p.id))
  const guardar = (p: Poder) => {
    const fabrica = DE_FABRICA.find((x) => x.id === p.id), { [p.id]: _, ...resto } = mud
    mudar(fabrica && igualPoder(fabrica, p) ? resto : { ...mud, [p.id]: p }); setAberta(null); setAntes(null)
  }
  const tirar = (p: Poder) => {
    const { [p.id]: _, ...resto } = mud
    setAntes({ m: mud, oque: `Tirei "${p.frases[0]}".` }); setAberta(null)
    mudar(DE_FABRICA.some((x) => x.id === p.id) ? { ...resto, [p.id]: null } : resto)
  }
  const devolver = (id: string) => { const { [id]: _, ...resto } = mud; mudar(resto); setAntes(null) }
  return (
    <section className="palavras" aria-label="Palavras de poder">
      <div className="palavras-topo">
        <h4>Palavras de poder</h4>
        <button className="botao" disabled={!Object.keys(mud).length} onClick={() => { setAntes({ m: mud, oque: 'Voltei a lista ao padrão.' }); setAberta(null); mudar({}) }}><Icone n="reiniciar" />Voltar ao padrão</button>
      </div>
      <p className="dica">Você diz a frase curta e o terminal recebe o texto inteiro, seja qual for o agente. No celular valem as de fábrica.</p>
      {antes && <p className="palavras-aviso" role="status">{antes.oque}<button className="botao" onClick={() => { mudar(antes.m); setAntes(null) }}><Icone n="desfazer" />Desfazer</button></p>}
      <div ref={lista} className="palavras-lista">
        <ListaViva alvo={lista} ids={ps.map((p) => p.id)}>
          {ps.map((p) => (
            <div key={p.id} data-vivo={p.id} data-palavra={p.id}>
              {aberta === p.id
                ? <Editor p={p} ps={ps} aoGuardar={guardar} aoSair={() => setAberta(null)} aoTirar={() => tirar(p)} aoPadrao={mud[p.id] && DE_FABRICA.some((x) => x.id === p.id) ? () => { devolver(p.id); setAberta(null) } : undefined} />
                : <button className="palavra" onClick={() => setAberta(p.id)} title={p.frases.join(', ')}>
                    <span className="palavra-dita">{p.frases.slice(0, 2).join(', ')}{p.frases.length > 2 && ` e mais ${p.frases.length - 2}`}</span>
                    <span className="palavra-texto">{p.jeito === 'soma' && 'o seu pedido, mais: '}{p.texto}</span>
                    <Icone n="editar" />
                  </button>}
            </div>
          ))}
        </ListaViva>
      </div>
      {aberta === 'nova'
        ? <Editor p={{ id: 'minha-' + Date.now().toString(36), frases: [], jeito: 'troca', texto: '' }} ps={ps} aoGuardar={guardar} aoSair={() => setAberta(null)} />
        : <button className="botao" onClick={() => setAberta('nova')}><Icone n="mais" />Nova palavra</button>}
      {!!fora.length && <p className="palavras-fora">Tiradas: {fora.map((p) => <button key={p.id} className="botao" title="Pôr de volta" onClick={() => devolver(p.id)}><Icone n="mais" />{p.frases[0]}</button>)}</p>}
    </section>
  )
}

function Editor({ p, ps, aoGuardar, aoSair, aoTirar, aoPadrao }: { p: Poder; ps: Poder[]; aoGuardar: (p: Poder) => void; aoSair: () => void; aoTirar?: () => void; aoPadrao?: () => void }) {
  // Vírgula é parte da frase ("vai, minha filha"): por isso uma por linha.
  const [id] = useState(p.id), [frases, setFrases] = useState(p.frases.join('\n')), [jeito, setJeito] = useState(p.jeito), [texto, setTexto] = useState(p.texto), [erro, setErro] = useState('')
  const campo = useRef<HTMLTextAreaElement>(null)
  useEffect(() => campo.current?.focus(), [])
  const guardar = () => {
    const fs = [...new Set(frases.split('\n').map((f) => f.trim()).filter(Boolean))]
    // Uma linha só: recado de duas linhas já teve o Enter engolido por um terminal recém-aberto.
    const t = texto.replace(/\s+/g, ' ').trim()
    const porque = fs.length ? fs.map((f) => porQueNaoServe(f, id, ps)).find(Boolean) : 'Escreva pelo menos uma frase.'
    if (porque || !t) return setErro(porque || 'Falta o texto que o terminal recebe.')
    aoGuardar({ ...p, id, frases: fs, jeito, texto: t })
  }
  return (
    <div className="palavra-editor" onKeyDown={(e) => {
      // Esc sai só da edição; sem isto fecharia a janela e levaria o que ele escreveu.
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); aoSair() } else if (e.key === 'Enter' && comCtrl(e)) guardar()
    }}>
      <label className="rotulo">O que você diz, uma frase por linha<textarea ref={campo} className="campo" rows={Math.min(8, Math.max(3, frases.split('\n').length))} value={frases} onChange={(e) => { setFrases(e.target.value); setErro('') }} /></label>
      <label className="rotulo">Como funciona<select className="campo" value={jeito} onChange={(e) => setJeito(e.target.value as Jeito)}>{JEITOS.map(([j, n]) => <option key={j} value={j}>{n}</option>)}</select></label>
      <label className="rotulo">O que o terminal recebe<textarea className="campo" rows={3} value={texto} onChange={(e) => { setTexto(e.target.value); setErro('') }} /></label>
      {erro && <p className="palavra-erro" role="alert">{erro}</p>}
      <div className="palavra-acoes">
        <button className="botao principal" onClick={guardar}><Icone n="aprovar" />Guardar</button>
        <button className="botao" onClick={aoSair}>Cancelar</button>
        {aoPadrao && <button className="botao" onClick={aoPadrao}><Icone n="reiniciar" />Texto de fábrica</button>}
        {aoTirar && <button className="botao" onClick={aoTirar}><Icone n="descartar" />Tirar</button>}
      </div>
    </div>
  )
}
