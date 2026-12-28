// Foto, imagem e arquivo do aparelho, e o que outro aplicativo compartilhou com a Fay.
import { pedir } from './central'
export const MAIOR = 25e6
const LADO = 2400
const b64 = (b: Blob) => new Promise<string>((ok, nao) => { const l = new FileReader(); l.onload = () => ok(String(l.result).split(',')[1] ?? ''); l.onerror = () => nao(Object.assign(new Error('Não consegui ler o arquivo.'), { recusou: true })); l.readAsDataURL(b) })
/** Foto de celular tem 5 MB e o lugar onde foi tirada: sai menor e sem isso. Print em PNG pequeno vai como está, para o texto não borrar. */
async function encolher(f: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type) || (f.type === 'image/png' && f.size < 2e6)) return f
  const i = await createImageBitmap(f).catch(() => null); if (!i) return f
  const k = Math.min(1, LADO / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k)
  c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); i.close()
  const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.9)); return b ? new File([b], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f
}
/** Manda ao computador e devolve os nomes com que ele os guardou. */
export async function subir(pc: string, arquivos: File[]) {
  const ids: string[] = []
  for (const f of arquivos) { const p = await encolher(f); if (p.size > MAIOR) throw Object.assign(new Error(`"${f.name}" passa de 25 MB.`), { recusou: true }); ids.push((await pedir<{ id: string }>(pc, 'anexar', { nome: p.name, dados: await b64(p) }, 180000)).id) }
  return ids
}
export type Partilha = { titulo: string; texto: string; endereco: string; arquivos: File[] }
/** O service worker guarda o que chegou pelo Compartilhar do Android; aqui se lê uma vez e se apaga. */
export async function lerPartilha(): Promise<Partilha | null> {
  const c = await caches.open('fay-partilha'), r = await c.match('/partilha'); if (!r) return null
  const f = await r.formData().catch(() => null), s = (k: string) => String(f?.get(k) ?? '').trim(); await c.delete('/partilha'); if (!f) return null
  // Muitos aplicativos mandam o endereço dentro do texto.
  const texto = s('texto'), endereco = s('endereco') || texto.match(/https?:\/\/\S+/)?.[0] || ''
  return { titulo: s('titulo'), texto: texto.replace(endereco, '').trim(), endereco, arquivos: f.getAll('arquivos').filter((x): x is File => x instanceof File && x.size > 0) }
}
