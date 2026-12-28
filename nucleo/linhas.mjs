// Uma mensagem JSON por linha, sobre o soquete.
import { StringDecoder } from 'node:string_decoder';
export function lerLinhas(soquete, aoReceber) {
  const dec = new StringDecoder('utf8'); // um acento pode chegar partido entre dois pacotes
  let resto = '';
  soquete.on('data', (d) => {
    const partes = (resto + dec.write(d)).split('\n');
    resto = partes.pop();
    for (const p of partes) { if (!p) continue; let m; try { m = JSON.parse(p); } catch { continue; } aoReceber(m); }
  });
}
export const enviarLinha = (soquete, m) => { if (!soquete.destroyed) soquete.write(JSON.stringify(m) + '\n'); };
