import { useEffect, useRef, useState } from 'react'
import { Icone } from '../../web/src/icones'
import { dizerNaTela, falhou } from './central'
import { ouvir, type Escuta } from './voz'

/** Falar para dentro de um campo: soma ao que já está escrito, e um segundo toque para. */
export function useDitado(pc: string | null, nomes: string[], por: (t: string) => void) {
  const [ouvindo, setOuvindo] = useState(false), escuta = useRef<Escuta | null>(null), vivo = useRef(true)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; escuta.current?.cancelar() } }, [])
  const falar = async (antes: string) => {
    if (escuta.current) return escuta.current.parar()
    const base = antes.trim(), somar = (x: string) => { if (vivo.current) por((base + ' ' + x).trim()) }; setOuvindo(true)
    try { const e = (escuta.current = await ouvir({ pc, nomes, aoTexto: somar, aoTranscrever: () => {} })), r = await e.fim; if (r?.texto) somar(r.texto); if (r?.falhou) dizerNaTela('Um pedaço da fala se perdeu. Confira o texto.', true) }
    catch (e) { falhou(e) } finally { escuta.current = null; if (vivo.current) setOuvindo(false) }
  }
  return { ouvindo, falar, cancelar: () => escuta.current?.cancelar() }
}
/** Os arquivos escolhidos, com miniatura, e o botão que abre a galeria ou a câmera. */
export function Anexos({ arquivos, por }: { arquivos: File[]; por: (l: File[]) => void }) {
  const [urls, setUrls] = useState<string[]>([])
  useEffect(() => { const l = arquivos.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : '')); setUrls(l); return () => { for (const u of l) if (u) URL.revokeObjectURL(u) } }, [arquivos])
  if (!arquivos.length) return null
  return <div className="anexos">{arquivos.map((f, i) => <button type="button" key={i} aria-label={`Tirar ${f.name}`} onClick={() => por(arquivos.filter((_, n) => n !== i))}>{urls[i] ? <img src={urls[i]} alt="" /> : <span><Icone n="documento" />{f.name}</span>}<i><Icone n="fechar" /></i></button>)}</div>
}
export function Clipe({ arquivos, por }: { arquivos: File[]; por: (l: File[]) => void }) {
  return <label className="bt so clipe" aria-label="Pôr foto ou arquivo"><Icone n="mais" /><input type="file" multiple aria-label="Escolher foto ou arquivo" onChange={(e) => { const l = [...arquivos, ...(e.target.files ?? [])]; e.target.value = ''; if (l.length > 10) dizerNaTela('Vão até 10 arquivos por vez.', true); por(l.slice(0, 10)) }} /></label>
}
