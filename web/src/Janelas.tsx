import { MAC } from './mac'
import { CamposDoDono, type Dono } from './Dono'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Icone, type NomeDeIcone } from './icones'
import { NaoVoltam } from './Atualizar'
import { Abas, Esqueleto, Segurar } from './Pecas'
import { haQuanto, iconeDoTipo, pedir, type Conversa, type Projeto, type ProjetoListado, type TerminalDados } from './nucleo'
import { MONITORES } from './Monitores'
import { TEMAS, type Preferencias } from './preferencias'
import { CelularPreferencias } from './Celular'
import { empilhar } from './camada'

function despedir(d: HTMLDialogElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const r = d.getBoundingClientRect(), veu = document.createElement('div'), copia = document.createElement('div')
  veu.className = 'despedida'; veu.inert = true; copia.className = d.className
  Object.assign(copia.style, { position: 'absolute', left: r.x + 'px', top: r.y + 'px', width: r.width + 'px', height: r.height + 'px', maxHeight: 'none' })
  copia.append(...(d.cloneNode(true) as HTMLElement).childNodes); copia.querySelectorAll('iframe, .avisos').forEach((x) => x.remove())
  veu.append(copia); document.body.append(veu); setTimeout(() => veu.remove(), 200)
}
/** Janela modal pelo <dialog> do navegador: foco preso e Esc vêm prontos. O foco inicial vai em data-foco:
    o autoFocus do React age antes do showModal, que o joga no primeiro botão (o de fechar). */
export function Janela({ titulo, aoFechar, children, larga, imensa, extra }: { titulo: string; extra?: ReactNode; aoFechar: () => void; children: ReactNode; larga?: boolean; imensa?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), sair = useRef(() => {})
  // Fecha na hora, para o teclado voltar já ao terminal; quem esmaece é uma cópia sem vida, feita ao sair por qualquer caminho.
  useLayoutEffect(() => { const d = ref.current!; return () => { despedir(d); sair.current() } }, [])
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); sair.current = empilhar(d); d.querySelector<HTMLElement>('[data-foco]')?.focus() }, [])
  return (
    <dialog ref={ref} className={'janela' + (larga ? ' larga' : '') + (imensa ? ' imensa' : '')} aria-label={titulo} onClose={aoFechar} onMouseDown={(e) => { if (e.target === ref.current) aoFechar() }}>
      <div className="janela-corpo">
        <header><h2>{titulo}</h2>{extra}<button className="botao-icone" aria-label="Fechar" onClick={aoFechar}><Icone n="fechar" /></button></header>
        {children}
      </div>
    </dialog>
  )
}

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export type Pedido = { pasta: string; tipo?: string; puro?: boolean; emCasa?: boolean; conversa?: string; titulo?: string; pedido?: string }

