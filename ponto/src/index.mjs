// O ponto de encontro. Um Durable Object por computador: o computador liga para ele, o celular também, e ele repassa.
// Não guarda conversa e não lê nada: o que passa já vem cifrado de ponta a ponta (nucleo/fio.mjs).
//
// Quem entra:
// - computador: só o matriculado. Matricula quem tem o segredo MATRICULA (o primeiro) ou um celular já pareado com outro computador;
// - celular: só com um código que o computador disse que vale. Os códigos chegam aqui em resumo, e o computador os tira na hora.
import { DurableObject } from 'cloudflare:workers';

const ID = /^[\w-]{22}$/, CODIGO = /^[\w-]{43}$/, MAIOR = 1024 * 1024, POR_CODIGO = 3;
const HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/];
const enc = new TextEncoder();
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const de64 = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const resumo = async (s) => b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const iguais = async (a, b) => { const [x, y] = await Promise.all([a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))))); return crypto.subtle.timingSafeEqual(x, y); };
const erro = (status, texto) => Response.json({ erro: texto }, { status, headers: { 'cache-control': 'no-store' } });

/** O código vem como subprotocolo, porque o navegador não deixa pôr cabeçalho; no endereço ele iria para os registros. */
const codigoDe = (req) => (req.headers.get('sec-websocket-protocol') ?? '').split(',').map((s) => s.trim()).find((s) => s.startsWith('t.'))?.slice(2) ?? '';

/** Um estranho, com pedido bem formado, acordava o ponto quantas vezes quisesse e gastava a cota gratuita dele. A conta vem antes do `getByName`.
    90 por minuto porque pareando, na mesma casa, o celular tenta a cada 2 s e o computador a cada 2,5 s: 54. IPv6 conta pela rede (/64),
    que é de uma casa só. A Cloudflare conta por região e por alto; e o pedido recusado ainda gasta a cota de entradas do Worker. */
const redeDe = (ip) => { if (!ip.includes(':')) return ip; const [a, b] = ip.split('::'), x = a ? a.split(':') : [], y = b ? b.split(':') : []; return (b === undefined ? x : [...x, ...Array(Math.max(0, 8 - x.length - y.length)).fill('0'), ...y]).slice(0, 4).map((n) => n.replace(/^0+(?=.)/, '')).join(':'); };
const demais = async (req, env, rota) => !(await env.FREIO.limit({ key: rota + ' ' + redeDe(req.headers.get('cf-connecting-ip') ?? '') })).success;
const calma = () => { const r = erro(429, 'Muitos pedidos seguidos. Tente daqui a um minuto.'); r.headers.set('retry-after', '60'); return r; };

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (p === '/api/vapid' && req.method === 'GET') { const k = await vapid(env); return k ? Response.json({ chave: k.publica }) : erro(503, 'Aviso não configurado.'); }
    if (p === '/api/matricular' && req.method === 'POST') {
      if (await demais(req, env, 'matricular')) return calma();
      const c = await req.json().catch(() => null);
      // Vem o resumo do código, e nunca o código: é o que o QR mostra ao celular que apresenta um computador novo.
      if (!c || !ID.test(c.computador) || !CODIGO.test(c.resumo)) return erro(400, 'Pedido inválido.');
      let pode = false;
      const chave = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
      if (chave && env.MATRICULA) pode = await iguais(chave, env.MATRICULA);
      else if (ID.test(c.por?.computador) && CODIGO.test(c.por?.codigo)) pode = await env.PONTO.getByName(c.por.computador).conhece(c.por.codigo);
      if (!pode) return erro(403, 'Sem permissão.');
      return (await env.PONTO.getByName(c.computador).matricular(c.resumo)) ? Response.json({ ok: true }) : erro(409, 'Computador já matriculado com outro código.');
    }
    const m = p.match(/^\/ws\/(pc|cel)\/([\w-]{22})$/);
    if (m) {
      if (req.headers.get('upgrade') !== 'websocket') return erro(426, 'Só WebSocket.');
      // Página de outro site não pode usar o navegador do dono para chegar aqui. O computador não manda Origin.
      const origem = req.headers.get('origin');
      if (origem && origem !== url.origin) return erro(403, 'Origem recusada.');
      if (!CODIGO.test(codigoDe(req))) return erro(401, 'Sem código.');
      if (await demais(req, env, 'ws')) return calma();
      return env.PONTO.getByName(m[2]).fetch(req);
    }
    if (p.startsWith('/api/') || p.startsWith('/ws/')) return erro(404, 'Não existe.');
    return env.ASSETS.fetch(req);
  },
};

