// A cultura da Fay: as referências brasileiras que ela conhece e pode usar ao falar com o dono (pedido dele, 23/12/2026: "mais uma
// parte no seu cérebro, a parte da cultura"). Cada referência é uma ficha curta, e nenhuma vale sem o sim dele: quem propõe põe na fila,
// e só a aprovada entra na instrução dos terminais. Guarda o nome e o tipo de graça, nunca a cena nem o som: é para aludir, não para recitar.
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { PASTA_CONFIG, gravarJson, lerJson } from './caminhos.mjs';

const LISTA = path.join(PASTA_CONFIG, 'cultura.json'), APAGADAS = path.join(PASTA_CONFIG, 'cultura-apagadas.json'), AJUSTE = path.join(PASTA_CONFIG, 'cultura-ajuste.json');
const FICAM = 600, DE_FABRICA = 12, TETO = 30;
// Uma linha só, sem marca de citação: o texto volta para a instrução de outros agentes.
const linha = (s, n) => String(s ?? '').replace(/[\s\x00-\x1f\x7f]+/g, ' ').replace(/["“”<>`]/g, "'").trim().slice(0, n);
/** A mesma referência escrita de dois jeitos é uma só. */
export const chave = (nome) => String(nome ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const lista = (a) => { const l = lerJson(a, []); return Array.isArray(l) ? l : []; };
export const cultura = () => lista(LISTA);
/** As que o dono mandou esquecer, com o nome: sem isto, o outro computador ou uma proposta nova as traria de volta. */
export const apagadas = () => lista(APAGADAS);
/** Quantas entram na instrução de cada terminal. Zero desliga sem apagar nada. */
export const quantas = () => { const n = Number(lerJson(AJUSTE, {})?.quantas); return Number.isFinite(n) ? Math.max(0, Math.min(TETO, Math.round(n))) : DE_FABRICA; };
export function ajustar({ quantas: n } = {}) { if (Number.isFinite(Number(n)) && n !== null && n !== '') gravarJson(AJUSTE, { quantas: Math.max(0, Math.min(TETO, Math.round(Number(n)))) }); }

const ficha = (f, estado) => ({ id: randomUUID().slice(0, 8), quando: Date.now(), mudou: Date.now(), nome: linha(f.nome, 80), de: linha(f.de, 80), oque: linha(f.oque, 220), graca: linha(f.graca, 140), cabe: linha(f.cabe, 140), fonte: linha(f.fonte, 200), estado });
const gravar = (l) => gravarJson(LISTA, l.slice(-FICAM));

/** Quem propõe (um roteiro, uma sessão) só alcança a fila. Devolve quantas entraram: a repetida e a que ele já mandou esquecer ficam de fora. */
export function propor(fichas) {
  const l = cultura(), tem = new Set([...l, ...apagadas()].map((x) => chave(x.nome))), novas = [];
  for (const f of Array.isArray(fichas) ? fichas : []) { const n = ficha(f ?? {}, 'fila'); if (n.nome && n.oque && !tem.has(chave(n.nome))) { tem.add(chave(n.nome)); novas.push(n); } }
  if (novas.length) gravar([...l, ...novas]);
  return novas.length;
}
/** O dono acrescenta com as próprias mãos: já vale. A de mesmo nome dá lugar à dele, e a que ele tinha esquecido volta. */
export function acrescentar(f) {
  const n = { ...ficha(f ?? {}, 'vale'), voltou: Date.now() }; // vence o esquecimento mais velho, que o outro computador ainda conta
  if (!n.nome || !n.oque) throw new Error('Faltou o nome ou o que é.');
  gravarJson(APAGADAS, apagadas().filter((a) => chave(a.nome) !== chave(n.nome)));
  gravar([...cultura().filter((x) => chave(x.nome) !== chave(n.nome)), n]);
  return n;
}
function mexer(id, f) { const l = cultura(), i = l.findIndex((x) => x.id === id); if (i < 0) throw new Error('Essa referência não está mais aqui.'); l[i] = { ...l[i], ...f(l[i]), mudou: Date.now() }; gravar(l); return l[i]; }
export const aprovar = (id) => mexer(id, () => ({ estado: 'vale' }));
export function corrigir(id, campos = {}) {
  return mexer(id, (x) => { const n = { nome: linha(campos.nome ?? x.nome, 80), de: linha(campos.de ?? x.de, 80), oque: linha(campos.oque ?? x.oque, 220), graca: linha(campos.graca ?? x.graca, 140), cabe: linha(campos.cabe ?? x.cabe, 140) }; if (!n.nome || !n.oque) throw new Error('Faltou o nome ou o que é.'); return n; });
}
export function apagarCultura(id) {
  const l = cultura(), x = l.find((y) => y.id === id);
  if (!x) return;
  gravarJson(APAGADAS, [...apagadas().filter((a) => a.id !== id), { id, nome: x.nome, quando: Date.now() }]); gravar(l.filter((y) => y.id !== id));
}
/** Soma as que vieram do outro computador. Da mesma ficha vale a versão mais nova; a esquecida em qualquer lado some dos dois. */
export function trocarCultura(deFora, tiradas) {
  const minhas = cultura(), fora = [...apagadas(), ...tiradas], ids = new Set(fora.map((a) => a.id)), nomes = new Map(), porId = new Map();
  for (const x of [...minhas, ...deFora]) if (!porId.has(x.id) || (x.mudou ?? 0) > (porId.get(x.id).mudou ?? 0)) porId.set(x.id, x);
  for (const a of fora) { const n = chave(a.nome); if (n) nomes.set(n, Math.max(nomes.get(n) ?? 0, a.quando ?? 0)); }
  const l = [...porId.values()].filter((x) => !ids.has(x.id) && (!nomes.has(chave(x.nome)) || (x.voltou ?? 0) > nomes.get(chave(x.nome)))).sort((a, b) => a.quando - b.quando).slice(-FICAM);
  const novas = tiradas.filter((t) => !apagadas().some((a) => a.id === t.id));
  if (novas.length) gravarJson(APAGADAS, [...apagadas(), ...novas]);
  if (JSON.stringify(l) !== JSON.stringify(minhas)) gravarJson(LISTA, l);
}

/** As da vez: a janela anda a cada dia, para todas as aprovadas passarem sem que a instrução cresça. */
export function daVez(l = cultura(), n = quantas(), dia = Math.floor(Date.now() / 864e5)) {
  const v = l.filter((x) => x.estado === 'vale');
  if (!v.length || n <= 0) return [];
  return Array.from({ length: Math.min(n, v.length) }, (_, i) => v[(dia * n + i) % v.length]);
}
/** Entra na instrução de cada terminal novo. Curto: isto se paga em toda conversa. */
export function resumoDaCultura(l = cultura(), n = quantas(), dia = undefined) {
  const v = daVez(l, n, dia);
  if (!v.length) return '';
  return ['Referências brasileiras que o dono conhece e curte. São repertório, e não ordem: de vez em quando, e só quando couber de verdade, faça uma alusão leve a uma delas. Nunca recite a fala inteira, nunca explique a referência, nunca mais de uma por resposta, e na maioria das respostas nenhuma.',
    ...v.map((x) => `- ${x.nome}${x.de ? ` (${x.de})` : ''}: ${x.oque}${x.graca ? ` Graça: ${x.graca}` : ''}${x.cabe ? ` Cabe: ${x.cabe}` : ''}`)].join('\n');
}
/** O que a janela mostra. */
export const publico = () => ({ itens: cultura().slice().reverse(), quantas: quantas(), daVez: daVez().map((x) => x.id) });
