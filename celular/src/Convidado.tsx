import { useEffect, useState } from 'react'
import { Icone } from '../../web/src/icones'
import { dizerNaTela, pedir, porQueSemFio, relerTudo, useCentral } from './central'
import { Acao, Vazio } from './Pecas'

const ANDANDO = 'entrando'
/** A primeira vez de quem foi convidado: entrar na própria conta. Quem pergunta a senha é o site do Claude; daqui só passa o código. */
export function Entrar() {
  const c = useCentral().pcs.find((x) => x.dados?.convidado), g = c?.dados?.convidado, [endereco, setEndereco] = useState(() => sessionStorage.getItem(ANDANDO) ?? ''), [codigo, setCodigo] = useState('')
  // O Android pode recarregar o aplicativo enquanto a pessoa está no navegador: o passo em que ela estava fica.
  useEffect(() => { if (endereco) sessionStorage.setItem(ANDANDO, endereco); else sessionStorage.removeItem(ANDANDO) }, [endereco])
  if (!c || !g) return null
  if (c.estado !== 'ligado' || !c.nucleo) return <main><Vazio icone="computador">{porQueSemFio(c)}</Vazio></main>
  return <main className="entrar"><h2>Oi, {g.nome}</h2>
    <p>Daqui você comanda um Claude que trabalha no projeto {g.projeto}, no computador de quem convidou você. Ele usa a sua conta do Claude, que precisa ter o Claude Code.</p>
    {!endereco ? <Acao icone="irPara" forte aoTocar={async () => setEndereco((await pedir<{ endereco: string }>(c.id, 'entrar', undefined, 40000)).endereco)}>Entrar na minha conta</Acao> : <>
      <p>1. Abra a página do Claude, entre e autorize.</p><a className="bt" href={endereco} target="_blank" rel="noopener noreferrer"><Icone n="irPara" />Abrir a página do Claude</a>
      <label>2. Cole aqui o código que ela mostrar<input className="campo" value={codigo} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setCodigo(e.target.value)} /></label>
      <div className="dois"><Acao icone="desfazer" aoTocar={() => { setEndereco(''); setCodigo('') }}>Começar de novo</Acao>
        <Acao icone="aprovar" forte disabled={!codigo.trim()} aoTocar={async () => { try { await pedir(c.id, 'codigo', { codigo }, 60000) } catch (e) { setCodigo(''); setEndereco(''); throw e } setEndereco(''); dizerNaTela('Conta ligada.'); await relerTudo() }}>Entrar</Acao></div>
      <p className="fraco">O código só serve uma vez. A sua senha não passa por aqui.</p></>}
  </main>
}
