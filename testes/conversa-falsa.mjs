// O "claude -p" em fluxo, de mentira: responde aos pedaços, com o tempo de um de verdade.
import { createInterface } from 'node:readline';
const sai = (m) => process.stdout.write(JSON.stringify(m) + '\n'), espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
let ditas = [], fila = Promise.resolve();
const responder = async (texto) => {
  if (texto === 'cai') process.exit(3);
  const pedido = texto.startsWith('Transforme esta conversa'), r = pedido ? JSON.stringify({ projeto: 'covil', pedido: `Fazer o que foi conversado: ${ditas.join(' ')} Pronto quando: a tela mostra.` }) : /r[áa]pido/i.test(texto) ? `Certo, número ${ditas.push(texto)}. E depois?` : `Entendi a ideia ${ditas.push(texto)}. O furo é o de sempre, ninguém vai usar depois da primeira semana. E se ela aparecesse sozinha quando faz sentido?`;
  await espera(150); for (const x of r.match(/[\s\S]{1,18}/g)) { sai({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: x } } }); await espera(15); }
  sai({ type: 'result', subtype: 'success', is_error: false, result: r });
};
createInterface({ input: process.stdin }).on('line', (l) => { fila = fila.then(() => responder(JSON.parse(l).message.content)); }).on('close', () => fila.then(() => process.exit(0)));
