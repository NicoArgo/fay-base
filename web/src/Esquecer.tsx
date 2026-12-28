import { useEffect, useRef, useState } from 'react'
import { Icone } from './icones'

const PRAZO = 6000 // ms, o mesmo do Desfazer dos avisos
/** Esquecer com volta: o pedido só sai depois do prazo, ou quando a tela fecha. Assim nada precisa ser ressuscitado, nem aqui nem no
    outro computador, que recebe o que foi esquecido. */
export function useEsquecer(fazer: (id: string) => Promise<unknown>, falhou: (e: Error) => void) {
  const [indo, setIndo] = useState<string[]>([]), relogios = useRef(new Map<string, number>()), agora = useRef(fazer); agora.current = fazer
  const sair = (id: string) => setIndo((l) => l.filter((x) => x !== id))
  useEffect(() => () => { for (const [id, r] of relogios.current) { clearTimeout(r); agora.current(id).catch(() => {}) } relogios.current.clear() }, [])
  return {
    indo: (id: string) => indo.includes(id),
    esquecer: (id: string) => { if (relogios.current.has(id)) return; setIndo((l) => [...l, id]); relogios.current.set(id, window.setTimeout(() => { relogios.current.delete(id); agora.current(id).catch(falhou).finally(() => sair(id)) }, PRAZO)) },
    desfazer: (id: string) => { clearTimeout(relogios.current.get(id)); relogios.current.delete(id); sair(id) },
  }
}
export const Esquecida = ({ nome, aoDesfazer }: { nome: string; aoDesfazer: () => void }) => <article className="achado" data-esquecida><p className="palavras-aviso" role="status">Vou esquecer "{nome.length > 60 ? nome.slice(0, 59) + '…' : nome}".<button className="botao" autoFocus onClick={aoDesfazer}><Icone n="desfazer" />Desfazer</button></p></article>