export class Ponto extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // Responde ao pulso sem acordar: conexão parada não gasta a cota gratuita.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('pulso', 'pulso'));
  }
  #ler(k, padrao) { return this.ctx.storage.kv.get(k) ?? padrao; }
  /** Recusado antes de matricular: sem isso qualquer um criaria pontos e gastaria a cota. */
  async matricular(r) {
    const dono = this.#ler('dono');
    if (dono && dono !== r) return false;
    this.ctx.storage.kv.put('dono', r); return true;
  }
  /** Só código permanente, e do dono: o de pareamento e o de convidado não matriculam ninguém. Computador de antes não diz quais são os do dono. */
  async conhece(codigo) { return (this.#ler('donos') ?? this.#ler('celulares', [])).includes(await resumo(codigo)); }
  #pc() { return this.ctx.getWebSockets('pc').find((w) => w.readyState === 1); }

  async fetch(req) {
    const tipo = new URL(req.url).pathname.split('/')[2], codigo = codigoDe(req), r = await resumo(codigo);
    if (tipo === 'pc') { if (!this.#ler('dono') || this.#ler('dono') !== r) return erro(403, 'Computador não matriculado.'); }
    else {
      const par = this.#ler('parear');
      if (!this.#ler('celulares', []).includes(r) && !(par?.codigo === r && par.ate > Date.now())) return erro(403, 'Celular não reconhecido.');
      // O teto é de cada código: somado, um convidado com oito abas deixava o dono de fora. Cai a mais velha, e não a nova, porque
      // celular que trocou de rede deixa para trás uma ligação que só parece viva.
      const dele = this.ctx.getWebSockets('cel').filter((w) => w.readyState === 1).map((w) => ({ w, ...w.deserializeAttachment() })).filter((x) => x.r === r).sort((a, b) => (a.em ?? 0) - (b.em ?? 0));
      for (const x of dele.slice(0, Math.max(0, dele.length - POR_CODIGO + 1))) { x.w.close(4001, 'Outra conexão deste celular'); try { this.#pc()?.send(JSON.stringify({ saiu: x.n })); } catch { /* caiu */ } }
    }
    const [deles, meu] = Object.values(new WebSocketPair()), n = crypto.getRandomValues(new Uint32Array(1))[0];
    if (tipo === 'pc') for (const w of this.ctx.getWebSockets('pc')) w.close(4001, 'Outra conexão deste computador');
    this.ctx.acceptWebSocket(meu, [tipo]);
    meu.serializeAttachment({ tipo, n, r, em: Date.now() });
    if (tipo === 'pc') {
      // Conexão nova do computador, chaves novas: o celular refaz o aperto de mão.
      meu.send(JSON.stringify({ celulares: this.#celulares() }));
      this.#aosCelulares({ computador: true });
    } else {
      const pc = this.#pc();
      meu.send(JSON.stringify({ computador: !!pc, desde: this.#ler('saiu', null) }));
      pc?.send(JSON.stringify({ entrou: n, codigo: r }));
    }
    return new Response(null, { status: 101, webSocket: deles, headers: { 'sec-websocket-protocol': 'fay' } });
  }
  #celulares() { return this.ctx.getWebSockets('cel').map((w) => { const { n, r } = w.deserializeAttachment(); return { n, codigo: r }; }); }
  #aosCelulares(m) { for (const w of this.ctx.getWebSockets('cel')) try { w.send(JSON.stringify(m)); } catch { /* já caiu */ } }

  async webSocketMessage(ws, m) {
    const { tipo, n } = ws.deserializeAttachment();
    if (typeof m === 'string') { if (tipo === 'pc') await this.#ordem(ws, m); return; }
    if (m.byteLength > MAIOR) return ws.close(1009, 'Grande demais');
    if (tipo === 'cel') {
      const pc = this.#pc(); if (!pc) return;
      const q = new Uint8Array(m.byteLength + 4); new DataView(q.buffer).setUint32(0, n); q.set(new Uint8Array(m), 4); pc.send(q);
    } else if (m.byteLength > 4) {
      const para = new DataView(m).getUint32(0), cel = this.ctx.getWebSockets('cel').find((w) => w.deserializeAttachment().n === para);
      try { cel?.send(m.slice(4)); } catch { /* caiu no meio */ }
    }
  }
  /** O que o computador manda ao próprio ponto. */
  async #ordem(ws, texto) {
    let o; try { o = JSON.parse(texto); } catch { return; }
    if (Array.isArray(o.valem)) {
      this.ctx.storage.kv.put('celulares', o.valem.filter((x) => CODIGO.test(x)).slice(0, 20));
      if (Array.isArray(o.donos)) this.ctx.storage.kv.put('donos', o.donos.filter((x) => CODIGO.test(x)).slice(0, 20)); else this.ctx.storage.kv.delete('donos');
    }
    if (o.parear !== undefined) { if (o.parear && CODIGO.test(o.parear.codigo)) this.ctx.storage.kv.put('parear', { codigo: o.parear.codigo, ate: Math.min(o.parear.ate, Date.now() + 15 * 60000) }); else this.ctx.storage.kv.delete('parear'); }
    if (Array.isArray(o.valem) || o.parear !== undefined) {
      // Celular tirado cai agora, e não na próxima vez que ligar.
      const vale = new Set(this.#ler('celulares', [])), par = this.#ler('parear')?.codigo;
      for (const w of this.ctx.getWebSockets('cel')) { const { r } = w.deserializeAttachment(); if (!vale.has(r) && r !== par) w.close(4003, 'Celular desligado'); }
    }
    if (o.aviso) { const r = await entregar(this.env, o.aviso); try { ws.send(JSON.stringify({ aviso: o.aviso.id, r })); } catch { /* caiu */ } }
  }
  async webSocketClose(ws, codigo) { this.#saiu(ws); try { ws.close(codigo === 1005 || codigo === 1006 ? 1000 : codigo); } catch { /* já fechada */ } }
  async webSocketError(ws) { this.#saiu(ws); }
  #saiu(ws) {
    const { tipo, n } = ws.deserializeAttachment();
    if (tipo === 'cel') { try { this.#pc()?.send(JSON.stringify({ saiu: n })); } catch { /* caiu */ } return; }
    if (this.ctx.getWebSockets('pc').some((w) => w !== ws && w.readyState === 1)) return; // foi trocada por outra
    const saiu = Date.now(); this.ctx.storage.kv.put('saiu', saiu); this.#aosCelulares({ computador: false, desde: saiu });
  }
}

// ---------- aviso com o aplicativo fechado (VAPID, RFC 8292) ----------
async function vapid(env) {
  try {
    const jwk = JSON.parse(env.VAPID_JWK), publica = new Uint8Array(65);
    publica[0] = 4; publica.set(de64(jwk.x), 1); publica.set(de64(jwk.y), 33);
    return { privada: await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), publica: b64(publica) };
  } catch { return null; }
}
async function entregar(env, { endereco, corpo, assunto, urgente }) {
  let u; try { u = new URL(endereco); } catch { return 'recusado'; }
  // O computador diz o endereço: sem a lista, isto seria um carteiro para qualquer lugar.
  if (u.protocol !== 'https:' || u.port || !HOSTS.some((h) => h.test(u.hostname)) || typeof corpo !== 'string' || corpo.length > 6000) return 'recusado';
  const k = await vapid(env); if (!k) return 'sem-chave';
  const parte = (o) => b64(enc.encode(JSON.stringify(o)));
  const claro = parte({ typ: 'JWT', alg: 'ES256' }) + '.' + parte({ aud: u.origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.CONTATO || 'https://example.com' });
  const jwt = claro + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.privada, enc.encode(claro)));
  try {
    const r = await fetch(endereco, { method: 'POST', body: de64(corpo), signal: AbortSignal.timeout(8000), headers: { Authorization: `vapid t=${jwt}, k=${k.publica}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '14400', Urgency: urgente ? 'high' : 'normal', Topic: String(assunto).replace(/[^\w-]/g, '').slice(0, 32) || 'fay' } });
    return r.ok ? 'ok' : r.status === 404 || r.status === 410 ? 'morto' : 'falha ' + r.status;
  } catch { return 'falha'; }
}
