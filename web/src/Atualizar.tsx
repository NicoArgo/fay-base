import { useCallback, useEffect, useState } from 'react'
import { Icone } from './icones'
import { Janela } from './Janelas'
import { naoVolta, nomeDe, pedir, type TerminalDados } from './nucleo'
import { Acao, Segurar } from './Pecas'

export type Versao = { nova: boolean; janela: boolean; nucleo: boolean; mudou: string[]; instalar: boolean; indo: boolean }
const ACORDADO = (t: TerminalDados) => t.estado !== 'dormindo'

/** Há código mais novo que o que está rodando? Pergunta ao abrir, ao voltar para a FAY e de dez em dez minutos: são dois comandos do Git. */
export function useVersao() {
  const [v, setV] = useState<Versao | null>(null)
  const ler = useCallback(() => pedir<Versao>('versao').then(setV).catch(() => {}), [])
  useEffect(() => { ler(); const r = setInterval(ler, 600000); window.addEventListener('focus', ler); return () => { clearInterval(r); window.removeEventListener('focus', ler) } }, [ler])
  return [v, ler] as const
}

/** Ao lado da marca, no topo da lateral (dono, 28/12/2026; antes, uma linha no pé). Só o ícone: por extenso não cabe em 272 px. Em dia, ela não existe: estado normal fica calado. */
export function AvisoDeVersao({ v, aoAbrir }: { v: Versao | null; aoAbrir: () => void }) {
  if (!v?.nova) return null
  const diz = v.indo ? 'Atualizando' : 'Versão nova'
  return <button className="versao-nova" aria-label={diz} title={v.indo ? 'Atualizando: a FAY fecha e volta sozinha' : 'Versão nova: a FAY aberta é de antes da última mudança. Ver o que mudou'} onClick={aoAbrir}><Icone n={v.indo ? 'trabalhando' : 'reiniciar'} /></button>
}

/** Quem se perde ao reiniciar, pelo nome: antes a janela prometia que todos voltavam, e o servidor que rodava num deles morria (vistoria de 25/12/2026). */
export function NaoVoltam({ ts }: { ts: TerminalDados[] }) {
  if (!ts.length) return null
  return <div role="note"><p className="erro">{ts.length === 1 ? 'Este não volta, e o que estiver rodando nele para:' : `Estes ${ts.length} não voltam, e o que estiver rodando neles para:`}</p><ul className="mudou">{ts.map((t) => <li key={t.id}>{nomeDe(t)}, em {t.projeto.nome}</li>)}</ul></div>
}

export function AtualizarJanela({ v, ts, ler, aoErro, aoFechar }: { v: Versao; ts: TerminalDados[]; ler: () => Promise<void>; aoErro: (e: Error) => void; aoFechar: () => void }) {
  const abertos = ts.filter(ACORDADO), perde = abertos.filter(naoVolta), voltam = abertos.length - perde.length, [espera, setEspera] = useState<string[]>([])
  const indo = v.indo, soJanela = !v.nucleo
  useEffect(() => {
    let vale = true
    // Núcleo de antes deste pedido: a lista fica vazia, e a frase geral cobre.
    const f = () => pedir<{ espera: string[] }>('emUso', { soJanela }).then((u) => { if (vale) setEspera(u.espera) }).catch(() => {})
    f(); const r = setInterval(f, 2000)
    return () => { vale = false; clearInterval(r) }
  }, [soJanela])
  const atualizar = () => pedir('atualizar').then(ler).catch(aoErro)
  return <Janela titulo={v.indo ? 'Atualizando' : 'Versão nova'} aoFechar={aoFechar}>
    {v.mudou.length > 0 && <><h3><Icone n="historico" />O que mudou</h3><ul className="mudou">{v.mudou.map((m) => <li key={m}>{m}</li>)}</ul></>}
    {v.instalar ? <p role="status">Esta traz peças novas, que não se trocam com a FAY aberta. Num terminal fora dela, na pasta dela: <code>node tools/reiniciar.mjs --so-fechar && bash tools/instalar.sh</code></p>
      : <>
        <p role={indo ? 'status' : undefined}>{soJanela ? (indo ? 'A janela fecha e volta sozinha. Os terminais seguem.' : 'Só a janela muda: ela fecha e abre de novo, e os terminais seguem trabalhando.')
          : !abertos.length ? 'A FAY fecha e abre de novo.' : `A FAY espera quem está no meio de algo, até meia hora, e depois fecha e abre de novo.${voltam ? (voltam === 1 ? ' Um terminal volta na mesma conversa.' : ` ${voltam} terminais voltam na mesma conversa.`) : ''}`}</p>
        {espera.length > 0 && <><p>{indo ? 'Agora espera:' : 'Antes, vai esperar:'}</p><ul className="mudou">{espera.map((e) => <li key={e}>{e}</li>)}</ul></>}
        {!soJanela && <NaoVoltam ts={perde} />}
      </>}
    {!v.instalar && <div className="acoes">{v.indo ? <Acao icone="fechar" aoErro={aoErro} aoClicar={() => pedir('cancelarAtualizacao').then(ler)}>Cancelar</Acao>
      : <Segurar className="botao principal" icone="reiniciar" direto={!v.nucleo || !abertos.length} aoFazer={atualizar}>Atualizar{v.nucleo && abertos.length > 0 && <small className="segure">segure</small>}</Segurar>}</div>}
  </Janela>
}
