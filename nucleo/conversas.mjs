// As conversas passadas do Claude Code, para retomar aqui dentro. Só leitura.
import { closeSync, existsSync, openSync, readSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { CASA, PASTA_CLAUDE } from './caminhos.mjs';
import { daCasa, dasDitas } from './projetos.mjs';
import { semFalado } from './marcas.mjs';

const RAIZ = path.join(PASTA_CLAUDE, 'projects');
// Há conversa de 80 MB: lê só a ponta, onde mora o último título.
const PONTA = 256 * 1024;
const guardadas = new Map();

function pedaco(arquivo, inicio, tamanho) {
  const fd = openSync(arquivo, 'r');
  try { const b = Buffer.alloc(tamanho); return b.toString('utf8', 0, readSync(fd, b, 0, tamanho, inicio)); } finally { closeSync(fd); }
}
const linhas = (texto) => texto.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });

let soltos = null, longe = null;
/** A pasta de projeto mais citada na ponta da conversa: quase tudo aqui se abre em ~, e o cwd não diz o projeto. */
export function projetoProvavel(texto, casa = CASA, daPasta = (soltos ??= daCasa())) {
  const conta = new Map();
  const escapado = casa.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const [, n] of texto.matchAll(new RegExp(escapado + '/((?:github/)?[\\w.-]+)', 'g'))) if (n.startsWith('github/') || daPasta.includes(path.join(casa, n))) conta.set(n, (conta.get(n) || 0) + 1);
  // Pasta com espaço ou acento no nome não cabe na busca de cima: conta-se cada uma.
  if (casa === CASA) for (const p of (longe ??= dasDitas())) { const n = texto.split(p + '/').length - 1; if (n) conta.set(path.relative(casa, p), n); }
  const [nome] = [...conta].sort((a, b) => b[1] - a[1])[0] || [];
  return nome ? path.join(casa, nome) : null;
}

export function lerConversa(arquivo) {
  const st = statSync(arquivo);
  const antes = guardadas.get(arquivo);
  if (antes?.mexido === st.mtimeMs) return antes;
  const fim = pedaco(arquivo, Math.max(0, st.size - PONTA), Math.min(PONTA, st.size));
  const itens = linhas(fim);
  if (st.size > PONTA) itens.unshift(...linhas(pedaco(arquivo, 0, PONTA)));
  const ultimo = (campo) => itens.findLast((d) => typeof d[campo] === 'string' && d[campo].trim())?.[campo];
  const provavel = projetoProvavel(fim);
  const c = {
    id: path.basename(arquivo, '.jsonl'),
    titulo: semFalado(ultimo('customTitle') || ultimo('aiTitle') || ultimo('lastPrompt')).replace(/\s+/g, ' ').trim().slice(0, 120),
    cwd: itens.find((d) => typeof d.cwd === 'string')?.cwd || null,
    projeto: provavel && existsSync(provavel) ? provavel : null,
    mexido: st.mtimeMs, tamanho: st.size,
  };
  guardadas.set(arquivo, c);
  return c;
}

function arquivos() {
  const saida = [];
  let pastas = [];
  try { pastas = readdirSync(RAIZ); } catch { return saida; }
  for (const p of pastas) {
    let nomes = [];
    try { nomes = readdirSync(path.join(RAIZ, p)); } catch { continue; }
    for (const n of nomes) if (n.endsWith('.jsonl')) saida.push(path.join(RAIZ, p, n));
  }
  return saida;
}
export const arquivoDaConversa = (id) => arquivos().find((a) => path.basename(a, '.jsonl') === id);
export const existeConversa = (id) => !!arquivoDaConversa(id);
/** As linhas do fim da conversa. 4 MB, porque a saída das ferramentas afasta uma fala da outra. */
export function fimDaConversa(id, tamanho = 4 * 1024 * 1024) {
  const a = arquivoDaConversa(id); if (!a) return [];
  const { size } = statSync(a); return linhas(pedaco(a, Math.max(0, size - tamanho), Math.min(tamanho, size)));
}
export function listarConversas() {
  return arquivos().flatMap((a) => { try { return [lerConversa(a)]; } catch { return []; } })
    // Sem título não houve pedido; em /tmp são sessões descartáveis de teste.
    .filter((c) => c.titulo && c.cwd && !c.cwd.startsWith('/tmp/') && existsSync(c.cwd))
    .sort((a, b) => b.mexido - a.mexido);
}
