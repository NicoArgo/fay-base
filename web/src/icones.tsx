// Ícone da FAY: grade 16, silhueta cheia com recorte (dono, 27/12/2026; antes, só contorno), ponta seca e canto vivo.
// Um desenho por sentido: o teste recusa dois nomes com o mesmo traço. Ação nova pede desenho novo.
// O recorte é um caminho dentro do outro (evenodd). Seta e raio não têm miolo para encher: ficam em TRACO, mais grossos.
export const DESENHOS = {
  // ações
  mais: 'M6.700 2h2.600v4.700H14v2.600H9.300V14H6.700V9.300H2V6.700h4.700z',
  fechar: 'M3.800 1.800 8 6l4.200-4.200 2 2L10 8l4.200 4.200-2 2L8 10l-4.200 4.200-2-2L6 8 1.800 3.800z',
  editar: 'M10.800 1.200l4 4L13 7 9 3zM8 4l4 4-6.500 6.500h-4v-4z',
  // engrenagem de oito dentes (dono, 28/12/2026; antes, controles deslizantes)
  ajustes: 'M6.7 2.9L6.7 0.5L9.3 0.5L9.3 2.9L10.7 3.5L12.4 1.8L14.2 3.6L12.5 5.3L13.1 6.7L15.5 6.7L15.5 9.3L13.1 9.3L12.5 10.7L14.2 12.4L12.4 14.2L10.7 12.5L9.3 13.1L9.3 15.5L6.7 15.5L6.7 13.1L5.3 12.5L3.6 14.2L1.8 12.4L3.5 10.7L2.9 9.3L0.5 9.3L0.5 6.7L2.9 6.7L3.5 5.3L1.8 3.6L3.6 1.8L5.3 3.5zM9 5.7L10.3 7L10.3 9L9 10.3L7 10.3L5.7 9L5.7 7L7 5.7z',
  anterior: 'M10 3 5 8l5 5',
  proximo: 'm6 3 5 5-5 5',
  enviar: 'M2.500 8h10M9 4l4 4-4 4',
  compartilhar: 'M8 .500l4 4-1.400 1.400L9 4.300V10H7V4.300L5.400 5.900 4 4.500zM2 7h3v1.900H4V13h8V8.900h-1V7h3v8H2z',
  desfazer: 'M6 3 3 6l3 3M3 6h10v7H7',
  refazer: 'M10 3l3 3-3 3M13 6H3v7h7',
  trocar: 'M5 13V3M2.500 5.500 5 3l2.500 2.500M11 3v10M8.500 10.500 11 13l2.500-2.500',
  colapsar: 'M1.500 7h13v7.500h-13zM3 4h10v1.800H3zM5 1.500h6v1.500H5z',
  expandir: 'M1.500 1.500h13v3.500h-13zM1.500 6.500h13v8h-13zM4 8.500h8v1.400H4zM4 11.200h5v1.400H4z',
  aproximar: 'M2 6.500h4.500V2zM9.500 2v4.500H14zM2 9.500h4.500V14zM9.500 9.500H14L9.500 14z',
  porProjeto: 'M1 1.500h6v6H1zM9 1.500h6v6H9zM1 9.200h6v2H1zM9 9.200h6v2H9zM1 12.700h6v2H1zM9 12.700h6v2H9z',
  porData: 'M1.500 2.500H4V1h2v1.500h4V1h2v1.500h2.500v12h-13zM3.300 5.300v1.400h9.400V5.300zM4 9h3v1.500H4zM4 11.500h6V13H4z',
  copiar: 'M1.500 1.500h9V4H4v6.500H1.500zM5.500 5.500h9v9h-9z',
  recortar: 'M2.800 1.500h2.400L8 5.800l2.800-4.300h2.400L9.300 7.800l1.500 2.200h3.700v5h-5v-3.500L8 9.600l-1.500 1.900V15h-5v-5h3.700l1.500-2.200zM3 11.500v2h2v-2zM11 11.500v2h2v-2z',
  duplicar: 'M1.500 1.500H11V11H1.500zM5.400 3.500v2h-2v1.600h2v2H7v-2h2V5.500H7v-2zM12.300 5h2.200v9.500H5v-2.200h7.300z',
  arquivar: 'M1 2h14v4H1zM2 7.200h12V14H2zM5.500 8.800h5v1.600h-5z',
  descartar: 'M5.500 1h5v1.700H14v1.900H2V2.700h3.500zM3 5.800h10V15H3zM5.700 7.600h1.500v5.500H5.700zM8.800 7.600h1.500v5.500H8.800z',
  aprovar: 'M1.500 8.500l2-2 2.800 2.800 6.200-6.200 2 2-8.200 8.200z',
  rejeitar: 'M1.500 1.500h13v13h-13zM5.300 4 4 5.300 6.700 8 4 10.700 5.300 12 8 9.300 10.700 12 12 10.700 9.300 8 12 5.300 10.700 4 8 6.700z',
  comentar: 'M1 2h14v10H8l-4 3.300V12H1z',
  nota: 'M2 1.500h12v8H9.500v5H2zM11 11h3l-3 3.500z',
  balao: 'M1 1.500h14v10H8.500L4.500 15v-3.500H1zM4 4.500h8V6H4zM4 7.300h8v1.500H4z',
  ligar: 'M1 1.500h6v6H1zM9 8.500h6v6H9zM8.200 3.500h4.700v3.800H11V5.400H8.200z',
  irPara: 'M8.500 1.500h6v6h-2V4.900L7.900 9.500 6.500 8.100l4.600-4.600H8.500zM1.500 3H7v2H3.500v7.500H11V9h2v5.500H1.500z',
  colar: 'M5 1h6v1.500h3V15H2V2.500h3zM6.500 2.500v2h3v-2zM4.500 7.500h7V9h-7zM4.500 10.500h5V12h-5z',
  limpar: 'M9 2l5 5-3.500 3.500-5-5zM4.600 6.400l5 5L8 13H5L1.500 9.500zM9.500 13H15v1.800H6.500z',
  retomar: 'M3.500 1.500 14 8 3.500 14.500z',
  reiniciar: 'M2 3h8V1l4.500 3L10 7V5H4v7h8V9h2v5H2z',
  buscar: 'M1 1h10v8.100l4 4L13.100 15l-4-4H1zM3.200 3.200v5.600h5.600V3.200z',
  // onde
  terminal: 'M1 2h14v12H1zM3.500 5.500 6 8l-2.500 2.500 1.200 1.200L8.400 8 4.700 4.300zM8.500 10h4v1.700h-4z',
  dividido: 'M1 2h6.200v12H1zM8.800 2H15v12H8.800z',
  quadro: 'M1 1.500h14V11H8.900v2h2.600v1.700h-7V13h2.600v-2H1zM3.500 4.300h5v1.600h-5zM3.500 7.200h3v1.500h-3z',
  imagens: 'M1 2h14v12H1zM3 11.800h10L9.800 7.500 7.800 10 6 8zM10.200 4.200h2.300v2.300h-2.300z',
  vozes: 'M1 1.500h14v10H8.500L4.500 15v-3.500H1zM3.500 5.500v2h1.500v-2zM6 3.800v5.400h1.500V3.800zM8.500 5v3H10V5zM11 4.300v4.400h1.500V4.300z',
  cardapio: 'M2.500 1h11v14h-11zM5 4h6v1.600H5zM5 7.200h6v1.600H5zM6.500 10.400h3V12h-3z',
  mosaico: 'M1.500 1.500h5.700v5.700H1.500zM8.800 1.500h5.700v5.700H8.800zM1.500 8.800h5.700v5.700H1.500zM8.800 8.800h5.700v5.700H8.800z',
  foco: 'M1 2h14v12H1zM3 4v8h10V4zM5 6h6v4H5z',
  enquadrar: 'M2.500 6V2.500H6M10 2.500h3.500V6M13.500 10v3.500H10M6 13.500H2.500V10',
  pasta: 'M1 2.500h5.500l1.700 2H15v9H1zM3 7h10v1.400H3z',
  casa: 'M8 1l7.500 7H14v6.500H9.800V10H6.200v4.500H2V8H.500z',
  historico: 'M1 1h14v14H1zM7.100 4h1.800v3.600H12v1.800H7.100z',
  memoria: 'M1 2h5l1.200 1v12L6 14H1zM15 2h-5L8.800 3v12l1.200-1h5z',
  gosto: 'M8 15 1 8V4l3-3h1.500L8 3.500 10.500 1H12l3 3v4z',
  humor: 'M1.500 2h13v7.500L8 15 1.500 9.500zM4.300 4.500v1.700h2.500V4.500zM9.200 4.500v1.700h2.500V4.500zM5 8v1.300l3 2 3-2V8z',
  cultura: 'M4.200 1h2.200L8 3.500 9.600 1h2.200l-1.600 3.500H15v9h-1.500V15h-2v-1.500h-7V15h-2v-1.500H1v-9h4.800zM3 6.500v5h6.500v-5zM11.200 7v1.500H13V7z',
  // o que entra na cabeça dela: a seta que desce num livro aberto
  aprendizado: 'M7 1h2v5h2.800L8 10 4.200 6H7zM1 7h2v5.500h10V7h2v8H1z',
  objetivos: 'M3 1.500h11l-3 4 3 4H5V15H3z',
  documento: 'M3 1h6v5h4v9H3zM10.300 1 13 3.700V4.700h-2.700zM5 8h6v1.500H5zM5 11h6v1.500H5z',
  todos: 'M1.500 3h2v2h-2zM5 3h9.500v2H5zM1.500 7h2v2h-2zM5 7h9.500v2H5zM1.500 11h2v2h-2zM5 11h9.500v2H5z',
  mostrar: 'M1 2h5v12H1zM7.500 2H15v12H7.500zM10 4.500 13.500 8 10 11.500z',
  esconder: 'M8.500 4l-4 4 4 4M12.500 4l-4 4 4 4',
  dobrar: 'M4 6l4 4 4-4',
  uso: 'M2.500 8h3v5h-3zM6.500 2h3v11h-3zM10.500 5h3v8h-3zM1 14h14v1.500H1z',
  // um tronco e três galhos
  agentes: 'M1 1.500h6v4H4.800v1.900H9v-1h6V10H9V9H4.800v3H9v-1h6v3.500H9v-.8H3V5.500H1z',
  // voz e gravação
  microfone: 'M5.500 1h5v8h-5zM2.500 6.500h1.800v3.700h7.400V6.500h1.800V12H8.900v3H7.100v-3H2.500z',
  conversa: 'M1 1.500h9.500v7H6L3.500 11V8.500H1zM12 5h3v7.500h-2V15l-3-2.500H6.500V10H12z',
  som: 'M1 5.500h3.500l4.500-4v13l-4.500-4H1zM10.800 5.500h1.700v5h-1.700zM13.300 3.500H15v9h-1.700z',
  parar: 'M3 3h10v10H3z',
  pausar: 'M3.500 2.500h3.200v11H3.500zM9.300 2.500h3.200v11H9.300z',
  continuar: 'M1.500 2.500h2.800v11H1.500zM6 2.500 14.500 8 6 13.500z',
  revisar: 'M2 1h8.500v5h-4v8H2zM8 7.500h5.500V12l2 2-1.500 1.500-2-2H8zM9.700 9.200v2.600h2.100V9.200z',
  passar: 'M2 5h9M8.500 2.500 11 5 8.500 7.500M14 11H5M7.500 8.500 5 11l2.500 2.500',
  // tipos de terminal
  claude: 'M8 2v12M2 8h12M4 4l8 8M12 4l-8 8',
  puro: 'M8 1.500 14.500 8 8 14.500 1.500 8z',
  opencode: 'M5.500 4 2 8l3.500 4M10.500 4 14 8l-3.500 4',
  antigravity: 'M8 1.500l6.500 13h-3.700L8 9l-2.800 5.500H1.500z',
  shell: 'M3 4l4 4-4 4M8.500 12.500H13',
  // estados
  iniciando: 'M3 1h10v2h-1v1.800L9.300 8l2.700 3.200V13h1v2H3v-2h1v-1.800L6.700 8 4 4.800V3H3z',
  pronto: 'M8 4.500 11.500 8 8 11.500 4.500 8z',
  trabalhando: 'M8 2v3M8 11v3M2 8h3M11 8h3M3.800 3.800l2 2M10.200 10.200l2 2',
  espera: 'M8 1l4.500 4.500V10H14v2H2v-2h1.500V5.500zM6 13h4v2H6z',
  terminou: 'm1.500 8.500 3 3L10 6M7.500 11.500 14.500 4.500',
  erro: 'M8 1l7.500 13.500H.500zM7.100 5.800h1.800v4H7.100zM7.100 11.200h1.800V13H7.100z',
  dormindo: 'M2 2h7v1.900L5 8h4v2H2V8.200L6 4H2zM10 8.500h4.500V10l-2.300 2.500h2.300V14H10v-1.500l2.300-2.500H10z',
  // assuntos das preferências
  aparencia: 'M1.500 1.500h13V7H8.900v1.500h1.600V15h-5V8.500h1.600V7H1.500z',
  teclado: 'M1 3.500h14V13H1zM3.300 5.500V7h1.500V5.500zM7.200 5.500V7h1.600V5.500zM11.200 5.500V7h1.500V5.500zM4.500 9v1.600h7V9z',
  covil: 'M2 14.500v-13l4 3h4l4-3v13zM4.800 8v1.800h2V8zM9.200 8v1.800h2V8z',
  nucleo: 'M3.500 3.500h2V1h1.600v2.500h1.800V1h1.600v2.500h2v2H15v1.600h-2.500v1.800H15v1.600h-2.500v2h-2V15H8.900v-2.500H7.100V15H5.500v-2.500h-2v-2H1V8.900h2.500V7.100H1V5.500h2.500z',
  celular: 'M3.500 1h9v14h-9zM5.300 3h5.400v7.500H5.300zM7 12h2v1.500H7z',
  computador: 'M1 2h14v9.500H9.500V13H12v1.800H4V13h2.500v-1.500H1z',
  jogo: 'M3.500 3.500h9l3 10H12l-2-3H6l-2 3H.500zM5 5.300v1.300H3.700V8H5v1.300h1.400V8h1.300V6.600H6.400V5.300zM10 6.500v1.600h1.600V6.500z',
  janelas: 'M1 2h10v3.500H6.500V11H1zM8 7h7v7.500H8z',
  consumo: 'M1.500 2h13v3h-13zM1.500 6.500h9v3h-9zM1.500 11H7v3H1.500z',
  entrevista: 'M1 1.500h14v10H8.500L4.500 15v-3.500H1zM5.700 3.200v1.500h3v1H7.200v2h1.600v-.500h1.500v-4zM7.200 8.500V10h1.600V8.500z',
  fecharDia: 'M1 10.500h14v2H1zM4 13.500h8V15H4zM3.500 9.500V8L8 4l4.500 4v1.500zM7.100 1h1.800v2H7.100z',
  informacao: 'M1.500 1.500h13v13h-13zM7 3.800v1.900h2V3.800zM7 7v5.200h2V7z',
  treino: 'M1 6h1.500v4H1zM3 3.500h2.500V7h5V3.500H13v9h-2.500V9h-5v3.500H3zM13.500 6H15v4h-1.500z',
  // a natureza de cada parte, na central dela
  placa: 'M1 4h14v7.500h-2V14h-2.200v-2.500H5.200V14H3v-2.500H1zM3.300 6.500V9h3.500V6.500zM9.300 6.500V9h3.500V6.500z',
  processador: 'M2.500 3H5V1h2v2h2V1h2v2h2.500v10H11v2H9v-2H7v2H5v-2H2.500zM5.500 5.500v5h5v-5zM7 7h2v2H7z',
  fora: 'M9 1h6v6l-2.100-2.100-4.700 4.700-1.800-1.800 4.700-4.700zM1 3.500h6.500L4 7.800 8.200 12 12 8.400V15H1z',
  trava: 'M3.500 7V1.500h9V7H14v8H2V7zM5.600 7h4.800V3.600H5.600zM7.200 9.500h1.600v3H7.200z',
} as const
/** Gravar é a bola vermelha, pedida pelo dono (22/12/2026): o sinal que todo gravador usa. Com o anel, a única forma redonda. */
export const Bola = () => <svg className="icone bola" width={16} height={16} viewBox="0 0 16 16" aria-hidden="true"><circle cx={8} cy={8} r={5.5} /></svg>
export type NomeDeIcone = keyof typeof DESENHOS
const TRACO = new Set<NomeDeIcone>(['anterior', 'proximo', 'enviar', 'desfazer', 'refazer', 'trocar', 'enquadrar', 'esconder', 'dobrar', 'passar', 'claude', 'opencode', 'shell', 'trabalhando', 'terminou'])
const DE_TRACO = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'square', strokeLinejoin: 'miter' } as const
export const Icone = ({ n }: { n: NomeDeIcone }) => (
  <svg className={'icone i-' + n} width={16} height={16} viewBox="0 0 16 16" {...(TRACO.has(n) ? DE_TRACO : { fill: 'currentColor', fillRule: 'evenodd' })} aria-hidden="true"><path d={DESENHOS[n]} /></svg>
)

