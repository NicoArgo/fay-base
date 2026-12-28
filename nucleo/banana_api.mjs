// Uma imagem pela API do Google, que cobra por uso. Um pedido só: aqui nunca se tenta de novo, porque o primeiro pode ter sido cobrado.
// Formato em https://aistudio.google.com/docs/image-generation e /docs/api-errors, lidos em 26/12/2026.
import { semSegredo } from './segredos.mjs';

const OFICIAL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
/** Em teste (FAY_DIR) só o de mentira, neste computador. No uso de verdade a variável não vale: a chave só vai ao Google. */
export const endereco = () => { if (!process.env.FAY_DIR) return OFICIAL; const e = process.env.FAY_BANANA; return e && new URL(e).hostname === '127.0.0.1' ? e : null; };
const PRAZO = 3 * 60e3, NEM_SAIU = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);

/** `cobrado`: false só quando o Google garante (erro 4xx ou 5xx) ou o pedido nem saiu. `para`: o próximo daria no mesmo. */
export class Recusa extends Error { constructor(m, { cobrado = true, para = false, uso = null } = {}) { super(m); Object.assign(this, { cobrado, para, uso }); } }

const DIZ = {
  401: 'O Google não aceitou a chave. Se ela é nova, espere um minuto; senão, cole outra em Imagem paga.',
  402: 'O saldo pré-pago no Google acabou.',
  403: 'O Google recusou a chave: falta permissão, ou a cobrança do projeto está desligada.',
  429: 'O Google pediu para esperar: pedidos demais, ou o limite de hoje acabou.',
};
export async function pedirImagem({ chave, prompt, formato, tamanho, refs = [], sinal, prazo = PRAZO }) {
  const onde = endereco(); if (!onde) throw new Recusa('Caminho pago fora do ar em teste.', { cobrado: false, para: true });
  const limpo = (t) => semSegredo(String(t ?? '').replaceAll(chave, '[segredo]')).replace(/\s+/g, ' ').trim().slice(0, 300);
  const corpo = JSON.stringify({
    model: 'gemini-nano-banana-3', store: false, // sem isto o Google guarda o pedido por 55 dias
    input: [{ type: 'text', text: prompt }, ...refs.map((r) => ({ type: 'image', mime_type: r.tipo, data: r.dados.toString('base64') }))],
    response_format: { type: 'image', mime_type: 'image/png', image_size: tamanho, ...(formato && { aspect_ratio: formato }) },
  });
  const relogio = AbortSignal.timeout(prazo); let r, texto;
  try {
    // redirect: a chave vai no cabeçalho, e não segue para outro endereço.
    r = await fetch(onde, { method: 'POST', redirect: 'error', signal: sinal ? AbortSignal.any([sinal, relogio]) : relogio, headers: { 'x-goog-api-key': chave, 'content-type': 'application/json', 'api-revision': '2026-05-20' }, body: corpo });
    texto = await r.text();
  } catch (e) {
    if (r && !r.ok) texto = ''; // o erro chegou, só o corpo dele se perdeu
    else if (sinal?.aborted) throw new Recusa('Cancelada no meio. O Google pode ter cobrado, então conta como gasta.');
    else if (NEM_SAIU.has(e.cause?.code)) throw new Recusa('Sem conexão com o Google. Nada foi cobrado.', { cobrado: false, para: true });
    else throw new Recusa((relogio.aborted ? 'Passou de 3 minutos sem resposta.' : 'A conexão caiu no meio.') + ' O Google pode ter cobrado, então conta como gasta, e não tento de novo.', { para: true });
  }
  let j = null; try { j = JSON.parse(texto); } catch { /* corpo que não é JSON: a mensagem genérica basta */ }
  if (!r.ok) throw new Recusa((DIZ[r.status] ?? `O Google recusou (${r.status}). ${limpo(j?.error?.message)}`.trim()) + ' Nada foi cobrado.', { cobrado: false, para: [401, 402, 403, 429].includes(r.status) || r.status >= 500 });
  const blocos = (Array.isArray(j?.steps) ? j.steps : []).filter((s) => s?.type === 'model_output').flatMap((s) => (Array.isArray(s.content) ? s.content : []));
  const img = blocos.find((b) => b?.type === 'image' && typeof b.data === 'string' && b.data);
  if (img) return { dados: Buffer.from(img.data, 'base64'), uso: j.usage ?? null };
  const porque = limpo(j?.errors?.[0]?.message ?? j?.error?.message ?? blocos.find((b) => b?.type === 'text')?.text);
  throw new Recusa(`Não veio imagem. ${porque || 'O Google não disse por quê.'} Conta como gasta, porque ele pode ter cobrado.`, { uso: j?.usage ?? null });
}