type Especie = { id: string; nome: string; dica: string }
/** O Claude já aparece enquanto a lista dos outros não chega. */
const CLAUDES: Especie[] = [{ id: 'claude', nome: 'Claude', dica: '' }, { id: 'puro', nome: 'Claude puro', dica: 'Igual ao do seu terminal: sem o quadro e a busca da FAY.' }]
export function NovoTerminal({ aoAbrir, aoFechar, comeco = 'projeto', projeto }: { projeto?: Projeto; aoAbrir: (p: Pedido) => Promise<void>; aoFechar: () => void; comeco?: 'projeto' | 'conversa' }) {
  const [aba, setAba] = useState(comeco)
  const [busca, setBusca] = useState(''), [soDele, setSoDele] = useState(!!projeto)
  const [tipo, setTipo] = useState('claude')
  const [especies, setEspecies] = useState(CLAUDES)
  const [emCasa, setEmCasa] = useState(false)
  const [projetos, setProjetos] = useState<ProjetoListado[] | null>(null)
  const [conversas, setConversas] = useState<Conversa[] | null>(null)
  const [erro, setErro] = useState('')
  const [abrindo, setAbrindo] = useState(false)
  const [casa, setCasa] = useState('')
  useEffect(() => {
    pedir<Especie[]>('agentes').then((l) => setEspecies([...CLAUDES, ...l.filter((a) => a.id !== 'claude')])).catch(() => {})
    pedir<ProjetoListado[]>('projetos').then(setProjetos).catch((e) => setErro(e.message))
    pedir<{ casa: string }>('estado').then((e) => setCasa(e.casa)).catch(() => {})
  }, [])
  useEffect(() => { if (aba === 'conversa') pedir<Conversa[]>('conversas').then(setConversas).catch((e) => setErro(e.message)) }, [aba])
  const q = semAcento(busca.trim())
  const ps = useMemo(() => projetos?.filter((p) => semAcento(p.nome + ' ' + p.pasta.split('/').pop()).includes(q)), [projetos, q])
  const cs = useMemo(() => conversas?.filter((c) => (!soDele || (c.projeto || c.cwd) === projeto?.pasta) && semAcento(c.titulo + ' ' + (c.projeto || c.cwd)).includes(q)).slice(0, 80), [conversas, q, soDele, projeto])
  const abrir = async (p: Pedido) => {
    if (abrindo) return
    setAbrindo(true); setErro('')
    try { await aoAbrir(p) } catch (e) { setErro((e as Error).message); setAbrindo(false) }
  }
  const doProjeto = (pasta: string) => abrir({ pasta, tipo: tipo === 'puro' ? 'claude' : tipo, puro: tipo === 'puro', emCasa: tipo === 'claude' && emCasa })
  const daConversa = (c: Conversa) => abrir({ pasta: c.projeto || c.cwd, conversa: c.id })
  const primeiro = () => { if (aba === 'projeto') { if (ps?.[0]) doProjeto(ps[0].pasta) } else { const c = cs?.find((x) => !x.aberta); if (c) daConversa(c) } }

  return (
    <Janela titulo="Novo terminal" aoFechar={aoFechar} larga>
      <Abas className="abas" role="tablist">
        <button role="tab" aria-selected={aba === 'projeto'} onClick={() => setAba('projeto')}><Icone n="pasta" />Começar num projeto</button>
        <button role="tab" aria-selected={aba === 'conversa'} onClick={() => setAba('conversa')}><Icone n="historico" />Retomar conversa</button>
      </Abas>
      <input data-foco className="campo" type="search" placeholder={aba === 'projeto' ? 'Buscar projeto' : 'Buscar conversa'} aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') primeiro() }} />
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="lista">
        {aba === 'projeto' && <>
          {!ps && !erro && <Esqueleto linhas={9} dizer="Lendo os projetos" />}
          {ps?.map((p) => (
            <button key={p.pasta} className="linha" disabled={abrindo} onClick={() => doProjeto(p.pasta)} style={{ '--cor': p.cor || 'var(--line)' } as object}>
              <i className="ponto" /><b>{p.nome}</b><small>{p.usado ? 'usado ' + haQuanto(p.usado) : p.pasta.replace(casa, '~')}</small>
            </button>
          ))}
          {ps?.length === 0 && <p className="vazio">Nenhum projeto com esse nome.</p>}
        </>}
        {aba === 'conversa' && <>
          {projeto && <button className="filtro" aria-pressed={soDele} style={{ '--cor': projeto.cor } as object} onClick={() => setSoDele(!soDele)}><i className="ponto" />Só de {projeto.nome}</button>}
          {!cs && !erro && <Esqueleto linhas={9} dizer="Lendo as conversas" />}
          {cs?.map((c) => (
            <button key={c.id} className="linha" disabled={abrindo || c.aberta} onClick={() => daConversa(c)}>
              <Icone n="historico" /><b>{c.titulo}</b><small>{c.aberta ? 'aberta em outro terminal: feche lá para trazer' : [(c.projeto || c.cwd).split('/').pop(), haQuanto(c.mexido)].join(' · ')}</small>
            </button>
          ))}
          {cs?.length === 0 && <p className="vazio">Nenhuma conversa encontrada.</p>}
        </>}
      </div>
      {aba === 'projeto' && <footer>
        <Abas className="abas pequenas" role="radiogroup" aria-label="Tipo">
          {especies.map(({ id, nome }) => <button key={id} role="radio" aria-checked={tipo === id} onClick={() => setTipo(id)}><Icone n={id === 'puro' ? 'puro' : iconeDoTipo({ tipo: id })} />{nome}</button>)}
        </Abas>
        {especies.map(({ id, dica }) => id === tipo && dica && <p key={id} className="dica">{dica}</p>)}
        {tipo === 'claude' && <label className="chave" title="As memórias do Claude ficam presas à pasta em que ele abre. Ligado, ele abre na sua pasta pessoal, com as memórias de lá, e é avisado de qual é o projeto."><input type="checkbox" checked={emCasa} onChange={(e) => setEmCasa(e.target.checked)} /> Usar as memórias da pasta pessoal</label>}
        <div className="acoes"><button className="botao" onClick={async () => { const p = await pedir<string | null>('escolherPasta'); if (p) doProjeto(p) }}><Icone n="pasta" />Outra pasta</button><button className="botao" disabled={!casa} title="Abre na sua pasta pessoal" onClick={() => doProjeto(casa)}><Icone n="casa" />Sem projeto</button></div>
      </footer>}
    </Janela>
  )
}

