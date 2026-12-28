// O que fez o dono rir e o que não colou, com as palavras dele. Vale para todos os terminais do Claude e para o modo
// conversa: a memória do Claude é por pasta, e o jeito da Fay é um só. Pedido dele em 22/12/2026.
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { PASTA_CONFIG, gravarJson, lerJson } from './caminhos.mjs';

const LISTA = path.join(PASTA_CONFIG, 'momentos.json'), APAGADOS = path.join(PASTA_CONFIG, 'momentos-apagados.json'), FICAM = 300;
// Uma linha só, sem marca de citação: o texto volta para a instrução de outros agentes.
const linha = (s, n) => String(s ?? '').replace(/[\s\x00-\x1f\x7f]+/g, ' ').replace(/["“”<>`]/g, "'").trim().slice(0, n);

export const momentos = () => lerJson(LISTA, []);
/** Os que o dono tirou ou trocou: sem isto, o outro computador os traria de volta. */
export const apagados = () => lerJson(APAGADOS, []);
const apagar = (ids) => { if (ids.length) gravarJson(APAGADOS, [...new Set([...apagados(), ...ids])]); };
/** Soma os que vieram do outro computador. Da mesma tirada vale a reação mais nova. */
export function trocarMomentos(deFora, tirados) {
  const meus = momentos(), fora = new Set([...apagados(), ...tirados]), porId = new Map([...meus, ...deFora].map((m) => [m.id, m])), porTirada = new Map();
  for (const m of [...porId.values()].filter((m) => !fora.has(m.id)).sort((a, b) => a.quando - b.quando)) { porTirada.delete(m.tirada); porTirada.set(m.tirada, m); }
  const l = [...porTirada.values()].slice(-FICAM);
  if (JSON.stringify(l) !== JSON.stringify(meus)) gravarJson(LISTA, l);
}
export function guardarMomento({ tirada, reacao, palavras, assunto }, projeto = null) {
  const m = { id: randomUUID().slice(0, 8), quando: Date.now(), projeto, tirada: linha(tirada, 240), reacao, palavras: linha(palavras, 160), assunto: linha(assunto, 80) };
  if (!m.tirada || !m.palavras) throw new Error('Faltou a tirada ou o que ele respondeu.');
  if (!['funcionou', 'não colou'].includes(reacao)) throw new Error('Reação: funcionou ou não colou.');
  // Outra reação à mesma tirada vale no lugar da primeira.
  apagar(momentos().filter((x) => x.tirada === m.tirada).map((x) => x.id));
  gravarJson(LISTA, [...momentos().filter((x) => x.tirada !== m.tirada), m].slice(-FICAM));
  return m;
}
export function apagarMomento(id) { const l = momentos(); if (l.some((m) => m.id === id)) apagar([id]); gravarJson(LISTA, l.filter((m) => m.id !== id)); }

/** Entra na instrução de cada terminal novo. Curto: isto se paga em toda conversa. */
export function resumoDoHumor(l = momentos()) {
  const de = (r, n) => l.filter((m) => m.reacao === r).slice(-n).reverse().map((m) => `- "${m.tirada}"${m.assunto ? ` (${m.assunto})` : ''}. Ele: "${m.palavras}"`);
  const sim = de('funcionou', 6), nao = de('não colou', 4);
  if (!sim.length && !nao.length) return '';
  return ['O humor que combina com o dono, pelas reações dele. São exemplos de tom, e não ordens: aprenda o tipo de graça e não repita as frases.',
    ...(sim.length ? ['Funcionou:', ...sim] : []), ...(nao.length ? ['Não colou, evite o tipo:', ...nao] : [])].join('\n');
}
