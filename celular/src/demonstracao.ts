// "Mostrar": projetos de mentira que se mexem sozinhos, para outras pessoas verem. Nada daqui alcança um computador.
import type { Cartao, Computador, Dados, Fala, Terminal } from './central'

type Evento = { ev: string } & Record<string, unknown>
const PC = 'demonstracao'
const P = { jogo: { pasta: '/d/jogo', nome: 'Jogo da Taverna', cor: '#b48cff' }, cafe: { pasta: '/d/cafe', nome: 'Site do Café', cor: '#6fb5ff' }, planta: { pasta: '/d/planta', nome: 'Robô de Plantas', cor: '#4fd6a5' } }
const RESPOSTAS = ['Feito. Troquei e testei: as três telas continuam no lugar.', 'Pronto. Ficou mais simples do que parecia, o que é suspeito.', 'Terminei. Rodei os testes duas vezes, por desconfiança.']
const ARTE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 700"><rect width="600" height="700" fill="#160a2b"/><circle cx="300" cy="190" r="70" fill="#f2b45c"/><path d="M0 520h600v180H0z" fill="#3a1a5c"/><path d="M90 520V330l110-90 110 90v190z" fill="#6a2c8f"/><path d="M200 520V400h60v120zM120 360h50v50h-50z" fill="#f2b45c"/><path d="M360 520V380h160v140z" fill="#4a1f70"/><path d="M340 380l100-70 100 70z" fill="#ff4fb8"/><path d="M400 430h70v90h-70z" fill="#160a2b"/><text x="300" y="620" fill="#f8ebf8" font-family="Georgia,serif" font-size="46" text-anchor="middle">Taverna do Naipe</text></svg>`

let dados: Dados, falas: Record<string, Fala[]>, relogios: ReturnType<typeof setTimeout>[] = [], mudou = () => {}, espalhar: (m: Evento, pc: string) => void = () => {}, vez = 0
const depois = (ms: number, f: () => void) => { relogios.push(setTimeout(f, ms)) }
const t = (id: string, projeto: typeof P.jogo, x: Partial<Terminal>): Terminal => ({ id, tipo: 'claude', agente: 'Claude', avisa: true, projeto, titulo: '', estado: 'trabalhando', motivo: '', pedido: '', desde: Date.now(), modelo: 'Opus', cheio: 24, permissoes: [], pc: PC, ...x })
const por = (id: string, x: Partial<Terminal>) => { dados = { ...dados, terminais: dados.terminais.map((y) => (y.id === id ? { ...y, desde: Date.now(), ...x } : y)) }; mudou(); espalhar({ ev: 'terminal', t: dados.terminais.find((y) => y.id === id)! }, PC) }
const dizer = (id: string, f: Fala) => { falas = { ...falas, [id]: [...(falas[id] ?? []), f] }; mudou() }
function trabalhar(id: string, pedido: string) {
  dizer(id, { quem: 'dono', texto: pedido }); por(id, { estado: 'trabalhando', pedido, motivo: '', permissoes: [] })
  depois(1500, () => dizer(id, { quem: 'passo', icone: 'ler', texto: 'Leu 3 arquivos' })); depois(3200, () => dizer(id, { quem: 'passo', icone: 'editar', texto: 'Mudou cardapio.ts' })); depois(4800, () => dizer(id, { quem: 'passo', icone: 'rodar', texto: 'Rodou os testes' }))
  depois(6500, () => { const r = RESPOSTAS[vez++ % RESPOSTAS.length]; dizer(id, { quem: 'agente', texto: r }); por(id, { estado: 'terminou', motivo: r, fala: r }) })
}
const cartao = (x: Partial<Cartao>): Cartao => ({ id: 'c1', tipo: 'imagem', titulo: 'Fachada nova da taverna', nota: 'O telhado rosa chama atenção demais?', terminal: 'd1', projeto: P.jogo, versao: 1, veredito: null, criado: Date.now(), respostas: [], temArquivo: true, temOutro: false, viva: false, pc: PC, ...x })

