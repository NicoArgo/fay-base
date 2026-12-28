// Roda dentro do opencode aberto pela FAY e conta ao núcleo em que pé ele está. Fora dela, não faz nada.
export const Fay = async ({ client }) => {
  const unix = process.env.FAY_GANCHO, id = process.env.FAY_TERMINAL;
  if (!unix || !id) return {};
  // Um opencode que este venha a chamar herdaria as marcas e falaria no lugar dele.
  delete process.env.FAY_GANCHO; delete process.env.FAY_TERMINAL;
  let fila = Promise.resolve();
  // Em fila, para a ordem não trocar; falha calada, porque a FAY fora do ar não pode atrapalhar o trabalho.
  const diz = (m) => { fila = fila.then(() => fetch(`http://fay/${id}/agente`, { unix, method: 'POST', body: JSON.stringify(m), signal: AbortSignal.timeout(2000) })).catch(() => {}); };
  const filhas = new Set(); // conversa de subagente: o fim dela não é o fim do trabalho
  setTimeout(() => diz({ que: 'abriu' }), 1500); // antes disso o campo ainda não recebe texto
  return {
    event: async ({ event: e }) => {
      const p = e.properties ?? {}, conversa = p.sessionID ?? p.info?.id;
      if (e.type === 'session.created' && p.info?.parentID) filhas.add(conversa);
      if (/^(permission|question)\.(asked|updated)$/.test(e.type)) return diz({ que: 'espera', texto: e.type[0] === 'q' ? p.questions?.[0]?.question : `${p.permission ?? 'permissão'}: ${p.metadata?.command ?? p.patterns?.join(', ') ?? p.title ?? ''}` });
      if (/^(permission|question)\.(replied|rejected)$/.test(e.type)) return diz({ que: 'respondida' });
      if (!conversa || filhas.has(conversa)) return;
      if (e.type === 'session.status' && p.status?.type !== 'idle') diz({ que: 'trabalhando', conversa });
      else if (e.type === 'session.error') { if (p.error?.name !== 'MessageAbortedError') diz({ que: 'erro', conversa, texto: p.error?.data?.message ?? p.error?.name }); }
      else if (e.type === 'session.idle') {
        const [m, s] = await Promise.all([client.session.messages({ path: { id: conversa } }), client.session.get({ path: { id: conversa } })]).catch(() => []);
        const dito = (x) => (x?.parts ?? []).filter((y) => y.type === 'text' && !y.synthetic).map((y) => y.text).join('\n');
        const u = m?.data?.at(-1), titulo = s?.data?.title;
        diz({ que: 'terminou', conversa, modelo: u?.info?.modelID, titulo: /^New session/.test(titulo ?? '') ? null : titulo, texto: u?.info?.role === 'assistant' ? dito(u) : '',
          ultimas: (m?.data ?? []).slice(-30).map((x) => ({ quem: x.info?.role === 'user' ? 'dono' : 'agente', texto: dito(x).slice(0, 12000) })).filter((x) => x.texto) });
      }
    },
  };
};
