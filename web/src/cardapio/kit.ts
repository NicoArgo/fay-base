// O que toda demonstração do cardápio usa: o palco de 300 por 200, as cores, as curvas, o cursor que age e as figuras.
// Tudo é CSS: parada não gasta nada, e um laço inteiro se congela em qualquer instante (é assim que `tools/ver-cardapio.mjs` fotografa).
export type Prateleira = 'espera' | 'botoes' | 'menus' | 'abas' | 'campos' | 'gestos' | 'rolagem' | 'toques' | 'layouts' | 'principios' | 'jogo'
export type SituacaoDoRecurso = 'em uso' | 'espera você' | 'opção' | 'recusado'
export type Fundo = 'papel' | 'noite' | 'neve' | 'uva' | 'ceu' | 'brasa' | 'mata'
/** `volta`: duração do laço, em segundos. `quadro`: o instante em que ele para, e que já conta a ideia. `cena`: html dentro do palco. `css`: preso à vitrine. */
export type Recurso = {
  id: string; nome: string; prateleira: Prateleira; situacao: SituacaoDoRecurso; resumo: string; serve: string; evite: string
  /** Em que projeto já existe. Vazio quando é só referência. */
  onde: string[]; peca?: string
  /** De que vídeo veio: o código da publicação, em FONTES. */
  fonte?: keyof typeof FONTES
  fundo: Fundo; volta: number; quadro: number; cena: string; css: string
}
export const FONTES = {
  esperas: ['16 esperas', 'DhcFn48gVcJ'], menus: ['20 menus', 'DhJbmrlBH9u'], reordenar: ['6 jeitos de reordenar', 'DhDPMlDqP7c'], toque: ['6 respostas ao toque longo', 'Dg-FlvgKuIS'],
  cabecalhos: ['6 cabeçalhos', 'DhAqUu7R5Bl'], apple: ['Cartão da Apple', 'DhU7oQGgXsM'], bento: ['Bento Grid', 'Dg2fuYFg6xd'], silhuetas: ['6 trocas de silhueta', 'Df6YyzehXww'], campos: ['6 campos de texto', 'Df6tWw1PMIO'],
  abas: ['6 barras de abas', 'DfLt74CjduQ'], interacoes: ['20 microinterações', 'DgqQ5PBRJsp'], layouts: ['12 layouts de página', 'De2pb1lgvYM'], principios: ['19 princípios de UX e animação', 'Df7ehKURrLy'],
} as const

const r = (x: number) => Math.round(x * 1000) / 1000
export const n = (q: number, f: (i: number) => string) => Array.from({ length: q }, (_, i) => f(i)).join('')

// ---------- curvas ----------
/** Uma mola de verdade, em pontos. `quica`: de 0 (só assenta) a 1 (balança muito). */
function mola(quica: number) {
  const z = 1 - quica * 0.75, w = 11, d = w * Math.sqrt(Math.max(1 - z * z, 0.0001))
  return `linear(${Array.from({ length: 33 }, (_, i) => { const t = i / 32; return i === 32 ? 1 : r(1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t))) }).join(',')})`
}
export const SAI = 'cubic-bezier(.16,1,.3,1)', VAI = 'cubic-bezier(.65,0,.35,1)', ENTRA = 'cubic-bezier(.5,0,.9,.4)', RETA = 'linear', PULO = 'step-end'
/** Assenta com um pequeno passar do ponto; balança bem. O trecho com mola pede de 0,4 s a 0,9 s. */
export const MOLA = mola(0.55), MOLEJO = mola(0.85)

// ---------- movimento ----------
type Passo = [segundo: number, css: string, curva?: string]
let serie = 0
/**
 * Um laço escrito em segundos. A curva de um passo vale até o passo seguinte. O que não se repete em outro passo salta: escreva a propriedade em todos.
 * `atraso` põe os irmãos em cascata. Um elemento leva um laço só: para dois movimentos, ponha um elemento dentro do outro.
 */
export function anima(seletor: string, volta: number, passos: Passo[], atraso = 0) {
  const nome = 'k' + (serie++).toString(36), p: Passo[] = [...passos]
  if (p[0][0] > 0) p.unshift([0, p[0][1]])
  if (p[p.length - 1][0] < volta) p.push([volta, p[p.length - 1][1]])
  return `${seletor}{animation:${nome} ${volta}s linear infinite;animation-delay:calc(var(--q) - ${volta}s + ${r(atraso)}s)}@keyframes ${nome}{${p.map(([s, css, curva]) => `${r((s / volta) * 100)}%{${css}${curva ? ';animation-timing-function:' + curva : ''}}`).join('')}}`
}
/** O mesmo laço em vários irmãos, um depois do outro. */
export const cascata = (q: number, seletor: (i: number) => string, volta: number, passos: Passo[], vao = 0.06) => n(q, (i) => anima(seletor(i), volta, passos, i * vao))