export const demonstracao = {
  comecar(aoMudar: () => void, aoEvento: typeof espalhar) {
    this.parar(); mudou = aoMudar; espalhar = aoEvento
    dados = { permite: true, agentes: [{ id: 'claude', nome: 'Claude' }], projetos: Object.values(P), cartoes: [cartao({}), cartao({ id: 'c2', tipo: 'paleta', titulo: 'Cores do cardápio', nota: 'Noite, rosa e âmbar.', temArquivo: false, cores: ['#160a2b', '#6a2c8f', '#ff4fb8', '#f2b45c', '#f8ebf8'], criado: Date.now() - 6e5 })],
      uso: [{ id: 'claude', nome: 'Claude', lido: Date.now(), erro: null, modelos: null, cotas: [{ grupo: 'Claude', nome: '5 horas', usado: 34, volta: Date.now() + 6e6 }, { grupo: 'Claude', nome: 'Semana', usado: 21, volta: Date.now() + 3e8 }] }],
      terminais: [t('d1', P.jogo, { pedido: 'Desenhe o cardápio animado', titulo: 'Cardápio animado' }), t('d2', P.cafe, { pedido: 'Troque as fotos da entrada', titulo: 'Fotos da entrada' }), t('d3', P.planta, { estado: 'espera', motivo: 'Bash: regar manjericao', espera: null, permissoes: [{ id: 'p1', ferramenta: 'Bash', sobre: 'Regar o manjericão', texto: 'regar manjericao --ml 200' }] } as Partial<Terminal>)] }
    falas = { d1: [{ quem: 'dono', texto: 'Desenhe o cardápio animado' }, { quem: 'passo', icone: 'ler', texto: 'Leu 5 arquivos' }, { quem: 'agente', texto: 'Vou começar pela fumaça da caneca, que é o que a pessoa vê primeiro.' }, { quem: 'passo', icone: 'editar', texto: 'Mudou caneca.ts' }], d2: [{ quem: 'dono', texto: 'Troque as fotos da entrada' }, { quem: 'passo', icone: 'editar', texto: 'Mudou 4 arquivos' }], d3: [{ quem: 'dono', texto: 'Cuide das plantas hoje' }, { quem: 'agente', texto: 'O manjericão está seco. Preciso do seu sim para abrir a água.' }] }
    depois(14000, () => { const r = 'Troquei as quatro fotos. A do bolo ficou grande de propósito.'; dizer('d2', { quem: 'agente', texto: r }); por('d2', { estado: 'terminou', motivo: r, fala: r }) })
  },
  parar() { for (const r of relogios) clearTimeout(r); relogios = [] },
  pcs: (): Computador[] => [{ id: PC, nome: 'Computador', publica: '', codigo: '', estado: 'ligado', desde: null, nucleo: true, dados, lido: Date.now() }],
  async pedir(op: string, a: unknown): Promise<unknown> {
    const x = (a ?? {}) as Record<string, string> & { permitir?: boolean }
    switch (op) {
      case 'falas': return falas[x.t] ?? []
      case 'recado': trabalhar(x.t, x.texto); return { como: 'fila' }
      case 'visto': if (dados.terminais.find((y) => y.id === x.t)?.estado === 'terminou') por(x.t, { estado: 'pronto', motivo: '' }); return null
      case 'permissao': dizer(x.t, { quem: 'passo', icone: 'rodar', texto: x.permitir ? 'Regou o manjericão' : 'Você negou' }); por(x.t, { estado: 'trabalhando', permissoes: [], motivo: '' }); depois(3500, () => { const r = x.permitir ? 'Manjericão regado. Ele não agradeceu.' : 'Certo, sem água. O manjericão vai lembrar disso.'; dizer(x.t, { quem: 'agente', texto: r }); por(x.t, { estado: 'terminou', motivo: r, fala: r }) }); return null
      case 'midia': return { tipo: 'image/svg+xml', dados: btoa(ARTE) }
      case 'responderCartao': dados = { ...dados, cartoes: dados.cartoes.map((c) => (c.id === x.id ? { ...c, veredito: (x.veredito as Cartao['veredito']) ?? c.veredito, respostas: [...c.respostas, { quando: Date.now(), veredito: (x.veredito as Cartao['veredito']) ?? null, comentario: x.comentario ?? '', versao: 1 }] } : c)) }; mudou(); return { foi: 'd1' }
      case 'maquina': return { placa: { nome: 'de mentira', usado: 2600, total: 6144, uso: 31 }, memoria: { usado: 9800, total: 16000, cache: 0, troca: { usado: 0, total: 0 } }, discos: [] }
      case 'consumo': return { total: 100, projetos: [{ nome: P.jogo.nome, cor: P.jogo.cor, peso: 60 }, { nome: P.cafe.nome, cor: P.cafe.cor, peso: 25 }, { nome: P.planta.nome, cor: P.planta.cor, peso: 15 }] }
      case 'abrir': { const p = Object.values(P).find((y) => y.pasta === x.pasta) ?? P.jogo, id = 'd' + Date.now(); dados = { ...dados, terminais: [...dados.terminais, t(id, p, { estado: 'pronto' })] }; mudou(); if (x.pedido) trabalhar(id, x.pedido); return dados.terminais.at(-1) }
      case 'agentes': return { terminais: [], hora: [] }
      case 'memoria': return { objetivos: null, gosto: [], trechos: 0 }
      case 'buscar': return []
      default: throw new Error('Isso não entra na demonstração.')
    }
  },
}
