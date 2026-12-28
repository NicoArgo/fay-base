import { MAC } from './mac'
import qrcode from 'qrcode-generator'
import { useEffect, useMemo, useRef, useState } from 'react'
import { NUCLEO_ANTIGO, haQuanto, pedir, type NoCelular, type NoTermux, type Projeto } from './nucleo'
import { Icone } from './icones'
import { Acao, Falha, Segurar } from './Pecas'

const PALAVRA: Record<NoCelular['situacao'], string> = { desligado: 'Nenhum celular pareado.', conectando: 'Ligando ao ponto de encontro.', conectado: 'No ar para os seus celulares.', 'sem-rede': 'Sem ligação com o ponto de encontro.' }
const noCelular = <T,>(op: string, a?: unknown) => pedir<T>('celular', { op, a })
/** Preto no branco, fora dos tokens: é o que as câmeras leem com segurança. */
function Qr({ texto }: { texto: string }) {
  const { n, d } = useMemo(() => {
    const q = qrcode(0, 'L'); q.addData(texto); q.make(); const n = q.getModuleCount(); let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`
    return { n: n + 8, d }
  }, [texto])
  return <svg className="qr" viewBox={`0 0 ${n} ${n}`} role="img" aria-label="QR para parear o celular"><path d={`M0 0h${n}v${n}h-${n}z`} fill="#fff" /><path d={d} fill="#000" /></svg>
}
const TERMUX: Record<NoTermux['estado'], string> = {
  sem: '', desligado: 'Para conectar, abra um terminal do tipo Celular.', fora: 'Só procuro na rede de casa, e este computador está em outra.',
  longe: 'Não estou achando o celular nesta rede. Conecto quando ele aparecer.', fechado: 'O celular está aqui, e você fechou o terminal dele. Reabro quando ele sair e voltar.', ligado: 'Conectado.',
}
/** O terminal do próprio celular. Mora no núcleo: conecta com a janela fechada. */
function TerminalDoCelular() {
  const [m, setM] = useState<NoTermux | null>(null), [erro, setErro] = useState('')
  useEffect(() => {
    pedir<NoTermux>('termux').then(setM).catch((e) => setErro(e.message))
    return window.fay.aoEvento((e) => { if (e.ev === 'termux') setM(e.m) })
  }, [])
  if (!m) return erro ? <p className="dica">{erro}</p> : null
  if (!m.existe) return <p className="dica">O celular também pode ser um terminal aqui, pelo Termux. Peça a um terminal do projeto da Fay para ligar.</p>
  return <><label className="chave"><input type="checkbox" checked={m.sozinho} onChange={(e) => { setErro(''); pedir<NoTermux>('ajustarTermux', { sozinho: e.target.checked }).then(setM).catch((x) => setErro(x.message)) }} /> Abrir o terminal do celular sozinha quando ele chegar na rede de casa</label>
    <p className="dica" role="status">{TERMUX[m.estado]}</p>{erro && <Falha>{erro}</Falha>}</>
}
/** Outra pessoa, presa a uma cópia de um projeto. O endereço vai por mensagem, e por isso o convite segue valendo com a janela fechada. */
function Convidar({ aoGerar }: { aoGerar: (endereco: string) => void }) {
  const [aberto, setAberto] = useState(false), [nome, setNome] = useState(''), [pasta, setPasta] = useState(''), [ps, setPs] = useState<Projeto[]>([]), [erro, setErro] = useState('')
  useEffect(() => { if (aberto) pedir<Projeto[]>('projetos').then(setPs, (e) => setErro(e.message)) }, [aberto])
  if (!aberto) return <button className="botao" onClick={() => setAberto(true)}><Icone n="mais" />Convidar alguém</button>
  const gerar = async () => {
    setErro('')
    if (!nome.trim()) return setErro('Diga o nome da pessoa.')
    if (!pasta) return setErro('Escolha o projeto.')
    const g = await pedir<{ id: string }>('prepararConvidado', { nome, pasta })
    const { endereco } = await noCelular<{ endereco: string }>('convidar', { convidado: g }).catch((e) => { throw e.message === NUCLEO_ANTIGO ? new Error('Feche e abra a janela da Fay para convidar.') : e })
    setAberto(false); aoGerar(endereco)
  }
  return <div className="convidar">
    <label className="rotulo">Nome da pessoa<input className="campo" data-foco value={nome} maxLength={40} onChange={(e) => setNome(e.target.value)} /></label>
    <label className="rotulo">Só este projeto<select className="campo" value={pasta} onChange={(e) => setPasta(e.target.value)}><option value="">Escolha</option>{ps.map((p) => <option key={p.pasta} value={p.pasta}>{p.nome}</option>)}</select></label>
    <p className="dica">Ela trabalha numa cópia isolada, num ramo com o nome dela, e com a conta dela no Claude. Não vê os seus terminais, o quadro, as memórias nem os outros projetos, e não publica nada. O que você ainda não commitou não vai.</p>
    {erro && <Falha>{erro}</Falha>}
    <div className="par"><button className="botao" onClick={() => setAberto(false)}><Icone n="fechar" />Cancelar</button><Acao icone="celular" aoErro={(e) => setErro(e.message)} aoClicar={gerar}>Gerar o convite</Acao></div>
  </div>
}
type Copia = { id: string; nome: string; projeto: string; criado: number; kb: number }
/** O que ficou de quem já foi desligado. Aparece só aqui: enquanto o celular da pessoa vale, a cópia é dela. */
function Copias({ ligados, convidando }: { ligados: string[]; convidando?: string | null }) {
  const [l, setL] = useState<Copia[]>([]), [erro, setErro] = useState(''), quais = ligados.join()
  const ler = () => pedir<Copia[]>('convidados').then(setL, () => {}) // núcleo antigo não conhece
  useEffect(() => { ler() }, [quais])
  const sobram = l.filter((x) => !ligados.includes(x.id) && x.nome !== convidando); if (!sobram.length) return null
  return <><h4>Cópias de convidados</h4>
    <p className="dica">Apagar leva a cópia do projeto, as conversas e a conta da pessoa. O que ela fez e você ainda não trouxe para o projeto se perde.</p>
    {sobram.map((x) => <div key={x.id} className="par" data-copia={x.id}><span>{x.nome}, no {x.projeto}: {x.kb > 1e6 ? (x.kb / 1e6).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(x.kb / 1e3)) + ' MB'}, desde {new Date(x.criado).toLocaleDateString('pt-BR')}</span>
      <Segurar icone="descartar" aoFazer={() => { setErro(''); pedir('apagarConvidado', { convidado: x.id }).then(ler).catch((e) => setErro(e.message)) }}>Apagar tudo<small className="segure">segure</small></Segurar></div>)}
    {erro && <Falha>{erro}</Falha>}</>
}
export function CelularPreferencias() {
  const [c, setC] = useState<NoCelular | null>(null), [qr, setQr] = useState(''), [convite, setConvite] = useState(''), [erro, setErro] = useState(''), meuQr = useRef(false)
  meuQr.current = !!qr
  useEffect(() => {
    noCelular<NoCelular>('situacao').then(setC).catch((e) => setErro(e.message))
    const fora = window.fay.aoEvento((m) => { if (m.ev === 'celular') { setC(m.c); if (!m.c.pareando) { setQr(''); setConvite('') } } })
    // Fechou a janela: o QR do dono deixa de valer. O convite não, que está a caminho por mensagem.
    return () => { fora(); if (meuQr.current) noCelular('cancelarParear').catch(() => {}) }
  }, [])
  const falha = erro && <Falha>{erro}</Falha>
  if (!c) return falha || <p className="dica">Abrindo...</p>
  const mexer = (a: Partial<NoCelular>) => { setErro(''); noCelular<NoCelular>('ajustar', a).then(setC).catch((e) => setErro(e.message)) }
  if (c.endereco === '') return <p className="dica">Sem ponto de encontro. O celular precisa de um serviço seu no ar, gratuito na Cloudflare; o passo a passo está no README, em Opcionais.</p>
  return (
    <>
      <p className="dica" role="status">{c.erro || PALAVRA[c.situacao]}</p>
      {qr ? <div className="parear"><Qr texto={qr} /><div><p>No aplicativo do celular, toque em Ler o QR. A câmera do aparelho também serve: abra o endereço no Chrome.</p><p className="dica">Vale 5 minutos e para um celular só. Quem ler este QR alcança os seus terminais: não mostre a ninguém.</p>
        <button className="botao" onClick={() => { setQr(''); noCelular('cancelarParear').catch(() => {}) }}><Icone n="fechar" />Cancelar</button></div></div>
        : c.convidando ? <div className="parear">{convite && <Qr texto={convite} />}<div><p>{`Convite de ${c.convidando} aberto.`}</p><p className="dica">{convite ? 'Mande o endereço, ou mostre o QR. Vale 15 minutos e para um celular só, mesmo com esta janela fechada. Quem abrir primeiro fica com ele.' : 'O endereço só aparece uma vez. Se ele se perdeu, cancele e gere outro.'}</p>
          {convite && <Acao icone="copiar" aoErro={(e) => setErro(e.message)} aoClicar={() => pedir('copiar', convite)}>Copiar o convite</Acao>}
          <button className="botao" onClick={() => { setConvite(''); noCelular('cancelarParear').catch(() => {}) }}><Icone n="fechar" />Cancelar o convite</button></div></div>
        : <div className="convites"><Acao icone="celular" aoErro={(e) => setErro(e.message)} aoClicar={async () => { setErro(''); setQr((await noCelular<{ endereco: string }>('parear')).endereco) }}>Parear um celular</Acao>{!MAC && <Convidar aoGerar={setConvite} />}</div>}
      {falha}
      {c.aparelhos.map((a) => <div key={a.id} className="par"><span>{a.convidado ? `${a.convidado.nome}, só no ${a.convidado.projeto} (${a.nome})` : a.nome}, {a.ligado ? 'ligado agora' : a.visto ? `visto ${haQuanto(a.visto)}` : 'ainda não ligou'}</span>
        <Segurar icone="descartar" aoFazer={() => { noCelular<NoCelular>('esquecer', { id: a.id }).then(() => noCelular<NoCelular>('situacao')).then(setC).catch((e) => setErro(e.message)) }}>Desligar<small className="segure">segure</small></Segurar></div>)}
      {!MAC && <Copias ligados={c.aparelhos.flatMap((a) => a.convidado?.id ?? [])} convidando={c.convidando} />}
      {c.aparelhos.some((a) => !a.convidado) && <>
        <label className="rotulo">Avisar no celular<select className="campo" value={c.avisar} onChange={(e) => mexer({ avisar: e.target.value as NoCelular['avisar'] })}><option value="longe">Quando eu estiver longe do computador</option><option value="sempre">Sempre</option><option value="nunca">Nunca</option></select></label>
        {c.avisar === 'longe' && <label className="rotulo">{`Longe é ficar ${c.minutos} min sem mexer aqui`}<input type="range" aria-label="Minutos sem mexer" min={1} max={30} value={c.minutos} onChange={(e) => mexer({ minutos: +e.target.value })} /></label>}
        <label className="chave"><input type="checkbox" checked={c.nomes} onChange={(e) => mexer({ nomes: e.target.checked })} /> Mostrar o nome do projeto na tela bloqueada</label>
      </>}
      {!MAC && <TerminalDoCelular />}
    </>
  )
}
