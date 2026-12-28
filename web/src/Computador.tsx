import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Icone, type NomeDeIcone } from './icones'
import { Janela } from './Janelas'
import { gb, linhasDe, useMaquina } from './Monitores'
import { NUCLEO_ANTIGO, haQuanto, pedir } from './nucleo'
import { Abas, Acao, Barra, Esqueleto, Falha } from './Pecas'

type Item = { nome: string; caminho: string; kb: number; pasta: boolean; protegido: string; comando: string }
type Pasta = { quando: number; pasta: string; casa: string; kb: number; incompleto: boolean; itens: Item[]; outros: { n: number; kb: number } }
type Arquivos = { quando: number; casa: string; minimo: number; itens: Item[] }
type Jogo = { id: string; nome: string; kb: number; onde: string; comando: string; caminho?: string; protegido?: string }
type Programa = { id: string; nome: string; kb: number | null; dados: number; onde: string; comando: string }
type Cache = { id: string; nome: string; kb: number; tem: boolean; comando: string }
type Resumo = { quando: number; casa: string; livre: number | null; lixeira: { kb: number | null; comando: string }; caches: Cache[]; jogos: Jogo[]; programas: Programa[] }
type Grupo = { id: number; nasceu: number; nome: string; detalhe: string; tipo: 'seu' | 'fay' | 'sistema'; processos: number; memoria: number; processador: number | null; placa: number | null }
type Programas = { quando: number; nucleos: number; sistema: { processos: number; memoria: number }; grupos: Grupo[]; outros: { n: number; memoria: number } }
/** O que se vai fazer, à espera do clique: o comando fica à vista antes (regra 1 do projeto). */
type Pedido = { chave: string; comando: string; aviso: string; rotulo: string; fazer: () => Promise<string>; outro?: { rotulo: string; fazer: () => Promise<string> } }
type Avisar = (texto: string, tipo?: 'info' | 'falha' | 'feito') => void
type Mesa = { pedido: Pedido | null; pedir: (p: Pedido | null) => void; avisar: Avisar; aoErro: (e: Error) => void }

const num = (n: number, casas = 0) => n.toLocaleString('pt-BR', { maximumFractionDigits: casas })
const mb = (n: number) => (n < 1024 ? num(n) + ' MB' : gb(n))
/** Tamanho no disco. Abaixo de 1 MB não diz número: não é o que decide uma limpeza. */
export const tam = (kb: number | null) => (kb === null ? 'indisponível' : kb < 1024 ? 'menos de 1 MB' : mb(kb / 1024))
const ganho = (r: { liberou: number | null }) => (r.liberou === null ? 'Feito.' : r.liberou < 1 ? 'Feito. O espaço livre não mudou.' : `Feito. Liberou ${mb(r.liberou)}.`)

