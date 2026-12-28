// Quanto a imagem paga custa e quanto já foi neste mês (plano em docs/propostas/2026-12-26-imagens-pagas). O valor entra na conta ANTES
// do pedido, e só depois se acerta: queda no meio, resposta que se perdeu ou cancelamento contam como gastos, porque podem ter sido.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { gravarJson, lerJson } from './caminhos.mjs';

/** Nano Banana 3, em dólar, lido em https://aistudio.google.com/docs/pricing em 26/12/2026. Mudou lá, muda aqui. */
export const PRECO = { em: '2026-12-26', imagem: { '1K': 0.0336, '2K': 0.0504 }, porTokenDeImagem: 30e-6, entrada: 1.5e-6, texto: 7.5e-6 };
export const TAMANHOS = Object.keys(PRECO.imagem), TETO_DE_FABRICA = 5, TETO_MAXIMO = 100;
/** O Google não diz quanto pesa cada referência, nem quanto o modelo pensa antes de desenhar: folga, para o preço dito errar para cima. */
const TOKENS_POR_REF = 1700, TOKENS_PENSANDO = 2000;
const centavoAcima = (v) => Math.ceil(v * 100 - 1e-9) / 100;
export const estimar = ({ prompt = '', refs = [], tamanho }) => centavoAcima((PRECO.imagem[tamanho] ?? PRECO.imagem['1K'])
  + (prompt.length / 2 + refs.length * TOKENS_POR_REF) * PRECO.entrada + TOKENS_PENSANDO * PRECO.texto);

/** Pelos tokens que o Google devolve, ou null se ele não disse. Sem separar imagem de texto, vale tudo pelo preço de imagem, que é o maior. */
export function custoReal(uso, tamanho) {
  const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0), saida = n(uso?.total_output_tokens); if (!saida) return null;
  const partes = Array.isArray(uso.output_tokens_by_modality) ? uso.output_tokens_by_modality : [], img = partes.length ? Math.min(saida, n(partes.find((p) => p?.modality === 'image')?.tokens)) : saida;
  const v = img * PRECO.porTokenDeImagem + (saida - img + n(uso.total_thought_tokens)) * PRECO.texto + (n(uso.total_input_tokens) + n(uso.total_tool_use_tokens)) * PRECO.entrada;
  return Math.max(v, PRECO.imagem[tamanho] ?? 0);
}
export const mesDe = (ms) => new Date(ms).toLocaleDateString('sv').slice(0, 7);
export const dolar = (v) => 'US$ ' + v.toFixed(2).replace('.', ',');

export class Gasto {
  #arquivo;
  constructor(arquivo) {
    this.#arquivo = arquivo;
    // Ilegível não é zero: sem saber o que já foi, não se gasta mais.
    this.ilegivel = existsSync(arquivo) && (() => { try { return !Array.isArray(JSON.parse(readFileSync(arquivo, 'utf8')).lancamentos); } catch { return true; } })();
    const d = lerJson(arquivo, {}) ?? {};
    this.teto = Number.isFinite(d.teto) ? Math.min(TETO_MAXIMO, Math.max(0, d.teto)) : TETO_DE_FABRICA;
    this.lancamentos = Array.isArray(d.lancamentos) ? d.lancamentos.filter((l) => Number.isFinite(l?.valor) && Number.isFinite(l?.quando)) : [];
  }
  #gravar() { gravarJson(this.#arquivo, { teto: this.teto, lancamentos: this.lancamentos }); }
  doMes(agora = Date.now()) { const m = mesDe(agora); return this.lancamentos.reduce((s, l) => (mesDe(l.quando) === m ? s + l.valor : s), 0); }
  publico() { return { teto: this.teto, mes: this.doMes(), ilegivel: this.ilegivel, preco: PRECO.em }; }
  porTeto(v) {
    if (!Number.isFinite(v) || v < 0 || v > TETO_MAXIMO) throw new Error(`O teto vai de 0 a ${TETO_MAXIMO} dólares por mês.`);
    this.teto = v; this.#gravar(); this.ilegivel = false;
  }
  /** Lança erro se não couber. A folga de um milésimo de centavo é da conta em ponto flutuante. */
  cabe(valor, agora = Date.now()) {
    if (this.ilegivel) throw new Error('O registro do que já foi gasto está ilegível, então não pago. Veja o gasto no painel do Google e salve o teto de novo.');
    if (this.doMes(agora) + valor > this.teto + 1e-5) throw new Error(`Passaria do teto de ${dolar(this.teto)} deste mês: já foram ${dolar(this.doMes(agora))}. Dá para mudar o teto em Imagem paga.`);
  }
  reservar(valor, agora = Date.now()) {
    this.cabe(valor, agora); const id = randomUUID();
    this.lancamentos.push({ id, quando: agora, valor, certo: false }); this.#gravar(); return id;
  }
  /** O valor de verdade, ou 0 quando o Google garante que não cobrou. Sem acerto, fica a reserva. */
  acertar(id, valor) { const l = this.lancamentos.find((x) => x.id === id); if (l) { l.valor = valor; l.certo = true; this.#gravar(); } }
}