export function EditarProjeto({ projeto, cores, aoFechar, mudar }: { projeto: Projeto; cores: string[]; aoFechar: () => void; mudar: (a: { nome?: string; cor?: string }) => void }) {
  const [nome, setNome] = useState(projeto.nome)
  const [cor, setCor] = useState(projeto.cor)
  return (
    <Janela titulo="Projeto" aoFechar={() => { if (nome !== projeto.nome) mudar({ nome }); aoFechar() }}>
      <label className="rotulo">Nome<input className="campo" value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} /></label>
      <div className="rotulo">Cor
        <div className="cores">
          {cores.map((c) => <button key={c} className="cor" aria-label={'Cor ' + c} aria-pressed={c === cor} style={{ background: c }} onClick={() => { setCor(c); mudar({ cor: c }) }} />)}
          <input type="color" aria-label="Outra cor" value={cor} onChange={(e) => { setCor(e.target.value); mudar({ cor: e.target.value }) }} />
        </div>
      </div>
      <p className="dica">{projeto.pasta}</p>
    </Janela>
  )
}

const Titulo = ({ n, children }: { n: NomeDeIcone; children: ReactNode }) => <h3><Icone n={n} />{children}</h3>
export function PreferenciasJanela({ dono, aoMudarDono, perde, p, mudar, copia, versao, aoReiniciar, aoFechar, aoAbrirFay }: { dono?: Dono; aoMudarDono: (d: Dono) => void; perde: TerminalDados[]; aoAbrirFay: () => void; p: Preferencias; mudar: (p: Preferencias) => void; copia?: { ultima: string | null; erro: string | null }; versao: string; aoReiniciar: () => void; aoFechar: () => void }) {
  const [wayland, setWayland] = useState(false), [tecla, setTecla] = useState(true)
  // Só pergunta no Wayland: chamar de novo reinicia quem observa a tecla.
  useEffect(() => { pedir<boolean>('wayland').then((w) => { setWayland(w); if (w && p.tecla) pedir<boolean>('teclaDaFay', true).then(setTecla) }).catch(() => {}) }, [p.tecla])
  const [erro, setErro] = useState('')
  const [especies, setEspecies] = useState(CLAUDES), [pastas, setPastas] = useState<ProjetoListado[]>([])
  useEffect(() => {
    if (p.aoAbrir !== 'terminal') return
    pedir<Especie[]>('agentes').then((l) => setEspecies([...CLAUDES, ...l.filter((a) => a.id !== 'claude')])).catch(() => {})
    pedir<ProjetoListado[]>('projetos').then(setPastas).catch((e) => setErro(e.message))
  }, [p.aoAbrir])
  return (
    <Janela titulo="Preferências" aoFechar={aoFechar}>
      {dono && <><Titulo n="nota">Você</Titulo><CamposDoDono dono={dono} aoMudar={aoMudarDono} salvar="Guardar" /></>}
      <Titulo n="casa">Ao abrir</Titulo>
      <label className="rotulo">Começar com
        <select className="campo" aria-label="Começar com" value={p.aoAbrir} onChange={(e) => mudar({ ...p, aoAbrir: e.target.value as Preferencias['aoAbrir'] })}><option value="conversa">A conversa com a Fay, de microfone fechado</option><option value="terminal">Um terminal</option><option value="antes">Como deixei</option></select>
      </label>
      {p.aoAbrir === 'terminal' && <div className="par">
        <label className="rotulo">Agente<select className="campo" aria-label="Agente do começo" value={p.inicioTipo} onChange={(e) => mudar({ ...p, inicioTipo: e.target.value })}>{especies.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select></label>
        <label className="rotulo">Onde<select className="campo" aria-label="Pasta do começo" value={p.inicioPasta} onChange={(e) => mudar({ ...p, inicioPasta: e.target.value })}><option value="">Pasta pessoal</option>{p.inicioPasta && !pastas.some((x) => x.pasta === p.inicioPasta) && <option value={p.inicioPasta}>{p.inicioPasta.split('/').pop()}</option>}{pastas.map((x) => <option key={x.pasta} value={x.pasta}>{x.nome}</option>)}</select></label></div>}
      <Titulo n="aparencia">Aparência</Titulo>
      <label className="rotulo">Tema
        <select className="campo" value={p.tema} onChange={(e) => mudar({ ...p, tema: e.target.value })}>{TEMAS.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
      </label>
      <label className="rotulo em-linha">Cor de destaque<input type="color" value={p.destaque} onChange={(e) => mudar({ ...p, destaque: e.target.value })} /></label>
      <label className="rotulo">Letra do terminal: {p.letra} px<input type="range" min={10} max={22} value={p.letra} onChange={(e) => mudar({ ...p, letra: +e.target.value })} /></label>
      <label className="chave"><input type="checkbox" checked={p.avisos} onChange={(e) => mudar({ ...p, avisos: e.target.checked })} /> Avisar na área de trabalho quando um terminal esperar por mim</label>
      <label className="chave"><input type="checkbox" checked={p.sombra} onChange={(e) => mudar({ ...p, sombra: e.target.checked })} /> Sombra dura nos botões, terminais e cartões</label>
      <label className="chave"><input type="checkbox" checked={p.paginasVivas} onChange={(e) => mudar({ ...p, paginasVivas: e.target.checked })} /> Páginas do quadro sempre vivas. Desligado, só com o mouse em cima; ligado, as animadas pesam no processador</label>
      <label className="chave"><input type="checkbox" checked={p.anel} onChange={(e) => mudar({ ...p, anel: e.target.checked })} /> Mostrar o anel no canto da tela quando ela fala ou ouve</label>
      <label className="rotulo">{`Segurar ${p.segurar.toLocaleString('pt-BR')} s para fechar vários terminais, descartar gravação ou reiniciar`}<input type="range" aria-label="Tempo de segurar" min={0.4} max={2} step={0.2} value={p.segurar} onChange={(e) => mudar({ ...p, segurar: +e.target.value })} /></label>
      {!MAC && <Titulo n="computador">Barras do computador na lateral</Titulo>}
      {!MAC && MONITORES.map(([id, n]) => <label key={id} className="chave"><input type="checkbox" checked={p.monitores.includes(id)} onChange={(e) => mudar({ ...p, monitores: MONITORES.map(([x]) => x).filter((x) => (x === id ? e.target.checked : p.monitores.includes(x))) })} /> {n}</label>)}
      <Titulo n="agentes">Agentes</Titulo>
      <label className="rotulo">{p.somem ? `Subagente parado some da árvore depois de ${p.somem} min` : 'Subagente parado fica na árvore enquanto houver registro dele (6 h)'}<input type="range" aria-label="Tempo que um subagente parado continua na árvore" min={0} max={60} step={5} value={p.somem} onChange={(e) => mudar({ ...p, somem: +e.target.value })} /></label>
      <Titulo n="microfone">Botão de falar</Titulo>
      {!MAC && <label className="chave"><input type="checkbox" checked={p.tecla} onChange={(e) => mudar({ ...p, tecla: e.target.checked })} /> O Ctrl da direita é o botão da Fay, em qualquer programa</label>}
      {wayland && p.tecla && !tecla && <p className="dica">Neste computador o sistema não deixa a FAY ver essa tecla. Para liberar, rode no terminal, na pasta da FAY: pkexec bash "$PWD/tools/liberar-tecla.sh". O comando explica o risco antes.</p>}
      {wayland ? <p className="dica">Com a FAY atrás, Ctrl+Alt+Espaço fala e Ctrl+Alt+G grava a tela. Aqui quem cuida deles é o sistema: para trocar, use Teclado, Atalhos personalizados, nas configurações do COSMIC.</p> : <label className="chave"><input type="checkbox" checked={p.global} onChange={(e) => mudar({ ...p, global: e.target.checked })} /> Atalhos com a FAY atrás: Ctrl+Alt+Espaço fala, Ctrl+Alt+G grava a tela</label>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <Titulo n="nucleo">A Fay</Titulo>
      <p className="dica">A voz, o ouvido e a conta dela no Covil agora se ajustam na central da Fay, que abre pela espada do topo.</p>
      <button className="botao" onClick={aoAbrirFay}><Icone n="nucleo" />Abrir a central da Fay</button>
      <Titulo n="celular">Celular</Titulo>
      <CelularPreferencias />
      <Titulo n="teclado">Atalhos</Titulo>
      <dl className="atalhos">
        {MAC && <><dt>Command</dt><dd>vale no lugar do Ctrl nos atalhos abaixo, menos com Tab</dd></>}
        {!MAC && <><dt>Ctrl da direita</dt><dd>um toque começa a ouvir, outro envia; ou segure e solte. Por exemplo: "Jardim, deixa o pincel macio" ou "abre um terminal com Claude Code puro no Jardim"</dd></>}<dt>Ctrl+Shift+K</dt><dd>modo conversa; por voz, "vamos conversar"</dd><dt>Ctrl+Shift+F</dt><dd>buscar no passado</dd><dt>Ctrl+Shift+U</dt><dd>uso e cotas</dd>{!MAC && <><dt>Ctrl+Shift+D</dt><dd>computador: disco, limpeza e programas abertos; por voz, "abre o computador"</dd></>}<dt>Ctrl+Shift+A</dt><dd>agentes e subagentes; por voz, "abre os agentes"</dd><dt>Ctrl+Shift+T</dt><dd>novo terminal</dd><dt>Ctrl+Shift+J</dt><dd>ir a quem espera você</dd>
        <dt>Ctrl+Tab</dt><dd>próximo terminal</dd><dt>Ctrl+Shift+M</dt><dd>foco ou mosaico</dd><dt>Ctrl+Shift+B</dt><dd>terminais, dividido, quadro ou imagens</dd><dt>Ctrl+Shift+L</dt><dd>recolher ou abrir a lateral</dd><dt>Shift+Enter</dt><dd>pular linha no pedido</dd>
        <dt>Na lista de terminais</dt><dd>Ctrl+clique soma um, Shift+clique pega o intervalo, Ctrl+A escolhe todos os que estão à vista, Delete fecha os escolhidos e Esc desfaz a escolha; o botão direito abre o menu</dd>
        <dt>No quadro</dt><dd>Ctrl+V põe print, arquivo, link ou texto onde está o mouse; arrastar no vazio seleciona, e Shift soma; Ctrl+A, C, X, D e Delete valem para o grupo; o botão direito no grupo colapsa todos em um cartão, e Expandir devolve cada um ao lugar; Ctrl+Z desfaz e Ctrl+Shift+Z refaz; setas pulam para o bloco ao lado, e com Alt movem o escolhido (Alt+Shift, mais longe); com um cartão ampliado, setas para os lados trocam de cartão. Para andar pelo quadro: roda, botão do meio, ou espaço e arrastar</dd>
      </dl>
      <Titulo n="nucleo">Núcleo</Titulo>
      <p className="dica">Versão {versao}. Os terminais moram nele e seguem vivos com a janela fechada. Reiniciar encerra todos na hora, sem esperar ninguém; as conversas ficam guardadas para retomar.</p>
      <NaoVoltam ts={perde} />
      <p className="dica">{copia?.erro ? 'A cópia de segurança falhou: ' + copia.erro : copia?.ultima ? `Última cópia do gosto e do quadro: ${copia.ultima.split('-').reverse().join('/')}, neste mesmo disco.` : 'Ainda sem cópia de segurança.'}</p>
      <Segurar icone="reiniciar" aoFazer={aoReiniciar}>Reiniciar o núcleo<small className="segure">segure</small></Segurar>
    </Janela>
  )
}
