// A permissão que se responde pelo celular. Puro: o que mostrar e o que devolver ao Claude.
const LIMITE = 12000;
const eTexto = (s) => typeof s === 'string';

/** O pedido por inteiro. `cortado`: não coube, e então o celular não deixa permitir: ninguém aprova o que não leu. */
export function pedidoDePermissao(id, { tool_name: ferramenta, tool_input: e = {} }) {
  if (ferramenta === 'AskUserQuestion') return { id, ferramenta, perguntas: (e.questions ?? []).map((q) => ({ pergunta: String(q.question), varias: !!q.multiSelect, opcoes: (q.options ?? []).map((o) => ({ nome: String(o.label), dica: String(o.description ?? '') })) })) };
  const troca = eTexto(e.old_string) && eTexto(e.new_string), arquivo = eTexto(e.file_path) && (troca || eTexto(e.content));
  const [texto, visto] = eTexto(e.command) ? [e.command, ['command', 'timeout']]
    : eTexto(e.plan) ? [e.plan, ['plan']]
    : arquivo ? [`${e.file_path}\n\n${troca ? `Sai:\n${e.old_string}\n\nEntra:\n${e.new_string}` : `Escreve:\n${e.content}`}`, ['file_path', ...(troca ? ['old_string', 'new_string'] : ['content'])]]
    : [JSON.stringify(e, null, 2), Object.keys(e)];
  // O que mais vier no pedido também se mostra, seja qual for a ferramenta: "rodar fora da proteção", ou os comandos que vão
  // junto de um plano, mudam o que se está aprovando.
  const resto = Object.entries(e).filter(([k, v]) => !visto.includes(k) && !(k === 'description' && eTexto(v) && v.length <= 300));
  const tudo = texto + (resto.length ? '\n\n' + resto.map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n') : '');
  return { id, ferramenta, sobre: eTexto(e.description) ? e.description.slice(0, 300) : '', texto: tudo.slice(0, LIMITE), cortado: tudo.length > LIMITE };
}

/** O que o gancho devolve. Pergunta precisa de resposta em todas; o texto pode ser livre. */
export function decisao(ev, { permitir, respostas }) {
  const sai = (decision) => ({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision } });
  if (permitir !== true) return sai({ behavior: 'deny', message: 'O dono negou pelo celular.' });
  const p = pedidoDePermissao('', ev);
  if (p.cortado) throw new Error('O pedido é grande demais para ler no celular. Responda no computador.');
  if (!p.perguntas) return sai({ behavior: 'allow', updatedInput: ev.tool_input });
  const answers = {};
  for (const { pergunta } of p.perguntas) {
    const r = respostas && Object.hasOwn(respostas, pergunta) ? respostas[pergunta] : null;
    if (!eTexto(r) || !r.trim()) throw new Error('Falta responder uma pergunta.');
    answers[pergunta] = r.trim().slice(0, 2000);
  }
  return sai({ behavior: 'allow', updatedInput: { ...ev.tool_input, answers } });
}