/** O trabalho vira resultado: os raios recolhem ao centro e o sinal de feito se risca dali (dono, 27/12/2026). Parado, é o ícone de sempre. */
export const Virada = () => (
  <svg className="icone i-terminou virada" width={16} height={16} viewBox="0 0 16 16" {...DE_TRACO} aria-hidden="true"><path className="raios" d={DESENHOS.trabalhando} /><path className="riscado" pathLength={1} d={DESENHOS.terminou} /></svg>
)
/** A marca é o naipe de espadas (dono, 22/12/2026). A mesma forma vai no ícone do sistema (tools/icone.mjs) e no anel. */
export const ESPADA = 'M32 3C28 14 8 24 8 39c0 8 6 12.500 12 12.500 4.500 0 7.500-2 9.500-5.500-1 6-3 10.500-7 15h19c-4-4.500-6-9-7-15 2 3.500 5 5.500 9.500 5.500 6 0 12-4.500 12-12.500C56 24 36 14 32 3z'
/** O da Dora: paus, o outro naipe preto, "curta e grossa" (dono, 27/12/2026). Entra no lugar da espada quando a voz é a dela; o ícone do sistema segue a espada, que é a do aplicativo. */
export const PAUS = 'M19 16a13 13 0 1 1 26 0a13 13 0 1 1 -26 0zM6 37a13 13 0 1 1 26 0a13 13 0 1 1 -26 0zM32 37a13 13 0 1 1 26 0a13 13 0 1 1 -26 0zM25 24h14v18h-14zM34.500 34C34.500 48 37 56 41.500 61h-19C27 56 29.500 48 29.500 34z'
/** Os dois ficam desenhados, e o CSS mostra o de quem fala: assim a troca se vê acontecer. */
export const Naipes = (p: { fill?: string }) => <><path className="da-fay" d={ESPADA} {...p} /><path className="da-dora" d={PAUS} {...p} /></>
export const Marca = ({ tamanho = 34 }: { tamanho?: number }) => (
  <svg className="marca" width={tamanho} height={tamanho} viewBox="0 0 64 64" aria-hidden="true">
    <defs><linearGradient id="fio" x1="0" y1="0" x2="0.300" y2="1"><stop offset="0.200" stopColor="var(--accent)" /><stop offset="1" stopColor="var(--lilas, var(--accent))" /></linearGradient></defs>
    <Naipes fill="url(#fio)" />
  </svg>
)
