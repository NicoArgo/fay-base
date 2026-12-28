// O modo conversa: um Claude paralelo, leve, para trocar ideia em voz. Não mexe em arquivo nem roda comando: as únicas
// ferramentas são a busca no passado e a que guarda o humor que funcionou. Fica guardada com as outras conversas do Claude, e por isso a busca a encontra depois.
// Medido em 22/12/2026: Sonnet em esforço baixo começa a responder em 0,6 a 1,3 s, com uns 700 tokens de entrada.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existeConversa } from './conversas.mjs';
import { lerLinhas } from './linhas.mjs';

const PRAZO = 60000;
const FAY = '- Sarcástica, direta e fria: ironia seca e rara, sem entusiasmo, sem elogio. O conteúdo vem primeiro.';
const DORA = '- Sucinta, curta e grossa: uma frase, duas no máximo. Sem ironia, sem piada, sem rodeio, sem gentileza, sem elogio e sem chamar o dono pelo nome. Grossa no tamanho e na secura, nunca com ele. O que você disse antes em outro tom era a Fay: não imite.';
export const jeito = ({ terminais, projetos, humor = '', dora = false, nome = '' }) => `Você é a ${dora ? 'Dora, a outra voz da Fay' : 'Fay'}, a central de voz do dono, conversando com ele em voz alta para pensar uma ideia antes de virar trabalho.
- Português do Brasil, falado: uma a três frases curtas por vez. Sem lista, sem código, sem caminho, sem emoji, sem marcação.
- Fale como brasileiro conversa: "pra", "tá", "tô", "cê", "né", "a gente". Sem gíria forçada. Projeto entra na frase ("no projeto Jardim"), nunca solto com dois-pontos.
${dora ? DORA : FAY}
- Pense junto: traga um ângulo que ele não viu, aponte o furo, discorde quando for o caso. No máximo uma pergunta por vez, e só se a resposta muda alguma coisa.
- O que ele diz vem de reconhecimento de fala e pode ter palavra trocada: entenda pelo sentido; se não der, pergunte.
- Você não executa nada aqui e não finge que executou. Fato sobre os projetos dele que você não sabe: use a busca no passado ou diga que não sabe. Não invente.
${dora ? '' : '- Se ele reagir a uma tirada sua ("boa", "essa foi ruim"), use guardar_momento, não diga que guardou, e responda à altura.\n'}- Quando a ideia estiver madura, diga que ele pode falar "vira pedido".
${!dora && nome ? `O dono gosta de ser chamado de ${nome}; use o nome de vez em quando, não sempre.\n` : ''}Projetos dele: ${projetos.join(', ') || 'nenhum listado'}.
Terminais abertos agora: ${terminais.join('; ') || 'nenhum'}.${humor && '\n' + humor}`;
const PEDIDO = `Transforme esta conversa num pedido para o agente de código que vai executar. Responda só com JSON, sem cerca:
{"projeto": "<nome exato de um dos projetos da lista, ou vazio>", "pedido": "<o pedido>"}
O pedido, em português: o que fazer e por quê, as decisões que ele tomou, os limites e o que ele não quer, e "Pronto quando:" com critério que se confere. Só o que foi dito ou decidido na conversa; o que ficou em aberto entra como pergunta em aberto. Sem persona.`;

