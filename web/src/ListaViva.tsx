import { Component, type ReactNode, type RefObject } from 'react'
import { aVista, deslizar, despedir, MAX_MOVENDO, semMovimento, surgir, type Caixa } from './movimento'

/** `ids`: o que muda a lista. Cada peça leva `data-vivo="<id>"`. `semSaida`: quem sai já tem a despedida dele. */
type Props = { alvo: RefObject<HTMLElement | null>; ids: string[]; semSaida?: boolean; children: ReactNode }
type Foto = { itens: Map<string, { el: Element; caixa: Caixa }>; janela: Caixa }

/** Uma lista em que se vê quem chegou, quem saiu e para onde os outros foram. É classe porque só `getSnapshotBeforeUpdate`
    mede no instante certo: depois de decidida a mudança e antes de a página mudar. */
export class ListaViva extends Component<Props> {
  itens() { return [...(this.props.alvo.current?.querySelectorAll<HTMLElement>('[data-vivo]') ?? [])] }
  override getSnapshotBeforeUpdate(antes: Props): Foto | null {
    const { ids, alvo } = this.props
    if (!alvo.current || semMovimento() || antes.ids.join('\n') === ids.join('\n')) return null
    return { itens: new Map(this.itens().map((el) => [el.dataset.vivo!, { el, caixa: el.getBoundingClientRect() }])), janela: alvo.current.getBoundingClientRect() }
  }
  override componentDidUpdate(_a: Props, _b: unknown, foto: Foto | null) {
    if (!foto || !this.props.alvo.current) return
    const janela = this.props.alvo.current.getBoundingClientRect(), mudar: (() => void)[] = [], agora = new Set<string>()
    let vez = 0
    // Mede tudo antes de mexer em qualquer coisa: um layout só.
    for (const { el, para } of this.itens().map((el) => ({ el, para: el.getBoundingClientRect() }))) {
      const era = foto.itens.get(el.dataset.vivo!)?.caixa
      agora.add(el.dataset.vivo!)
      if (!era) { if (aVista(para, janela)) { const n = vez++; mudar.push(() => surgir(el, n)) } } else {
        const dx = era.left - para.left, dy = era.top - para.top
        if ((Math.abs(dx) >= 1 || Math.abs(dy) >= 1) && (aVista(para, janela) || aVista(era, janela))) mudar.push(() => deslizar(el, dx, dy))
      }
    }
    if (!this.props.semSaida) for (const [id, { el, caixa }] of foto.itens) if (!agora.has(id) && aVista(caixa, foto.janela)) mudar.push(() => despedir(el, caixa))
    // Abrir a FAY ou religar o núcleo traz a lista inteira de uma vez: aí muda direto.
    if (foto.itens.size && mudar.length <= MAX_MOVENDO) for (const m of mudar) m()
  }
  override render() { return this.props.children }
}
