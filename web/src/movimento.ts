/** Os movimentos da interface (docs/propostas/2026-12-22-movimento), trazidos do Covil.
    Só `translate`, `scale` e `opacity`, que não refazem a página; a ação já está feita quando o movimento começa. O que é
    estado fica no CSS; aqui mora o que ele não alcança: quem mudou de lugar, quem já saiu, e o que vai de um canto a outro. */

/** Os mesmos --mov-* e --curva-* do temas.css. */
const RAPIDO = 100, MEDIO = 200
export const LENTO = 300
const SAIDA = 'cubic-bezier(0.2, 0.8, 0.2, 1)', SALTO = 'cubic-bezier(0.3, 1.3, 0.5, 1)'
/** Mais que isto muda direto: seria custo, e ninguém segue 40 coisas com o olho. */
export const MAX_MOVENDO = 40
export type Caixa = { left: number; top: number; width: number; height: number }

export const semMovimento = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches
/** Quem está marcado numa lista de escolhas, seja aba, opção ou terminal. */
export const MARCADO = ':is([aria-selected="true"], [aria-checked="true"], [aria-current="true"])'

/** "Não dá": treme o ponto que explica a recusa. O aviso continua dizendo por quê. */
export function tremer(el: Element | null | undefined) {
  if (el && !semMovimento()) el.animate([0, -4, 4, -2, 2, 0].map((x) => ({ translate: `${x}px 0` })), { duration: LENTO, easing: 'ease-out' })
}
/** Desliza `el` de onde estava até onde já está. */
export function deslizar(el: Element, dx: number, dy: number, duration = MEDIO) {
  if (!semMovimento() && (dx || dy)) el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration, easing: SAIDA })
}
/** O quadro vai da vista antiga à nova, no mesmo tempo dos cartões que se aproximam. */
export function mudarVista(el: Element, de: { x: number; y: number; z: number }, para: { x: number; y: number; z: number }) {
  const t = (v: typeof de) => `translate(${v.x}px, ${v.y}px) scale(${v.z})`
  if (!semMovimento() && t(de) !== t(para)) el.animate([{ transform: t(de) }, { transform: t(para) }], { duration: LENTO, easing: SAIDA })
}
/** A peça vai de onde estava, e do tamanho que tinha, até onde já está. */
export function viajar(el: Element, de: Caixa) {
  const p = el.getBoundingClientRect()
  if (semMovimento() || !de.width || !p.width) return
  el.animate([{ translate: `${de.left + de.width / 2 - p.left - p.width / 2}px ${de.top + de.height / 2 - p.top - p.height / 2}px`, scale: String(de.width / p.width) }, { translate: '0 0', scale: '1' }], { duration: LENTO, easing: SAIDA })
}
/** Entra crescendo no lugar. Vários de uma vez vêm em cascata curta: oito passos, e o resto junto. */
export function surgir(el: Element, vez = 0) {
  if (!semMovimento()) el.animate([{ opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1 }], { duration: MEDIO, easing: SALTO, delay: Math.min(vez, 7) * 12, fill: 'backwards' })
}
/** Uma luz na cor do projeto atravessa a peça uma vez: terminou. */
export function passarLuz(el: Element | null) {
  if (el && !semMovimento()) el.animate([{ translate: '-100% 0', opacity: 0.6 }, { translate: '100% 0', opacity: 0.6 }], { duration: 500, easing: 'ease-out' })
}
/** O realce da escolha antiga corre até a nova, que já está marcada: isto é só o caminho entre as duas. */
export function correrRealce(onde: Element, de: Caixa, para: Caixa) {
  if (semMovimento() || !de.width || !para.width) return
  const eco = document.createElement('span')
  eco.className = 'realce'; eco.setAttribute('aria-hidden', 'true')
  Object.assign(eco.style, { width: para.width + 'px', height: para.height + 'px' })
  onde.append(eco)
  const r = eco.getBoundingClientRect(), em = (c: Caixa) => `${c.left - r.left}px ${c.top - r.top}px`, fim = { translate: em(para), scale: '1 1' }, tirar = () => eco.remove()
  eco.animate([{ translate: em(de), scale: `${de.width / para.width} ${de.height / para.height}`, opacity: 1 }, { ...fim, opacity: 1, offset: 0.8 }, { ...fim, opacity: 0 }], { duration: MEDIO, easing: SAIDA }).finished.then(tirar, tirar)
}
/** O que já saiu se despede: uma cópia sem vida esmaece onde ele estava. Vai no corpo da página, e não na lista, que já está sem ele. */
export function despedir(el: Element, c: Caixa) {
  const copia = el.cloneNode(true) as HTMLElement
  copia.classList.add('fantasma'); copia.setAttribute('aria-hidden', 'true'); copia.inert = true
  for (const n of [copia, ...copia.querySelectorAll('*')]) for (const a of ['id', 'role', 'data-vivo']) n.removeAttribute(a)
  Object.assign(copia.style, { left: c.left + 'px', top: c.top + 'px', width: c.width + 'px', height: c.height + 'px' })
  document.body.append(copia)
  const tirar = () => copia.remove()
  copia.animate([{ opacity: 1 }, { opacity: 0, translate: '-12px 0' }], { duration: RAPIDO, easing: 'ease-in', fill: 'forwards' }).finished.then(tirar, tirar)
}
/** Vários entram num só: uma cópia de cada vai até o meio de onde ele ficou. Tira as cópias agora, e devolve o que as solta. */
export function recolher(els: Element[], para: Caixa) {
  if (semMovimento() || els.length > MAX_MOVENDO) return () => {}
  const copias = (els as HTMLElement[]).map((el) => {
    const r = el.getBoundingClientRect(), copia = el.cloneNode(true) as HTMLElement
    copia.querySelectorAll('iframe, video, audio').forEach((n) => n.remove()) // a cópia os carregaria de novo
    copia.removeAttribute('data-cartao'); copia.classList.add('fantasma'); copia.setAttribute('aria-hidden', 'true'); copia.inert = true
    // No quadro com zoom o que se vê é menor que o que se mede: a cópia guarda a medida e encolhe igual.
    Object.assign(copia.style, { left: r.left + 'px', top: r.top + 'px', width: el.offsetWidth + 'px', height: el.offsetHeight + 'px', transformOrigin: '0 0' })
    return { copia, r, k: r.width / el.offsetWidth }
  })
  return () => copias.forEach(({ copia, r, k }) => {
    document.body.append(copia); const tirar = () => copia.remove()
    copia.animate([{ translate: '0 0', scale: k, opacity: 1 }, { translate: `${para.left + para.width / 2 - r.left - r.width / 4}px ${para.top + para.height / 2 - r.top - r.height / 4}px`, scale: k / 2, opacity: 0 }], { duration: MEDIO, easing: SAIDA, fill: 'forwards' }).finished.then(tirar, tirar)
  })
}
/** O pedido vai do botão de falar até o terminal que o recebe: responde "para onde foi?" sem ler nada. */
export function voar(texto: string, de: Element | null, para: Element | null) {
  if (!de || !para || semMovimento()) return
  const a = de.getBoundingClientRect(), b = para.getBoundingClientRect(), v = document.createElement('div'), tirar = () => v.remove()
  v.className = 'voo'; v.setAttribute('aria-hidden', 'true'); v.textContent = texto.length > 48 ? texto.slice(0, 47) + '…' : texto
  document.body.append(v)
  const saida = `${a.right - v.offsetWidth}px ${a.bottom + 8}px`
  v.animate([{ translate: saida, opacity: 0 }, { translate: saida, opacity: 1, offset: 0.25 }, { translate: `${b.left + 24}px ${b.top + 2}px`, scale: 0.7, opacity: 0.9 }], { duration: 480, easing: 'ease-in-out' }).finished.then(tirar, tirar)
}
export const aVista = (c: Caixa, j: Caixa) => c.width > 0 && c.top < j.top + j.height && c.top + c.height > j.top
