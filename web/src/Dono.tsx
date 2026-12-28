import { useState } from 'react'
import { pedir } from './nucleo'
import { Janela } from './Janelas'
import { Acao } from './Pecas'

export type Dono = { nome: string; github: string; respondeu: boolean }

export function CamposDoDono({ dono, aoMudar, salvar }: { dono: Dono; aoMudar: (d: Dono) => void; salvar: string }) {
  const [nome, setNome] = useState(dono.nome), [github, setGithub] = useState(dono.github), [erro, setErro] = useState('')
  const guardar = async () => { setErro(''); aoMudar(await pedir<Dono>('mudarDono', { nome, github })) }
  return <form onSubmit={(e) => { e.preventDefault(); guardar().catch((x: Error) => setErro(x.message)) }}>
    <label className="rotulo">Como quer que eu te chame<input className="campo" value={nome} maxLength={40} data-foco onChange={(e) => setNome(e.target.value)} /></label>
    <label className="rotulo">Seu usuário no GitHub, se tiver<input className="campo" value={github} maxLength={39} spellCheck={false} autoComplete="off" onChange={(e) => setGithub(e.target.value)} /></label>
    <p className="dica">Com ele eu sei quais repositórios são seus: só neles eu busco e envio commits sozinha. Fica só neste computador.</p>
    {erro && <p className="erro" role="alert">{erro}</p>}
    <div className="acoes"><Acao icone="aprovar" className="botao principal" aoErro={(e) => setErro(e.message)} aoClicar={guardar}>{salvar}</Acao></div>
  </form>
}

/** Só na primeira abertura. Fechar também é resposta: ela não pergunta de novo, e o ajuste fica nas Preferências. */
export function BoasVindas({ dono, aoMudar }: { dono: Dono; aoMudar: (d: Dono) => void }) {
  return <Janela titulo="Oi. Eu sou a Fay" aoFechar={() => { pedir<Dono>('mudarDono', {}).then(aoMudar).catch(() => aoMudar({ ...dono, respondeu: true })) }}>
    <p>Você fala, o terminal certo recebe, e o resultado aparece no quadro. Antes, duas perguntas. As duas podem ficar em branco.</p>
    <CamposDoDono dono={dono} aoMudar={aoMudar} salvar="Começar" />
  </Janela>
}
