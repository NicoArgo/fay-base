import { useEffect, useRef, useState } from 'react'
import { dizerNaTela, falhou, parear } from './central'
import { Topo, vibrar } from './Pecas'
import { voltar } from './rota'

type Detector = { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> }
type ComDetector = { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> } }
/** O leitor do Android, se houver, e o embutido em seguida: o do aparelho depende de um serviço do Google que pode faltar, sem avisar. */
async function criarLeitor() {
  const B = (window as ComDetector).BarcodeDetector, tem = await B?.getSupportedFormats().catch(() => [] as string[]), nativo = B && tem?.includes('qr_code') ? new B({ formats: ['qr_code'] }) : null
  const { default: jsQR } = await import('jsqr'), tela = document.createElement('canvas'), c = tela.getContext('2d', { willReadFrequently: true })!
  return async (v: HTMLVideoElement): Promise<string | null> => {
    const achou = (await nativo?.detect(v).catch(() => []))?.[0]?.rawValue; if (achou) return achou
    // Só o miolo, que é onde a moldura manda pôr o QR: menos conta por quadro e mais ponto por módulo.
    const lado = Math.min(v.videoWidth, v.videoHeight), n = Math.min(900, lado); if (!n) return null
    tela.width = tela.height = n; c.drawImage(v, (v.videoWidth - lado) / 2, (v.videoHeight - lado) / 2, lado, lado, 0, 0, n, n)
    return jsQR(c.getImageData(0, 0, n, n).data, n, n, { inversionAttempts: 'dontInvert' })?.data || null
  }
}
export function LerQr() {
  const video = useRef<HTMLVideoElement>(null), [diz, setDiz] = useState('Abrindo a câmera.')
  useEffect(() => {
    let viva = true, fonte: MediaStream | null = null, relogio: ReturnType<typeof setTimeout>
    ;(async () => {
      try { fonte = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }) }
      catch (e) { throw new Error((e as Error).name === 'NotFoundError' ? 'Não achei câmera neste aparelho.' : (e as Error).name === 'NotReadableError' ? 'A câmera está em uso por outro aplicativo.' : 'A câmera está bloqueada para a Fay. Libere nas permissões do aplicativo.') }
      const largar = () => { for (const t of fonte!.getTracks()) t.stop() }
      if (!viva) return largar()
      const v = video.current!; v.srcObject = fonte; await v.play(); const ler = await criarLeitor(); if (!viva) return
      setDiz('Encaixe o QR inteiro na moldura, a um palmo da tela.')
      const passo = async () => {
        const lido = await ler(v).catch(() => null); if (!viva) return
        if (lido) {
          const [endereco, qr] = lido.split('#parear=')
          if (qr && endereco === location.origin + '/') { viva = false; largar(); vibrar(40); voltar(); return void parear(qr).catch(falhou) }
          setDiz('Esse QR não é da Fay. No computador: Preferências, Celular, Parear um celular.')
        }
        relogio = setTimeout(passo, 120)
      }
      passo()
    })().catch((e) => { if (viva) { setDiz((e as Error).message); dizerNaTela((e as Error).message, true) } })
    return () => { viva = false; clearTimeout(relogio); for (const t of fonte?.getTracks() ?? []) t.stop() }
  }, [])
  return <><Topo titulo="Ler o QR" /><main className="leitor"><div className="mira"><video ref={video} playsInline muted /></div><p role="status">{diz}</p></main></>
}