/** O ponteiro que age na cena, com as pontas em pixels do palco. `clica`: aperta ao chegar. `dedo`: bolinha de toque em vez da seta. */
export function cursor(volta: number, pontos: { s: number; x: number; y: number; clica?: boolean; solta?: number }[], dedo = false) {
  const anda: Passo[] = pontos.map((p) => [p.s, `transform:translate(${p.x}px,${p.y}px)`, VAI])
  const aperta: Passo[] = [[0, 'transform:scale(1);opacity:1']]
  for (const p of pontos) if (p.clica) aperta.push([p.s, 'transform:scale(1);opacity:1', SAI], [p.s + 0.09, 'transform:scale(.78);opacity:1'], [p.solta ?? p.s + 0.16, 'transform:scale(.78);opacity:1', SAI], [(p.solta ?? p.s + 0.16) + 0.22, 'transform:scale(1);opacity:1'])
  return {
    cena: `<div class="cursor${dedo ? ' dedo' : ''}"><i>${dedo ? '' : '<svg viewBox="0 0 24 24"><path d="M5 2.500v16.200l4.300-3.900 2.700 6.200 3-1.300-2.700-6.100h5.900z"/></svg>'}</i></div>`,
    css: anima('.cursor', volta, anda) + (aperta.length > 1 ? anima('.cursor i', volta, aperta) : ''),
  }
}

// ---------- figuras ----------
const TRACO = {
  casa: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', busca: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.300 15.300 20 20', coracao: 'M12 20C5 15.500 3.500 12 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2c0 3-1.500 6.500-8.500 11z', pessoa: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.500 20.500c.5-4 3.500-6 7.500-6s7 2 7.500 6',
  sino: 'M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4', mais: 'M12 5v14M5 12h14', fechar: 'M6 6l12 12M18 6 6 18', certo: 'M4.500 12.500 10 18 19.500 7', seta: 'M5 12h14M13 6l6 6-6 6', abaixo: 'M6 9l6 6 6-6', direita: 'M9 6l6 6-6 6', lixo: 'M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5M14 11v5',
  copiar: 'M9 9h11v11H9zM15 9V4H4v11h5', microfone: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21', toca: 'M7 4.500v15l12.500-7.500z', pausa: 'M8 5v14M16 5v14', menu: 'M4 7h16M4 12h16M4 17h16', estrela: 'M12 3.500l2.600 5.500 6 .8-4.400 4.200 1.100 6L12 17l-5.300 3 1.100-6-4.400-4.200 6-.8z',
  enviar: 'M20.500 3.500 3.500 10.500l7 3 3 7zM10.500 13.500l10-10', camera: 'M4 8h4l1.500-3h5L16 8h4v11H4zM12 10a3.300 3.300 0 1 0 0 6.600 3.300 3.300 0 0 0 0-6.600z', raio: 'M13 3 5 13.500h6L10 21l8.500-11H12z', cadeado: 'M5.500 11h13v9h-13zM8 11V8a4 4 0 0 1 8 0v3', olho: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
  compartilhar: 'M12 15V4M8 7.500 12 3.500l4 4M5 12v8h14v-8', editar: 'M4 20l1-4.500L16.500 4 20 7.500 8.500 19z', fogo: 'M12 21c-4 0-6.500-2.600-6.500-6 0-4 4-5.500 4-11.500 4 2 4.500 5 4 7.500 1.500-.5 2-1.500 2-2.500 2 2 3 4 3 6.500 0 3.400-2.500 6-6.500 6z', imagem: 'M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 8.500h.01', pasta: 'M3.500 6h6l2 2.500h9V19h-17z',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', baixar: 'M12 4v11M8 11l4 4 4-4M5 20h14', bolsa: 'M5 8h14l1 12H4zM9 8V6.500a3 3 0 0 1 6 0V8', mensagem: 'M4 5h16v11H10l-5 4v-4H4z', relogio: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 2', grade: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', reticencias: 'M5.500 12h.01M12 12h.01M18.500 12h.01', cartao: 'M3 6h18v12H3zM3 10h18', som: 'M4 9.500h4l5-4v13l-5-4H4zM16.500 9a4 4 0 0 1 0 6',
} as const
export type Figura = keyof typeof TRACO
/** Ícone de traço. `cheio` pinta por dentro. Tamanho e cor vêm do css: `.ic` tem 18 px e segue a cor do texto. */
export const ic = (f: Figura, classe = '', cheio = false) => `<svg class="ic ${classe}" viewBox="0 0 24 24"><path pathLength="1" d="${TRACO[f]}"${cheio ? ' fill="currentColor"' : ''}/></svg>`
const PAISAGENS = [
  ['#5b2a86', '#ff7a8a', '#ffd9a0', '#3a1d63', '#1f1140', '#fff1d0'], ['#1b6fd6', '#6fd3ff', '#e8fbff', '#1b57a8', '#0d2f66', '#ffffff'],
  ['#ff8f3f', '#ffc46b', '#fff0c2', '#a8482b', '#5e2119', '#fff7e0'], ['#0e5c57', '#4fc49b', '#d8f7c9', '#0c4a48', '#07292d', '#f4ffd8'],
  ['#20164f', '#5a3fc0', '#b38bff', '#160e3a', '#0b0720', '#f1e8ff'],
]
/** Uma paisagem desenhada: ocupa o elemento inteiro. `v`: 0 entardecer, 1 mar, 2 deserto, 3 mata, 4 noite. */
export const foto = (v = 0, classe = '') => { const [a, b, c, d, e, s] = PAISAGENS[v % 5], g = 'g' + v; return `<svg class="foto ${classe}" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="${g}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs><path fill="url(#${g})" d="M0 0h160v120H0z"/><circle cx="112" cy="42" r="12" fill="${s}"/><path fill="${d}" opacity=".75" d="M0 88 28 62l20 16 30-36 34 38 20-14 28 24v32H0z"/><path fill="${e}" d="M0 104 34 82l30 18 34-26 34 26 28-14v34H0z"/></svg>` }
/** Linhas de texto de mentira, em porcentagem da largura. */
export const linhas = (...l: number[]) => `<span class="linhas">${l.map((w) => `<i style="width:${w}%"></i>`).join('')}</span>`