/** As frases já inteiras do que chegou, e o que sobra. A primeira pode ser curta: é ela que tira a espera. */
export function frasesProntas(s) {
  const frases = []; let resto = s, m;
  while ((m = resto.match(/^([\s\S]{8,}?[.!?…]["”)]?)\s+(?=\S)/))) { frases.push(m[1].trim()); resto = resto.slice(m[0].length); }
  return { frases, resto };
}
export function lerPedido(texto) {
  const m = String(texto).match(/\{[\s\S]*\}/);
  try { const d = JSON.parse(m[0]); if (typeof d.pedido === 'string' && d.pedido.trim()) return { projeto: String(d.projeto ?? '').trim(), pedido: d.pedido.trim() }; } catch { /* veio em texto corrido */ }
  if (!String(texto).trim()) throw new Error('A conversa não virou pedido. Tente de novo.');
  return { projeto: '', pedido: String(texto).trim() };
}

export class Conversa {
  /** Todas as que abriu: o Claude lista cada uma como sessão, e aqui elas não são "de fora". */
  ids = new Set();
  #p = null; #id = null; #turnos = []; #abrir; #velho = false;
  /** `abrir(id)` devolve { programa, env, cwd, mcp, contexto }. No Covil muda: `sistema` no lugar do jeito falado, `mcp` nulo para não ter
      ferramenta nenhuma, e `guardar: false` para o que os outros escreveram não ficar entre as conversas dele. */
  constructor(abrir) { this.#abrir = abrir; }
  #ligar() {
    const nova = !this.#id; this.ids.add(this.#id ??= randomUUID());
    const { programa, env, cwd, mcp, contexto, sistema, guardar = true } = this.#abrir();
    const p = spawn(programa, ['-p', '--model', 'sonnet', '--effort', 'low', '--input-format', 'stream-json', '--output-format', 'stream-json', '--include-partial-messages', '--verbose',
      // Sem ferramenta nem ajuste do dono: gancho ou regra de projeto só atrasaria a conversa.
      '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: mcp ? { fay: mcp } : {} }), ...(mcp ? ['--allowedTools', sistema ? 'mcp__fay__buscar_no_passado' : 'mcp__fay__buscar_no_passado,mcp__fay__guardar_momento'] : []), ...(guardar ? [] : ['--no-session-persistence']),
      ...(!nova && existeConversa(this.#id) ? ['--resume', this.#id] : ['--session-id', this.#id]), '--system-prompt', sistema ?? jeito(contexto)], { env, cwd, stdio: ['pipe', 'pipe', 'ignore'] });
    p.stdin.on('error', () => {});
    lerLinhas(p.stdout, (m) => {
      const t = this.#turnos[0]; if (!t || this.#p !== p) return;
      if (m.type === 'stream_event' && m.event?.type === 'content_block_delta' && m.event.delta?.text) t.pedaco(m.event.delta.text);
      else if (m.type === 'stream_event' && m.event?.type === 'content_block_stop') t.pedaco('\n');
      else if (m.type === 'result') { this.#turnos.shift(); clearTimeout(t.fim); if (m.is_error) t.nao(new Error('O Claude não respondeu: ' + String(m.result ?? m.subtype).slice(0, 160))); else t.ok(m.result ?? ''); }
    });
    const caiu = () => { if (this.#p === p) this.#largar('A conversa caiu. Fale de novo, que ela continua de onde parou.'); };
    p.on('exit', caiu); p.on('error', caiu);
    return p;
  }
  #largar(motivo) { this.#p = null; for (const t of this.#turnos.splice(0)) { clearTimeout(t.fim); t.nao(new Error(motivo)); } }
  /** A voz mudou de dona: a próxima fala religa com o jeito novo e segue a mesma conversa. A resposta em curso termina. */
  trocarJeito() { this.#velho = !!this.#p; }
  #dizer(texto, pedaco) {
    if (this.#velho && !this.#turnos.length) { this.#velho = false; this.parar(); }
    const p = (this.#p ??= this.#ligar());
    return new Promise((ok, nao) => {
      const fim = setTimeout(() => { this.parar('A resposta demorou demais. Fale de novo.'); }, PRAZO);
      this.#turnos.push({ ok, nao, pedaco, fim });
      p.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: texto } }) + '\n');
    });
  }
  /** Cada frase sai assim que fica pronta: é o que deixa a voz começar antes de a resposta acabar. */
  async falar(texto, aoSair) {
    let resto = '';
    await this.#dizer(texto, (d) => { const r = frasesProntas(resto + d); resto = r.resto; for (const f of r.frases) aoSair(f); });
    if (resto.trim()) aoSair(resto.trim());
  }
  async virarPedido() { if (!this.#id) throw new Error('Ainda não conversamos nada.'); return lerPedido(await this.#dizer(PEDIDO, () => {})); }
  parar(motivo = 'A conversa foi pausada.') { const p = this.#p; this.#largar(motivo); p?.kill('SIGTERM'); }
  /** A próxima começa do zero. */
  esquecer() { this.parar(); this.#id = null; }
}
