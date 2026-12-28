import { useEffect, useRef, useState } from 'react'
import { pedir } from './nucleo'
import { falta, lidas, procurado, recuperar, type Preferencias } from './preferencias'

/** As Preferências moram na janela, e o núcleo guarda uma cópia, que entra na diária. Antes de guardar, a janela procura nela o que perdeu:
    na outra ordem, as de fábrica passariam por cima da cópia boa. `nucleo` muda a cada vez que ele responde de novo. */
export function useCopiaDasPreferencias(p: Preferencias, mudar: (p: Preferencias) => void, nucleo: unknown, avisar: (texto: string) => void) {
  const agora = useRef(p); agora.current = p
  const guardada = useRef(''), [conferida, setConferida] = useState(false)
  useEffect(() => {
    if (!nucleo) return
    let vale = true
    pedir<{ p: unknown; voltou: boolean } | null>('preferencias').then((c) => {
      if (!vale) return
      const perdidas = falta(), r = c?.voltou ? { p: lidas(c.p).p, voltaram: [] } : c ? recuperar(agora.current, c.p, perdidas) : { p: agora.current, voltaram: [] }
      if (c?.voltou) avisar('As Preferências voltaram junto com a cópia que você restaurou.')
      else if (r.voltaram.length) avisar(perdidas.includes('*') ? 'As Preferências tinham se perdido nesta janela, e voltaram da cópia.' : 'Parte das Preferências estava ilegível, e voltou da cópia.')
      else if (perdidas.length && !perdidas.includes('*')) avisar('Parte das Preferências estava ilegível e voltou ao de fábrica. As outras ficaram.')
      if (r.p !== agora.current) mudar(r.p)
      procurado(); guardada.current = c && !c.voltou ? JSON.stringify(c.p) : ''; setConferida(true)
    }).catch(() => { /* núcleo de antes, que não guarda cópia: procura de novo na próxima */ })
    return () => { vale = false }
  }, [nucleo, mudar, avisar])
  useEffect(() => {
    const s = JSON.stringify(p); if (!conferida || s === guardada.current) return
    // Espera um pouco: arrastar um controle muda dezenas de vezes por segundo.
    const r = setTimeout(() => pedir('preferenciasGuardar', { p }).then(() => { guardada.current = s }).catch(() => { /* a próxima mudança ou abertura tenta de novo */ }), 800)
    return () => clearTimeout(r)
  }, [p, conferida])
}
