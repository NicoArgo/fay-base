// O jeito do dono, entregue na hora: as regras, os erros já pagos e as peças prontas do assunto em que o agente vai mexer.
// A fonte é a pasta `jeito/` da central, um arquivo por assunto; a FAY lê e entrega, não guarda cópia. Cada arquivo:
//   # Título
//   > chama: palavra, palavra...      (o que no pedido puxa este assunto)
//   ...o texto
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const limpa = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Instrução demais piora a resposta: três assuntos bastam para uma tarefa, e o resto se pede pelo nome. */
const NO_MAXIMO = 3;

export function lerJeito(pasta) {
  let nomes = []; try { nomes = readdirSync(pasta).filter((n) => n.endsWith('.md') && n !== 'README.md').sort(); } catch { return []; }
  return nomes.flatMap((n) => {
    const s = readFileSync(path.join(pasta, n), 'utf8'), titulo = s.match(/^# (.+)$/m)?.[1], chama = s.match(/^> chama: (.+)$/m)?.[1];
    return titulo && chama ? [{ id: n.slice(0, -3), titulo, chama: chama.split(',').map(limpa).filter(Boolean), texto: s.replace(/^> chama: .+\n+/m, '').trim() }] : [];
  });
}
/** Os assuntos que o pedido toca, do mais ao menos citado. "botão" puxa "botões": vale o começo da palavra. */
export function assuntosDe(pedido, l) {
  const p = ' ' + limpa(pedido);
  return l.map((a) => ({ a, n: (p + ' ').includes(` ${limpa(a.id)} `) ? 99 : a.chama.filter((c) => p.includes(' ' + c)).length })).filter((x) => x.n).sort((x, y) => y.n - x.n).slice(0, NO_MAXIMO).map((x) => x.a);
}
export function antesDeFazer(pedido, pasta) {
  const l = lerJeito(pasta), achados = assuntosDe(pedido, l), indice = (x) => x.map((a) => `${a.id} (${a.titulo})`).join('; ');
  if (!achados.length) return `Nada guardado sobre isso. Assuntos: ${indice(l)}. Peça pelo nome se algum servir.`;
  const fora = l.filter((a) => !achados.includes(a));
  return achados.map((a) => a.texto).join('\n\n') + '\n\nO CLAUDE.md e a identidade do projeto mandam sobre isto quando divergem.' + (fora.length ? ` Há mais, pelo nome: ${indice(fora)}.` : '');
}
