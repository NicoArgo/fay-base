// O serviço de voz de mentira: o "som" é um JSON com o que ele teria dito. Uma linha por pedido, como o voz/servico.py.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
createInterface({ input: process.stdin }).on('line', (l) => {
  const { id, op, a } = JSON.parse(l); let r, erro;
  try { if (op === 'transcrever') r = { partes: [], forte: true, certeza: 0.9, ...JSON.parse(readFileSync(a.arquivo, 'utf8')), nomes: a.nomes }; else r = {}; } catch (e) { erro = e.message; }
  process.stdout.write(JSON.stringify(erro ? { id, erro } : { id, r }) + '\n');
});
