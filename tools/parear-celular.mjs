// Mostra no terminal o QR que pareia um celular, sem abrir nem fechar a janela: npm run parear
// O QR vale 5 minutos e um celular. Quem o lê alcança os terminais: não rode com a tela sendo gravada ou transmitida.
import qrcode from 'qrcode-generator';
import { SOQUETE_CELULAR } from '../nucleo/caminhos.mjs';
import { conectar } from '../nucleo/cliente.mjs';

let tinha = null;
const c = await conectar({ soquete: SOQUETE_CELULAR, programa: './celular.mjs', aoEvento: (m) => {
  if (m.ev !== 'celular' || tinha === null) return;
  const novo = m.c.aparelhos.find((a) => !tinha.includes(a.id) && a.ligado);
  if (novo) { console.log(`Pareado: ${novo.nome}.`); process.exit(0); }
  if (!m.c.pareando && m.c.aparelhos.length === tinha.length) { console.log('O QR venceu. Rode de novo para gerar outro.'); process.exit(1); }
} });
const antes = (await c.pedir('situacao')).aparelhos.map((a) => a.id), { endereco } = await c.pedir('parear'); tinha = antes;
const q = qrcode(0, 'L'); q.addData(endereco); q.make();
const n = q.getModuleCount(), escuro = (y, x) => y >= 0 && x >= 0 && y < n && x < n && q.isDark(y, x);
// Meio bloco por módulo, claro sobre escuro invertido à mão: vale em terminal de fundo claro e escuro.
for (let y = -2; y < n + 2; y += 2) { let l = ''; for (let x = -2; x < n + 2; x++) l += `\x1b[${escuro(y, x) ? 30 : 97};${escuro(y + 1, x) ? 40 : 107}m\u2580`; console.log(l + '\x1b[0m'); }
console.log('No aplicativo do celular, toque em Ler o QR, ou use a câmera do aparelho. Espero 5 minutos; Ctrl+C cancela.');
process.on('SIGINT', async () => { await c.pedir('cancelarParear').catch(() => {}); process.exit(130); });