// ---------- o que toda vitrine tem ----------
/** O palco tem sempre 300 por 200 e cresce com a vitrine: as contas da cena não mudam. `--forma` vai de 1, a do vídeo, a 0, o canto reto. */
export const BASE = `:host{display:block;position:relative;overflow:hidden;container-type:size}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;animation-play-state:var(--anda,paused)!important}
.palco{position:absolute;left:50%;top:50%;width:300px;height:200px;translate:-50% -50%;scale:var(--cabe,1);display:grid;place-items:center;font:500 13px/1.35 Manrope,Inter,system-ui,sans-serif;color:var(--tinta);--tinta:#17131f;--fraco:#6f6a7c;--papel:#fff;--risco:#17131f1f;
--azul:#2f6bff;--ciano:#2bc4ff;--roxo:#7b5cff;--rosa:#ff4a93;--coral:#ff6448;--laranja:#ff9d2b;--limao:#c4f22e;--verde:#1fbf82;--noite:#13101d;--r1:calc(var(--forma,1)*6px);--r2:calc(var(--forma,1)*10px);--r3:calc(var(--forma,1)*16px);--rr:calc(var(--forma,1)*99px);--macia:0 1px 2px #1412281f,0 8px 22px -8px #14122840}
.papel{--pano:#f1eee8}.neve{--pano:#e9edf6}.uva{--pano:linear-gradient(140deg,#ece6ff,#ffe3f0)}.ceu{--pano:linear-gradient(140deg,#dff1ff,#e6e6ff)}.brasa{--pano:linear-gradient(140deg,#ffeedd,#ffdfe0)}.mata{--pano:linear-gradient(140deg,#e2f6e6,#e4f3f7)}
.noite{--pano:radial-gradient(80% 90% at 50% 40%,#231c3d,#0f0c19);--tinta:#f5f1ff;--fraco:#a59db9;--papel:#241e39;--risco:#ffffff1f;--macia:0 1px 2px #0006,0 10px 26px -8px #000a}
.pano{position:absolute;inset:0;background:var(--pano)}
.ic{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;display:block}.foto{display:block;width:100%;height:100%}
.linhas{display:grid;gap:6px;width:100%}.linhas i{display:block;height:6px;border-radius:var(--rr);background:var(--risco)}
.cursor{position:absolute;left:0;top:0;z-index:99;width:0;height:0}.cursor i{display:block;width:22px;height:22px;transform-origin:4px 3px}.cursor svg{display:block;width:22px;height:22px;fill:#17131f;stroke:#fff;stroke-width:1.6;stroke-linejoin:round;filter:drop-shadow(0 2px 3px #0005)}.dedo i{width:26px;height:26px;margin:-13px;transform-origin:50% 50%;border-radius:50%;background:#8b87a066;border:2px solid #fff;box-shadow:0 1px 6px #0004}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-play-state:paused!important}}`
export const vestir = (x: Pick<Recurso, 'cena' | 'fundo'>) => `<div class="pano ${x.fundo}"></div><div class="palco ${x.fundo}">${x.cena}</div>`
