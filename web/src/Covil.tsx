import { useEffect, useState } from 'react'
import { pedir, type NoCovil } from './nucleo'
import { Acao, Falha } from './Pecas'

const PALAVRA: Record<NoCovil['situacao'], string> = {
  desligado: 'Desligada.', conectando: 'Conectando...', conectado: 'Conectada. Chame por ela numa sala, na conversa privada ou na mesa de jogos.',
  'sem-rede': 'Sem conexão com o Covil. Continuo tentando.', chave: 'O Covil não aceitou a chave. Copie uma nova lá, em Configurações, Bot.',
  'desligado-la': 'Desligada no Covil. Volta sozinha quando você ligar lá.', 'outro-lugar': 'Aberta em outro computador com a mesma chave. Desligue e ligue aqui para trazer de volta.',
}

/** A Fay com uma conta no Covil. Mora no núcleo: vale com a janela fechada, e a chave não volta para a tela. */
export function CovilPreferencias() {
  const [c, setC] = useState<NoCovil | null>(null), [chave, setChave] = useState(''), [erro, setErro] = useState('')
  useEffect(() => {
    // Janela nova com núcleo de antes: ele não conhece o pedido.
    pedir<NoCovil>('covil').then(setC).catch((e) => setErro(e.message))
    return window.fay.aoEvento((m) => { if (m.ev === 'covil') setC(m.c) })
  }, [])
  const ajustar = async (a: Partial<NoCovil> & { chave?: string }) => { setErro(''); setC(await pedir<NoCovil>('ajustarCovil', a)) }
  const mexer = (a: Partial<NoCovil>) => { ajustar(a).catch((e) => setErro(e.message)) }
  const falha = erro && <Falha>{erro}</Falha>
  if (!c) return falha || <p className="dica">Abrindo...</p>
  if (c.temEndereco === false) return <p className="dica">O Covil é um chat à parte, e esta FAY não está ligada a nenhum. Se você tiver um, ponha o endereço em ~/.config/fay/enderecos.json, no campo covil, e reinicie o núcleo.</p>
  return (
    <>
      {c.temChave && <label className="chave"><input type="checkbox" checked={c.ligado} onChange={(e) => mexer({ ligado: e.target.checked })} /> A Fay participa do Covil</label>}
      <p className="dica" role="status">{c.temChave ? PALAVRA[c.situacao] + (c.ligado ? ` Respostas a você hoje: ${c.hoje} de ${c.teto}.` : '') : 'Crie o bot no Covil, em Configurações, Bot, e cole aqui a chave.'}</p>
      <div className="par"><label className="rotulo">{c.temChave ? 'Trocar a chave' : 'Chave'}<input className="campo" type="password" autoComplete="off" spellCheck={false} value={chave} onChange={(e) => setChave(e.target.value)} /></label>
        <Acao icone="aprovar" disabled={!chave.trim()} aoErro={(e) => setErro(e.message)} aoClicar={async () => { await ajustar({ chave }); setChave('') }}>Guardar</Acao></div>
      {falha}
      {c.temChave && <>
        <label className="chave"><input type="checkbox" checked={c.outros} onChange={(e) => mexer({ outros: e.target.checked })} /> Responder aos outros com frases prontas</label>
        <label className="chave"><input type="checkbox" checked={c.memoria} onChange={(e) => mexer({ memoria: e.target.checked })} /> Na conversa privada, ela pode buscar nas minhas conversas e projetos</label>
        <p className="dica">O que ela achar fica escrito no Covil, e quem entrar na sua conta de lá também pode perguntar. Nas salas, essa busca nunca vale.</p>
        {c.espera !== undefined && <><label className="chave">Mostrar a tirada por <input className="campo cultura-quantas" type="number" min={5} max={60} aria-label="Segundos que a tirada fica à vista antes de ir para o Covil" defaultValue={c.espera} onBlur={(e) => { const n = Math.min(60, Math.max(5, Math.round(Number(e.target.value) || 10))); e.target.value = String(n); if (n !== c.espera) mexer({ espera: n }) }} /> segundos antes de ela virar pérola no Covil</label>
        <p className="dica">A tirada de que você gostou vai sozinha. Nesse tempo, Desfazer a segura aqui. De 5 a 60 segundos, contados com a FAY na frente, e até dez por dia.</p></>}
      </>}
    </>
  )
}
