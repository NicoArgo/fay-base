// A casca do aplicativo, para abrir na hora e sem rede, e o aviso com ele fechado. Dado do dono não passa por aqui.
const CASCA = 'fay-casca-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const n of await caches.keys()) if (n !== CASCA && n !== 'fay-partilha') await caches.delete(n); await self.clients.claim(); })()));

async function pagina(e) {
  const c = await caches.open(CASCA);
  const rede = fetch(e.request).then(async (r) => {
    if (r.ok && (r.headers.get('content-type') ?? '').includes('text/html')) {
      const html = await r.clone().text(), usa = new Set(html.match(/\/assets\/[\w.-]+/g) ?? []);
      await c.put('/', r.clone());
      // Busca já os arquivos da versão nova, e tira os da antiga.
      for (const a of usa) if (!(await c.match(a))) { const x = await fetch(a).catch(() => null); if (x?.ok) await c.put(a, x); }
    }
    return r;
  });
  e.waitUntil(rede.catch(() => {}));
  return (await Promise.race([rede.catch(() => null), new Promise((ok) => setTimeout(ok, 3000, null))])) || (await c.match('/')) || rede;
}
async function guardado(e) {
  const c = await caches.open(CASCA), ja = await c.match(e.request); if (ja) return ja;
  const r = await fetch(e.request);
  // Arquivo que sumiu numa publicação volta como página: guardado assim, quebraria o aplicativo.
  if (r.ok && !(r.headers.get('content-type') ?? '').includes('text/html')) await c.put(e.request, r.clone());
  return r;
}
/** O Compartilhar do Android chega como formulário. Fica no aparelho até o dono escolher para onde vai. */
async function partilhar(e) {
  const f = await e.request.formData(), c = await caches.open('fay-partilha');
  await c.put('/partilha', new Response(f)); return Response.redirect('/?partilha=1', 303);
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method === 'POST' && u.origin === location.origin && u.pathname === '/compartilhar') return e.respondWith(partilhar(e));
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/ws/')) return;
  if (e.request.mode === 'navigate') return e.respondWith(pagina(e));
  if (u.pathname.startsWith('/assets/') || /^\/icone/.test(u.pathname)) e.respondWith(guardado(e));
});
self.addEventListener('push', (e) => {
  let a = {}; try { a = e.data.json(); } catch { /* aviso vazio */ }
  e.waitUntil(self.registration.showNotification(a.titulo || 'Fay', { body: a.corpo || '', tag: a.t || 'fay', renotify: true, icon: '/icone-192.png', badge: '/selo.png', data: { t: a.t, pc: a.pc }, vibrate: [80, 40, 80] }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const { t, pc } = e.notification.data ?? {};
  e.waitUntil((async () => {
    const [aba] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (aba) { await aba.focus(); if (t) aba.postMessage({ abrir: { t, pc } }); return; }
    await self.clients.openWindow(t ? `/?t=${encodeURIComponent(t)}&pc=${encodeURIComponent(pc)}` : '/');
  })());
});
