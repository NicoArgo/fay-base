// O Google da imagem paga, de mentira e só neste computador. O prompt escolhe o que dá errado; guarda cada pedido, sem a chave.
import { appendFileSync } from 'node:fs';
import http from 'node:http';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
export const CHAVE_BOA = 'chave-inventada-de-teste-0001';
export function ligarGoogle(registro) {
  const pedidos = [];
  const s = http.createServer(async (q, r) => {
    let b = ''; for await (const x of q) b += x;
    const p = JSON.parse(b), t = p.input[0].text, diz = (n, o) => { r.writeHead(n, { 'content-type': 'application/json' }); r.end(typeof o === 'string' ? o : JSON.stringify(o)); };
    pedidos.push(p); if (registro) appendFileSync(registro, JSON.stringify({ t, tamanho: p.response_format.image_size, refs: p.input.length - 1 }) + '\n');
    const k = q.headers['x-goog-api-key'], erro = (n, code) => diz(n, { error: { code, message: `problem with ${k}` } });
    if (k !== CHAVE_BOA) return erro(401, 'authentication');
    if (t.includes('SALDO')) return erro(402, 'payment_required'); if (t.includes('ESPERE')) return erro(429, 'quota_exceeded'); if (t.includes('RUIM')) return erro(400, 'invalid_request');
    if (t.includes('CAIU')) return q.socket.destroy(); if (t.includes('CORTADA')) return diz(200, '{"steps":[{"type":"model_ou');
    if (t.includes('DEMORA')) await new Promise((ok) => setTimeout(ok, 20e3).unref());
    if (t.includes('FILTRO')) return diz(200, { status: 'failed', errors: [{ code: 'image_safety', message: 'Blocked by safety.' }], usage: { total_input_tokens: 100, total_output_tokens: 0 } });
    const uso = t.includes('SEMUSO') ? undefined : { total_input_tokens: 1000, total_output_tokens: 1120, total_thought_tokens: 200, output_tokens_by_modality: [{ modality: 'image', tokens: 1120 }] };
    await new Promise((ok) => setTimeout(ok, 150));
    diz(200, { status: 'completed', steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'image', mime_type: 'image/png', data: PNG }] }], usage: uso });
  });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ pedidos, endereco: `http://127.0.0.1:${s.address().port}/`, fechar: () => { s.closeAllConnections(); s.close(); } })));
}
