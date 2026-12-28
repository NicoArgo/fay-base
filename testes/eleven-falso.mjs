// O ElevenLabs, de mentira e só neste computador. O texto da fala escolhe o que dá errado; conta crédito como o de verdade.
import { readFileSync } from 'node:fs';
import http from 'node:http';
const SOM = readFileSync(new URL('./fala.mp3', import.meta.url));
export const CHAVE_BOA = 'chave-inventada-de-teste-0002';
export function ligarEleven({ usado = 0, limite = 10000, extra = 0 } = {}) {
  const e = { usado, limite, extra, semConta: false, falas: [], criou: [], guardou: [], demora: 80 };
  const s = http.createServer(async (q, r) => {
    let b = ''; for await (const x of q) b += x;
    const u = new URL(q.url, 'http://x'), corpo = b ? JSON.parse(b) : null, k = q.headers['xi-api-key'];
    const diz = (n, o) => { r.writeHead(n, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); }, erro = (n, code) => diz(n, { detail: { type: 'x', code, message: `problem with ${k}` } });
    if (u.pathname === '/amostra.mp3') { if (k) return erro(400, 'chave_vazou'); r.writeHead(200, { 'content-type': 'audio/mpeg' }); return r.end(SOM); }
    if (k !== CHAVE_BOA) return diz(401, { detail: { status: 'invalid_api_key', message: 'Invalid ' + k } });
    if (u.pathname === '/v1/user/subscription') return e.semConta ? erro(403, 'insufficient_permissions') : diz(200, { tier: 'free', character_count: e.usado, character_limit: e.limite, next_character_count_reset_unix: 1800000000, max_credit_limit_extension: e.extra, voice_slots_used: e.guardou.length, voice_limit: 3 });
    if (u.pathname === '/v2/voices') return diz(200, { has_more: false, voices: [{ voice_id: 'padrao0001', name: 'Matilda', category: 'premade', labels: { gender: 'female', age: 'middle_aged' }, preview_url: e.endereco + '/amostra.mp3' }, ...e.guardou.map((g, n) => ({ voice_id: 'minha000' + n, name: g.voice_name, category: 'generated', labels: {} }))] });
    if (u.pathname === '/v1/text-to-voice/design') { e.criou.push(corpo); e.usado += corpo.text.length; await new Promise((ok) => setTimeout(ok, e.demora)); return diz(200, { text: corpo.text, previews: [1, 2, 3].map((n) => ({ generated_voice_id: 'gerada' + n, audio_base_64: SOM.toString('base64'), media_type: 'audio/mpeg' })) }); }
    if (u.pathname === '/v1/text-to-voice') { e.guardou.push(corpo); return diz(200, { voice_id: 'minha000' + (e.guardou.length - 1), name: corpo.voice_name }); }
    if (u.pathname.startsWith('/v1/text-to-speech/')) {
      const t = corpo.text; e.falas.push({ voz: u.pathname.split('/').at(-1), ...corpo });
      if (t.includes('SEMCREDITO')) return erro(402, 'insufficient_credits'); if (t.includes('RUIM')) return erro(400, 'invalid_request'); if (t.includes('CAIU')) return q.socket.destroy(); if (t.includes('TEXTO')) return diz(200, { nada: true });
      await new Promise((ok) => setTimeout(ok, t.includes('DEMORA') ? 15e3 : e.demora).unref());
      e.usado += t.length; e.aoFalar?.(); r.writeHead(200, { 'content-type': 'audio/mpeg', ...(t.includes('SEMCONTA') ? {} : { 'character-cost': String(t.length) }) }); return r.end(SOM);
    }
    erro(404, 'not_found');
  });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => { e.endereco = `http://127.0.0.1:${s.address().port}`; e.fechar = () => { s.closeAllConnections(); s.close(); }; ok(e); }));
}
