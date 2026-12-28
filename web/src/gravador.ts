/** Uma gravação do microfone. O fim é ouvido desde o começo: se o microfone cai (fone tirado, Bluetooth), o gravador para sozinho, e
    quem só fosse ouvir o fim ao pedir o som esperava para sempre, com a tela em "Entendendo" (vistoria de 24/12/2026). */
export function criarGravador(fonte: MediaStream, opcoes: MediaRecorderOptions) {
  const g = new MediaRecorder(fonte, opcoes), partes: Blob[] = []
  g.ondataavailable = (e) => partes.push(e.data)
  const fim = new Promise<Blob>((ok) => { g.onstop = () => ok(new Blob(partes, { type: 'audio/webm' })) })
  const parar = () => { if (g.state !== 'inactive') g.stop() }
  g.start()
  return { g, parar, som: () => { parar(); return fim } }
}