/** Pede ao núcleo e guarda: `de novo` mede outra vez, que a medida fica guardada por 10 minutos. */
function useDado<T>(op: string, a?: Record<string, unknown>, chave = '') {
  const [d, setD] = useState<T | null>(null), [erro, setErro] = useState(''), [vez, setVez] = useState(0), deNovo = useRef(false)
  useEffect(() => {
    let vale = true
    setD(null); setErro('')
    // Medir de novo vale para um pedido só: trocar de pasta depois volta a usar o que está guardado.
    const medir = deNovo.current; deNovo.current = false
    pedir<T>(op, { ...a, deNovo: medir }).then((x) => { if (vale) setD(x) }).catch((e: Error) => { if (vale) setErro(e.message) })
    return () => { vale = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [op, chave, vez])
  const recarregar = useCallback((medir = false) => { deNovo.current = medir; setVez((v) => v + 1) }, [])
  return { d, erro, recarregar }
}

function Confirma({ m }: { m: Mesa }) {
  const p = m.pedido!, feito = (f: () => Promise<string>) => async () => { m.avisar(await f(), 'feito'); m.pedir(null) }
  return (
    <div className="confirma" role="group" aria-label="Confirmar">
      <p>{p.aviso}</p>
      <code className="comando">{p.comando}</code>
      <div className="acoes">
        <Acao icone="descartar" className="botao perigo" aoErro={m.aoErro} aoClicar={feito(p.fazer)}>{p.rotulo}</Acao>
        {p.outro && <Acao icone="erro" className="botao perigo" aoErro={m.aoErro} aoClicar={feito(p.outro.fazer)}>{p.outro.rotulo}</Acao>}
        <button className="botao" onClick={() => m.pedir(null)}>Cancelar</button>
      </div>
    </div>
  )
}
/** Uma linha de quem ocupa: nome, tamanho, a barra contra o maior da lista e, se der, o botão que arma o pedido. */
function Peso({ m, chave, icone, nome, dica, kb, maior, diz, aoEntrar, pedido, travado }: { m: Mesa; chave: string; icone: NomeDeIcone; nome: string; dica?: string; kb: number | null; maior: number; diz?: string; aoEntrar?: () => void; pedido?: Omit<Pedido, 'chave'> & { titulo: string }; travado?: string }) {
  const armado = m.pedido?.chave === chave
  return (
    <div className="peso" title={dica}>
      {aoEntrar ? <button className="peso-nome" onClick={aoEntrar}><Icone n={icone} /><span>{nome}</span></button> : <span className="peso-nome"><Icone n={icone} /><span>{nome}</span></span>}
      <span className="medidor-valor">{diz ?? tam(kb)}</span>
      {pedido ? <button className="botao-icone" aria-label={`${pedido.titulo}: ${nome}`} title={pedido.titulo} aria-expanded={armado} onClick={() => m.pedir(armado ? null : { ...pedido, chave })}><Icone n="descartar" /></button>
        : <span className="peso-travado" title={travado}>{travado ? 'protegido' : ''}</span>}
      <div className="trilho"><i style={{ width: (maior ? Math.max(0, kb ?? 0) / maior : 0) * 100 + '%' }} /></div>
      {armado && <Confirma m={m} />}
    </div>
  )
}
const paraLixeira = (i: Item, depois: () => void) => ({
  titulo: 'Mandar para a lixeira', rotulo: 'Mandar para a lixeira', comando: i.comando,
  aviso: `${i.pasta ? 'A pasta inteira' : 'O arquivo'} vai para a lixeira, de onde dá para trazer de volta. O espaço só é liberado quando a lixeira for esvaziada.`,
  fazer: async () => { await pedir('discoApagar', { caminho: i.caminho }); depois(); return `${i.nome} foi para a lixeira. O espaço volta quando ela for esvaziada.` },
})
const Rodape = ({ quando, aoMedir, incompleto }: { quando: number; aoMedir: () => void; incompleto?: boolean }) => (
  <p className="dica medida">Medido {haQuanto(quando)}.{incompleto ? ' Alguma pasta não deixou ler: o total pode ser maior.' : ''} <button className="filtro" onClick={aoMedir}><Icone n="reiniciar" />Medir de novo</button></p>
)

function Limpeza({ m, r, recarregar }: { m: Mesa; r: Resumo; recarregar: () => void }) {
  const maior = Math.max(1, r.lixeira.kb ?? 0, ...r.caches.map((c) => c.kb))
  return (
    <div className="uso">
      <section aria-label="Lixeira"><h3><Icone n="descartar" />Lixeira</h3>
        <Peso m={m} chave="lixeira" icone="descartar" nome="O que já foi apagado" kb={r.lixeira.kb} maior={maior} pedido={r.lixeira.kb ? {
          titulo: 'Esvaziar a lixeira', rotulo: 'Esvaziar de vez', comando: r.lixeira.comando, aviso: `Apaga de vez tudo o que está na lixeira (${tam(r.lixeira.kb)}). Isto não tem volta.`,
          fazer: async () => { const x = await pedir<{ liberou: number | null }>('discoEsvaziar'); recarregar(); return ganho(x) },
        } : undefined} />
        <p className="dica">O que está na lixeira continua ocupando o disco até ela ser esvaziada.</p>
      </section>
      <section aria-label="Caches"><h3><Icone n="limpar" />Pacotes baixados que se baixam de novo</h3>
        {!r.caches.length && <p className="dica">Nenhum cache conhecido ocupando espaço.</p>}
        {r.caches.map((c) => <Peso key={c.id} m={m} chave={'cache ' + c.id} icone="limpar" nome={c.nome} kb={c.kb} maior={maior} travado={c.tem ? undefined : 'Não achei o programa que limpa este cache.'} pedido={c.tem ? {
          titulo: 'Limpar', rotulo: 'Limpar de vez', comando: c.comando, aviso: 'Apaga os pacotes guardados. Nada quebra: o que um projeto precisar é baixado de novo. Parte do espaço pode não voltar, se algum ambiente ainda usa os mesmos arquivos.',
          fazer: async () => { const x = await pedir<{ liberou: number | null }>('discoLimpar', { id: c.id }); recarregar(); return ganho(x) },
        } : undefined} />)}
        <p className="dica">O cache do Hugging Face não aparece aqui: nele ficam os modelos da voz da Fay. O resto do cache está em Pastas, dentro de .cache.</p>
      </section>
    </div>
  )
}

function Jogos({ m, r, recarregar }: { m: Mesa; r: Resumo; recarregar: () => void }) {
  const maiorJ = Math.max(1, ...r.jogos.map((j) => j.kb)), maiorP = Math.max(1, ...r.programas.map((p) => (p.kb ?? 0) + p.dados))
  return (
    <div className="uso">
      <section aria-label="Jogos"><h3><Icone n="pasta" />Jogos</h3>
        {!r.jogos.length && <p className="dica">Não achei jogo instalado pela Steam, pelo Bottles nem na pasta Games.</p>}
        {r.jogos.map((j) => j.caminho
          ? <Peso key={j.id} m={m} chave={'jogo ' + j.id} icone="pasta" nome={j.nome} dica={j.caminho} diz={`${tam(j.kb)}, ${j.onde}`} kb={j.kb} maior={maiorJ} travado={j.protegido || undefined} pedido={j.protegido ? undefined : paraLixeira({ nome: j.nome, caminho: j.caminho, kb: j.kb, pasta: true, protegido: '', comando: j.comando }, recarregar)} />
          : <Peso key={j.id} m={m} chave={'jogo ' + j.id} icone="pasta" nome={j.nome} diz={`${tam(j.kb)}, ${j.onde}`} kb={j.kb} maior={maiorJ} pedido={{
            titulo: 'Desinstalar pela Steam', rotulo: 'Abrir a desinstalação', comando: j.comando, aviso: 'Abre a Steam na tela de desinstalar este jogo. Quem apaga é ela, e é lá que se confirma.',
            fazer: async () => { await pedir('discoJogo', { id: j.id }); return 'A Steam abriu a desinstalação. Depois de confirmar lá, meça de novo aqui.' },
          }} />)}
        <p className="dica">O tamanho dos jogos da Steam é o que ela informa, sem os arquivos de compatibilidade.</p>
      </section>
      <section aria-label="Programas"><h3><Icone n="computador" />Programas instalados pelo Flatpak</h3>
        {!r.programas.length && <p className="dica">Nenhum programa do Flatpak.</p>}
        {r.programas.map((p) => <Peso key={p.id} m={m} chave={'programa ' + p.id} icone="computador" nome={p.nome} dica={p.id} kb={(p.kb ?? 0) + p.dados} maior={maiorP} diz={`${p.kb === null ? 'programa sem tamanho informado' : tam(p.kb)}${p.dados >= 1024 ? ' e ' + tam(p.dados) + ' de dados' : ''}`} pedido={{
          titulo: 'Desinstalar', rotulo: 'Desinstalar', comando: p.comando, aviso: `Tira o programa. Os dados dele${p.dados >= 1024 ? ` (${tam(p.dados)})` : ''} ficam, e dá para instalar de novo pela loja.`,
          fazer: async () => { const x = await pedir<{ liberou: number | null }>('discoPrograma', { id: p.id }); recarregar(); return ganho(x) },
        }} />)}
      </section>
    </div>
  )
}

function MaioresArquivos({ m }: { m: Mesa }) {
  const a = useDado<Arquivos>('discoArquivos'), d = a.d
  if (a.erro) return <Falha>{a.erro}</Falha>
  if (!d) return <><Esqueleto linhas={8} dizer="Procurando os maiores arquivos" /><p className="dica">A primeira busca pode levar mais de um minuto.</p></>
  return (
    <section aria-label="Maiores arquivos">
      {!d.itens.length && <p className="dica">Nenhum arquivo acima de {d.minimo} MB.</p>}
      {d.itens.map((i) => <Peso key={i.caminho} m={m} chave={i.caminho} icone="documento" nome={i.nome} dica={i.protegido || i.caminho} diz={`${tam(i.kb)}, em ${i.caminho.slice(d.casa.length + 1, -i.nome.length - 1) || 'pasta pessoal'}`} kb={i.kb} maior={d.itens[0]?.kb ?? 1} travado={i.protegido || undefined} pedido={i.protegido ? undefined : paraLixeira(i, () => a.recarregar())} />)}
      <Rodape quando={d.quando} aoMedir={() => a.recarregar(true)} />
    </section>
  )
}
function Pastas({ m }: { m: Mesa }) {
  const [onde, setOnde] = useState<string | null>(null), [ver, setVer] = useState<'pasta' | 'arquivos'>('pasta')
  const p = useDado<Pasta>('discoPasta', onde ? { pasta: onde } : {}, onde ?? '')
  const ir = (x: string | null) => { m.pedir(null); setOnde(x) }
  const d = p.d, casa = d?.casa ?? '', partes = d && d.pasta !== casa ? d.pasta.slice(casa.length + 1).split('/') : []
  return (
    <div className="uso">
      <div className="acoes" role="group" aria-label="O que ver">
        <button className="filtro" aria-pressed={ver === 'pasta'} onClick={() => { m.pedir(null); setVer('pasta') }}><Icone n="pasta" />Por pasta</button>
        <button className="filtro" aria-pressed={ver === 'arquivos'} onClick={() => { m.pedir(null); setVer('arquivos') }}><Icone n="documento" />Maiores arquivos</button>
      </div>
      {ver === 'arquivos' ? <MaioresArquivos m={m} /> : <section aria-label="Pastas">
        <nav className="migalhas" aria-label="Onde estou">
          <button className="filtro" disabled={!partes.length} onClick={() => ir(null)}><Icone n="casa" />Pasta pessoal</button>
          {partes.map((n, i) => <button key={i} className="filtro" disabled={i === partes.length - 1} onClick={() => ir(casa + '/' + partes.slice(0, i + 1).join('/'))}>{n}</button>)}
          {d && <b className="medidor-valor">{tam(d.kb)}</b>}
        </nav>
        {p.erro ? <Falha>{p.erro}</Falha> : !d ? <><Esqueleto linhas={8} dizer="Medindo a pasta" /><p className="dica">A primeira medida de uma pasta grande pode levar mais de um minuto.</p></> : <>
          {!d.itens.length && <p className="dica">Pasta vazia.</p>}
          {d.itens.map((i) => <Peso key={i.caminho} m={m} chave={i.caminho} icone={i.pasta ? 'pasta' : 'documento'} nome={i.nome} dica={i.protegido || i.caminho} kb={i.kb} maior={d.itens[0]?.kb ?? 1} aoEntrar={i.pasta ? () => ir(i.caminho) : undefined} travado={i.protegido || undefined} pedido={i.protegido ? undefined : paraLixeira(i, () => p.recarregar())} />)}
          {d.outros.n > 0 && <p className="dica">E mais {num(d.outros.n)} itens menores, que somam {tam(d.outros.kb)}.</p>}
          <Rodape quando={d.quando} incompleto={d.incompleto} aoMedir={() => p.recarregar(true)} />
        </>}
      </section>}
    </div>
  )
}

/** Mede de 4 em 4 segundos, só com a aba à vista e depois que a anterior respondeu. */
function useProgramas() {
  const [d, setD] = useState<Programas | null>(null), [erro, setErro] = useState(''), [vez, setVez] = useState(0)
  useEffect(() => {
    let vale = true, falhas = 0, relogio: ReturnType<typeof setTimeout>
    const f = async () => {
      if (!document.hidden) try { const x = await pedir<Programas>('processos'); falhas = 0; if (vale) { setD(x); setErro('') } } catch (e) {
        const t = (e as Error).message, antigo = t === NUCLEO_ANTIGO
        if (vale && (antigo || ++falhas >= 3)) { setD(null); setErro(t) }
      }
      if (vale) relogio = setTimeout(f, 4000)
    }
    f()
    return () => { vale = false; clearTimeout(relogio) }
  }, [vez])
  return { d, erro, jaJa: () => setTimeout(() => setVez((v) => v + 1), 600) }
}
function ProgramasAbertos({ m }: { m: Mesa }) {
  const { d, erro, jaJa } = useProgramas(), maq = useMaquina(5000), [busca, setBusca] = useState('')
  if (erro) return <Falha>{erro}</Falha>
  const comPlaca = d?.grupos.some((g) => g.placa !== null), colunas = comPlaca ? 5 : 4, q = busca.trim().toLowerCase()
  // Sem busca, os 30 que mais pesam; com ela, todos os que têm o texto no nome ou no comando.
  const todos = d?.grupos ?? [], vistos = q ? todos.filter((g) => (g.nome + ' ' + g.detalhe).toLowerCase().includes(q)) : todos.slice(0, 30), fora = q ? [] : todos.slice(30)
  const encerrar = (g: Grupo, forcar: boolean) => async () => { const r = await pedir<{ n: number; nome: string }>('encerrarPrograma', { id: g.id, nasceu: g.nasceu, forcar }); jaJa(); return forcar ? `${r.nome} foi encerrado à força.` : `Pedi para ${r.nome} sair. Se continuar na lista, use Forçar.` }
  return (
    <div className="uso">
      <section aria-label="Programas abertos"><h3><Icone n="computador" />Quem está usando a memória e o processador</h3>
        <input type="search" className="campo" aria-label="Procurar programa" placeholder="Procurar programa pelo nome" value={busca} onChange={(e) => { m.pedir(null); setBusca(e.target.value) }} />
        {!d ? <Esqueleto linhas={8} dizer="Medindo" /> : <table className="partes programas">
          <thead><tr><th scope="col">Programa</th><th scope="col" title={`100% é um núcleo do processador inteiro; este computador tem ${d.nucleos}`}>Processador</th><th scope="col" title="Inclui o que o sistema já mandou para o disco">Memória</th>{comPlaca && <th scope="col">Placa de vídeo</th>}<th scope="col"><span className="so-leitor">Encerrar</span></th></tr></thead>
          <tbody>
            {vistos.map((g) => {
              const chave = `programa ${g.id} ${g.nasceu}`, armado = m.pedido?.chave === chave
              return [
                <tr key={chave}><th scope="row" title={g.detalhe}>{g.nome}{g.processos > 1 && <small> {g.processos} processos</small>}</th><td>{g.processador === null ? 'medindo' : num(g.processador, 1) + '%'}</td><td>{g.memoria < 1 ? 'menos de 1 MB' : mb(g.memoria)}</td>{comPlaca && <td>{g.placa ? mb(g.placa) : ''}</td>}
                  <td>{g.tipo === 'seu' ? <button className="botao-icone" aria-label={'Encerrar ' + g.nome} title="Encerrar" aria-expanded={armado} onClick={() => m.pedir(armado ? null : {
                    chave, comando: `kill ${g.id}`, rotulo: 'Encerrar', fazer: encerrar(g, false), outro: { rotulo: 'Forçar', fazer: encerrar(g, true) },
                    aviso: `Pede para ${g.nome} sair${g.processos > 1 ? `, com os ${g.processos} processos dele` : ''}. Forçar encerra na hora, e o que não foi salvo nele se perde.`,
                  })}><Icone n="parar" /></button> : <span className="peso-travado" title={g.tipo === 'fay' ? g.detalhe : 'Faz parte da sessão do sistema: encerrar derrubaria a tela ou o som.'}>{g.tipo === 'fay' ? 'FAY' : 'sistema'}</span>}</td></tr>,
                armado && <tr key={chave + ' c'}><td colSpan={colunas}><Confirma m={m} /></td></tr>,
              ]
            })}
            {q && !vistos.length && <tr><th scope="row">Nenhum programa com esse nome.</th><td colSpan={colunas - 1} /></tr>}
            {fora.length + d.outros.n > 0 && <tr><th scope="row" title="Procure pelo nome para ver um deles">Outros {fora.length + d.outros.n} programas</th><td /><td>{mb(fora.reduce((t, g) => t + g.memoria, d.outros.memoria))}</td>{comPlaca && <td />}<td /></tr>}
            {!q && d.sistema.processos > 0 && <tr><th scope="row" title="Processos de outros usuários, como o administrador. Daqui não se encerram.">Sistema, {d.sistema.processos} processos</th><td /><td>{mb(d.sistema.memoria)}</td>{comPlaca && <td />}<td /></tr>}
          </tbody>
        </table>}
      </section>
      {maq?.memoria.cache !== undefined && <section aria-label="Memória"><h3><Icone n="memoria" />Sobre a memória</h3>
        <p className="dica">{gb(maq.memoria.total - maq.memoria.usado)} livres de {gb(maq.memoria.total)}. Desses, {gb(maq.memoria.cache)} estão emprestados como cache de arquivos: o sistema devolve sozinho quando um programa pede, e limpar à mão não rende nada. O que libera memória é encerrar programa.</p>
        {maq.memoria.troca && maq.memoria.troca.total > 0 && <p className="dica">Memória no disco (troca): {mb(maq.memoria.troca.usado)} de {gb(maq.memoria.troca.total)}.{maq.memoria.troca.usado > 2048 ? ' Com tanto na troca, o computador fica lento ao voltar para um programa parado.' : ''}</p>}
      </section>}
    </div>
  )
}

function Geral({ r, erro, ir }: { r: Resumo | null; erro: string; ir: (a: Aba) => void }) {
  const maq = useMaquina(3000)
  const soma = r ? (r.lixeira.kb ?? 0) + r.caches.filter((c) => c.tem).reduce((s, c) => s + c.kb, 0) : 0
  return (
    <div className="uso">
      <section aria-label="Medidas"><h3><Icone n="computador" />Agora</h3>
        {!maq ? <Esqueleto linhas={4} dizer="Medindo" /> : <>
          {linhasDe(maq).map((l) => <Barra key={l.id} nome={l.inteiro} valor={l.valor} diz={l.detalhe} />)}
          {!maq.placa && <p className="dica">Sem placa NVIDIA para medir.</p>}
          {maq.placa && maq.placa.total - maq.placa.usado < 1800 && <p className="dica">Com {gb(maq.placa.total - maq.placa.usado)} livres na placa, um modelo leve pode assumir a escuta: mais lento e com mais erros.</p>}
        </>}
      </section>
      <section aria-label="O que dá para liberar"><h3><Icone n="limpar" />O que dá para liberar</h3>
        {erro ? <Falha>{erro}</Falha> : !r ? <Esqueleto linhas={3} dizer="Medindo o disco" /> : <>
          <p>{soma >= 1024 ? <>Perto de <b>{tam(soma)}</b> sem perder nada seu: {tam(r.lixeira.kb)} na lixeira e {tam(soma - (r.lixeira.kb ?? 0))} em pacotes que se baixam de novo.</> : 'Lixeira e caches estão vazios.'}</p>
          {r.jogos[0] && <p className="dica">O maior jogo é {r.jogos[0].nome}, com {tam(r.jogos[0].kb)}.</p>}
          <div className="acoes"><button className="botao" onClick={() => ir('limpeza')}><Icone n="limpar" />Limpeza</button><button className="botao" onClick={() => ir('jogos')}><Icone n="jogo" />Jogos e programas</button><button className="botao" onClick={() => ir('pastas')}><Icone n="buscar" />Ver por pasta</button></div>
        </>}
      </section>
    </div>
  )
}

type Aba = 'geral' | 'limpeza' | 'jogos' | 'pastas' | 'programas'
const ABAS = [['geral', 'Resumo', 'computador'], ['limpeza', 'Limpeza', 'limpar'], ['jogos', 'Jogos e programas', 'jogo'], ['pastas', 'Pastas', 'pasta'], ['programas', 'Abertos agora', 'janelas']] as const
export function ComputadorJanela({ aoFechar, aoErro, avisar }: { aoFechar: () => void; aoErro: (e: Error) => void; avisar: Avisar }) {
  const [aba, setAba] = useState<Aba>(() => (ABAS.find(([a]) => a === localStorage.getItem('fay.computadorAba'))?.[0] ?? 'geral'))
  const [pedido, setPedido] = useState<Pedido | null>(null)
  const r = useDado<Resumo>('discoResumo'), m: Mesa = { pedido, pedir: setPedido, avisar, aoErro }
  const ver = (a: Aba) => { setPedido(null); setAba(a); localStorage.setItem('fay.computadorAba', a) }
  let corpo: ReactNode
  if (aba === 'geral') corpo = <Geral r={r.d} erro={r.erro} ir={ver} />
  else if (aba === 'pastas') corpo = <Pastas m={m} />
  else if (aba === 'programas') corpo = <ProgramasAbertos m={m} />
  else if (r.erro) corpo = <Falha>{r.erro}</Falha>
  else if (!r.d) corpo = <Esqueleto linhas={6} dizer="Medindo o disco" />
  else corpo = <>{aba === 'limpeza' ? <Limpeza m={m} r={r.d} recarregar={() => r.recarregar()} /> : <Jogos m={m} r={r.d} recarregar={() => r.recarregar()} />}<Rodape quando={r.d.quando} aoMedir={() => r.recarregar(true)} /></>
  return (
    <Janela titulo="Computador" larga aoFechar={aoFechar}>
      <Abas className="abas" role="tablist">{ABAS.map(([a, nome, i]) => <button key={a} role="tab" aria-selected={aba === a} onClick={() => ver(a)}><Icone n={i} />{nome}</button>)}</Abas>
      {corpo}
    </Janela>
  )
}
