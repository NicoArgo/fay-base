// O ElevenLabs, para o modo Vozes. Um pedido por vez e nenhuma nova tentativa: o primeiro pode ter gastado crédito.
// Formato em https://elevenlabs.io/docs/api-reference (text-to-speech, text-to-voice, voices, user/subscription), lido em 27/12/2026.
import { semSegredo } from './segredos.mjs';

const OFICIAL = 'https://api.elevenlabs.io';
/** Em teste (FAY_DIR) só o de mentira, neste computador. No uso de verdade a variável não vale: a chave só vai ao ElevenLabs. */
export const endereco = () => { if (!process.env.FAY_DIR) return OFICIAL; const e = process.env.FAY_ELEVEN; return e && new URL(e).hostname === '127.0.0.1' ? e.replace(/\/$/, '') : null; };
const MODELO = 'eleven_v4', MODELO_DE_VOZ = 'eleven_ttv_v4', FORMATO = 'mp3_44100_128', MAX_SOM = 15 * 1024 * 1024;

/** `para`: o próximo pedido daria no mesmo. */
export class Recusa extends Error { constructor(m, { para = false } = {}) { super(m); this.para = para; } }

/** A documentação nova diz `code`; as páginas de ajuda ainda mostram o `status` antigo, com outros nomes. */
const DIZ = [
  [/invalid_api_key|missing_api_key/, 'O ElevenLabs não aceitou a chave. Copie de novo, inteira.'],
  [/insufficient_permissions|missing_permissions/, 'Falta permissão nessa chave. No ElevenLabs, libere fala, vozes e a leitura da conta.'],
  [/insufficient_credits|quota_exceeded/, 'Os créditos não bastam: acabaram os do mês, ou o limite dessa chave.'],
  [/subscription_required|feature_not_available|voice_access_denied|model_access_denied/, 'O plano desta conta não deixa usar isto. Escolha outra voz.'],
  [/voice_not_found/, 'Essa voz não existe mais na conta. Escolha outra.'],
  [/voice_limit/, 'A conta já tem todas as vozes que o plano guarda. Apague uma no ElevenLabs.'],
];
const PELO_NUMERO = { 401: DIZ[0][1], 402: DIZ[2][1], 403: DIZ[1][1], 409: 'O ElevenLabs ainda está fazendo a anterior. Espere um pouco.', 429: 'O ElevenLabs pediu para esperar: pedidos demais agora.' };

async function pedir(chave, caminho, { corpo, sinal, prazo = 20e3, som = false } = {}) {
  const onde = endereco(); if (!onde) throw new Recusa('ElevenLabs fora do ar em teste.', { para: true });
  const limpo = (t) => semSegredo(String(t ?? '').replaceAll(chave, '[segredo]')).replace(/\s+/g, ' ').trim().slice(0, 240);
  const relogio = AbortSignal.timeout(prazo); let r, b;
  try {
    // redirect: a chave vai no cabeçalho, e não segue para outro endereço.
    r = await fetch(onde + caminho, { method: corpo ? 'POST' : 'GET', redirect: 'error', signal: sinal ? AbortSignal.any([sinal, relogio]) : relogio, headers: { 'xi-api-key': chave, ...(corpo && { 'content-type': 'application/json' }) }, ...(corpo && { body: JSON.stringify(corpo) }) });
    b = Buffer.from(await r.arrayBuffer());
  } catch {
    if (sinal?.aborted) throw new Recusa('Cancelada no meio. O ElevenLabs pode ter cobrado.');
    throw new Recusa(relogio.aborted ? 'O ElevenLabs não respondeu a tempo.' : 'Sem conexão com o ElevenLabs.', { para: true });
  }
  if (r.ok && som) return { r, b };
  let j = null; try { j = JSON.parse(b.toString('utf8')); } catch { /* corpo que não é JSON: a mensagem genérica basta */ }
  if (r.ok) { if (!j) throw new Recusa('Não entendi a resposta do ElevenLabs.'); return j; }
  const d = j?.detail, codigo = [d?.code, d?.status].filter((x) => typeof x === 'string').join(' ');
  const diz = DIZ.find(([q]) => q.test(codigo))?.[1] ?? PELO_NUMERO[r.status] ?? `O ElevenLabs recusou (${r.status}). ${limpo(Array.isArray(d) ? d[0]?.msg : d?.message ?? d)}`.trim();
  throw new Recusa(diz, { para: [401, 402, 403, 429].includes(r.status) || r.status >= 500 });
}

const numero = (v) => (Number.isFinite(v) && v >= 0 ? v : null);
/** Quanto resta no mês. O que não veio é null, nunca zero: sem saber quanto resta, não se gasta. */
export async function lerConta(chave) {
  const j = await pedir(chave, '/v1/user/subscription'), usado = numero(j.character_count), limite = numero(j.character_limit), extra = j.max_credit_limit_extension;
  return { plano: typeof j.tier === 'string' ? j.tier : null, usado, limite, volta: numero(j.next_character_count_reset_unix) ? j.next_character_count_reset_unix * 1000 : null, vozes: numero(j.voice_slots_used), cabem: numero(j.voice_limit), cobraExtra: extra === 'unlimited' || extra > 0, lida: Date.now() };
}
/** Etiqueta que não está aqui não aparece: é melhor que inglês com sublinhado. */
const EM_PORTUGUES = { female: 'feminina', male: 'masculina', neutral: 'neutra', young: 'jovem', middle_aged: 'meia-idade', 'middle-aged': 'meia-idade', old: 'idosa' };
/** As da conta e as de fábrica. As da biblioteca pública ficam de fora: no plano grátis a API não as aceita. */
export async function lerVozes(chave) {
  const l = []; let pagina = '';
  for (let n = 0; n < 5; n++) {
    const j = await pedir(chave, '/v2/voices?page_size=100&voice_type=non-community' + (pagina && '&next_page_token=' + encodeURIComponent(pagina))); l.push(...(Array.isArray(j.voices) ? j.voices : []));
    if (!j.has_more || !j.next_page_token) break; pagina = j.next_page_token;
  }
  return l.filter((v) => typeof v?.voice_id === 'string').map((v) => ({ id: v.voice_id, nome: String(v.name ?? 'Sem nome').slice(0, 80), minha: v.category !== 'premade', diz: [v.labels?.gender, v.labels?.age].map((x) => EM_PORTUGUES[x]).filter(Boolean).join(', '), amostra: typeof v.preview_url === 'string' ? v.preview_url : null }));
}
/** O som, e quantos créditos levou pelo que o ElevenLabs diz (null se ele não disser). */
export async function falar({ chave, voz, texto, estabilidade, sinal }) {
  const { r, b } = await pedir(chave, `/v1/text-to-speech/${encodeURIComponent(voz)}?output_format=${FORMATO}`, { sinal, som: true, prazo: 2 * 60e3, corpo: { text: texto, model_id: MODELO, language_code: 'pt', voice_settings: { stability: estabilidade } } });
  if (!ehMp3(b)) throw new Recusa('O ElevenLabs mandou um arquivo que não é som.');
  const c = r.headers.get('character-cost'); return { dados: b, creditos: c === null || c === '' ? null : numero(Number(c)) };
}
/** Três provas de uma voz descrita em palavras. Nenhuma fica na conta até `guardarVoz`. */
export async function criarVoz({ chave, descricao, amostra }) {
  const j = await pedir(chave, `/v1/text-to-voice/design?output_format=${FORMATO}`, { prazo: 3 * 60e3, corpo: { voice_description: descricao, model_id: MODELO_DE_VOZ, text: amostra } });
  const l = (Array.isArray(j.previews) ? j.previews : []).filter((p) => typeof p?.generated_voice_id === 'string' && typeof p.audio_base_64 === 'string').map((p) => ({ gerada: p.generated_voice_id, dados: Buffer.from(p.audio_base_64, 'base64') })).filter((p) => ehMp3(p.dados));
  if (!l.length) throw new Recusa('Não veio nenhuma prova de voz.'); return l;
}
export async function guardarVoz({ chave, nome, descricao, gerada }) {
  const j = await pedir(chave, '/v1/text-to-voice', { prazo: 60e3, corpo: { voice_name: nome, voice_description: descricao, generated_voice_id: gerada } });
  if (typeof j.voice_id !== 'string') throw new Recusa('O ElevenLabs não disse qual voz guardou. Veja na lista de vozes.'); return { id: j.voice_id, nome };
}
/** A amostra pronta de uma voz é pública e de graça: vai sem a chave. */
export async function baixarAmostra(url) {
  const u = new URL(url), teste = endereco() !== OFICIAL && u.hostname === '127.0.0.1'; if (u.protocol !== 'https:' && !teste) throw new Recusa('Endereço de amostra estranho.');
  let b; try { const r = await fetch(u, { signal: AbortSignal.timeout(20e3) }); if (!r.ok) throw new Error(); b = Buffer.from(await r.arrayBuffer()); } catch { throw new Recusa('Não consegui baixar a amostra dessa voz.'); }
  if (!ehMp3(b)) throw new Recusa('A amostra dessa voz não é um som que eu saiba tocar.'); return b;
}
/** Com etiqueta ID3, ou direto no primeiro quadro. */
const ehMp3 = (b) => b.length > 100 && b.length < MAX_SOM && (b.subarray(0, 3).toString('latin1') === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0));
