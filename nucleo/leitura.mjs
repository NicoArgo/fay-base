// O que o celular vê de cada coisa: a conversa em falas e passos, o cartão sem o que é só do computador, a imagem encolhida.
import { spawn } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { ficha } from './agentes.mjs';
import { linhasDoConvidado } from './convidado.mjs';
import { fimDaConversa } from './conversas.mjs';
import { semFala } from './fala.mjs';
import { fotoLimpa } from './foto_limpa.mjs';
import { falaDaLinha } from './indice.mjs';
import { semSegredo } from './segredos.mjs';
import { PASTA_QUADRO } from './quadro.mjs';
import { semFalado } from './marcas.mjs';

const curto = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
/** Verbo, e o nome da coisa quando são várias seguidas: "Leu 4 arquivos". */
const FEITO = { Read: ['ler', 'Leu', 'arquivos'], Grep: ['buscar', 'Buscou', 'vezes'], Glob: ['buscar', 'Buscou', 'vezes'], Edit: ['editar', 'Mudou', 'arquivos'], Write: ['editar', 'Escreveu', 'arquivos'], NotebookEdit: ['editar', 'Mudou', 'arquivos'], Bash: ['rodar', 'Rodou', 'comandos'], WebFetch: ['buscar', 'Pesquisou', 'vezes'], WebSearch: ['buscar', 'Pesquisou', 'vezes'], Agent: ['agente', 'Chamou', 'ajudantes'], Task: ['agente', 'Chamou', 'ajudantes'], mcp__fay__mostrar_no_quadro: ['quadro', 'Pôs no quadro', 'cartões'], AskUserQuestion: ['perguntar', 'Perguntou', 'coisas'] };
function passo(nome, e = {}) {
  const [icone, verbo, varios] = FEITO[nome] ?? ['usar', 'Usou', 'ferramentas'];
  const alvo = e.file_path ? path.basename(e.file_path) : e.questions?.[0]?.question ?? e.titulo ?? e.pattern ?? e.description ?? e.query ?? e.url ?? e.command ?? (FEITO[nome] ? '' : nome.replace(/^mcp__(\w+?)__/, '$1: '));
  return { quem: 'passo', icone, verbo, varios, alvo: semSegredo(curto(alvo, 90)) };
}
/** Das linhas da conversa do Claude, as falas e os passos; passos iguais seguidos viram um só. Pura. */
export function falasEPassos(linhas, quantas = 80) {
  const saida = [];
  for (const d of linhas) {
    if (d.isSidechain || d.isMeta) continue;
    const f = falaDaLinha(d);
    if (f) { const texto = d.type === 'assistant' ? semFala(f.texto) : f.texto; if (texto) saida.push({ quem: f.quem === 'dono' ? 'dono' : 'agente', texto, quando: f.quando }); }
    if (d.type !== 'assistant' || !Array.isArray(d.message?.content)) continue;
    for (const c of d.message.content) {
      if (c.type !== 'tool_use') continue;
      const p = passo(c.name, c.input), antes = saida.at(-1);
      if (antes?.quem === 'passo' && antes.verbo === p.verbo) { antes.n++; antes.alvo = p.alvo; } else saida.push({ ...p, n: 1 });
    }
  }
  return saida.slice(-quantas).map((x) => (x.quem !== 'passo' ? x : { quem: 'passo', icone: x.icone, texto: x.n > 1 ? `${x.verbo} ${x.n} ${x.varios}` : `${x.verbo} ${x.alvo}`.trim() }));
}
/** `d`: os dados do terminal, como o núcleo os mostra. */
export function lerFalas(d) {
  if (d.tipo === 'claude') return falasEPassos(fimDaConversa(d.conversa, 1024 * 1024));
  if (d.convidado) return falasEPassos(linhasDoConvidado(d));
  let l = []; try { l = ficha(d.tipo)?.ultimas?.({ dados: d }) ?? []; } catch { /* sem registro */ }
  if (!l.length && d.pedido) l.push({ quem: 'dono', texto: d.pedido });
  if (l.length < 2 && (d.fala || d.motivo)) l.push({ quem: 'agente', texto: d.fala || d.motivo });
  return l.map((f) => ({ quem: f.quem, texto: semSegredo(semFala(semFalado(f.texto))).slice(0, 6000) }));
}

const DO_TERMINAL = ['id', 'tipo', 'agente', 'avisa', 'puro', 'projeto', 'titulo', 'estado', 'motivo', 'pedido', 'desde', 'recados', 'fala', 'modelo', 'cheio', 'git', 'parou', 'permissoes', 'par', 'convidado'];
/** O texto solto vai tapado como a conversa. O pedido de permissão, não: ele responde ao que está lá, inteiro. */
const TAPADOS = new Set(['titulo', 'motivo', 'pedido', 'fala']);
export const doTerminal = (d) => Object.fromEntries(DO_TERMINAL.filter((k) => d[k] !== undefined).map((k) => [k, k === 'recados' ? d[k]?.map(semFalado) : TAPADOS.has(k) && typeof d[k] === 'string' ? semSegredo(d[k]) : d[k]]));
/** Nota e pilha são do quadro livre, que fica no computador (o que está na pilha vai, solto); aqui só o que pede o olho ou a resposta dele. */
export const vaiAoCelular = (c) => c.tipo !== 'nota' && c.tipo !== 'pilha' && !c.arquivado;
export const doCartao = ({ id, tipo, titulo, nota, projeto, versao, veredito, criado, respostas, endereco, cores, texto, arquivo, arquivo2, pagina, terminal }) => ({ id, tipo, titulo, nota, projeto, versao, veredito, criado, terminal, respostas: (respostas ?? []).slice(-4).map(({ quando, veredito: v, comentario }) => ({ quando, veredito: v, comentario })), endereco, cores, texto, temArquivo: !!arquivo, temOutro: !!arquivo2, viva: !!pagina });

function converter(args, entrada, prazo = 20000) {
  return new Promise((ok, nao) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-nostdin', ...args], { stdio: [entrada ? 'pipe' : 'ignore', 'pipe', 'ignore'] }), l = [];
    const fim = setTimeout(() => p.kill('SIGKILL'), prazo);
    p.stdout.on('data', (b) => l.push(b)); p.on('error', (e) => { clearTimeout(fim); nao(e); });
    p.on('close', (c) => { clearTimeout(fim); const b = Buffer.concat(l); if (c || !b.length) nao(new Error('Não consegui converter.')); else ok(b); });
    if (entrada) { p.stdin.on('error', () => {}); p.stdin.end(entrada); }
  });
}
/** Sem -nostdin aqui: a entrada é o som. 10 s de fala caem de 480 KB para uns 40. */
export async function encolherSom(wav) {
  const p = spawn('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', '32k', '-f', 'ogg', 'pipe:1'], { stdio: ['pipe', 'pipe', 'ignore'] }), l = [];
  return new Promise((ok) => {
    const pronto = (b, tipo) => ok({ som: b.toString('base64'), tipo });
    p.stdout.on('data', (b) => l.push(b)); p.stdin.on('error', () => {}); p.on('error', () => pronto(wav, 'audio/wav'));
    p.on('close', (c) => { const b = Buffer.concat(l); if (c || !b.length) pronto(wav, 'audio/wav'); else pronto(b, 'audio/ogg'); });
    p.stdin.end(wav);
  });
}
const TIPO = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4' };
const guardadas = new Map();
/** O arquivo do cartão, no tamanho que o celular mostra. */
export async function midiaDe(c, outro = false, mini = false) {
  const nome = outro ? c.arquivo2 : c.arquivo;
  if (!nome || path.basename(nome) !== nome) throw new Error('Este cartão não tem arquivo.');
  const a = path.join(PASTA_QUADRO, 'arquivos', nome), chave = a + (mini ? ' mini' : ''), tipo = TIPO[path.extname(nome).slice(1).toLowerCase()];
  if (!tipo) throw new Error('Esse tipo só abre no computador.');
  if (guardadas.has(chave)) return guardadas.get(chave);
  const { size } = await stat(a); let r;
  if (tipo.startsWith('image/') && !/gif|svg/.test(tipo)) {
    // `image2pipe`, e não `webp`: pelo cano o outro não volta para escrever o tamanho, e o navegador recusa a imagem de mais de 32 KB.
    const b = await converter(['-i', a, '-vf', `scale='min(${mini ? 480 : 1600},iw)':-2`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', '-f', 'image2pipe', 'pipe:1']).catch(() => null);
    if (b && b.length < size) r = { tipo: 'image/webp', dados: b.toString('base64') };
  }
  if (!r) { if (size > 20e6) throw new Error('Grande demais para o celular. Veja no computador.'); let b = await readFile(a); if (tipo.startsWith('image/')) try { b = fotoLimpa(b); } catch { /* SVG, ou imagem estranha: é o celular do próprio dono */ } r = { tipo, dados: b.toString('base64') }; }
  guardadas.set(chave, r); if (guardadas.size > 40) guardadas.delete(guardadas.keys().next().value);
  return r;
}
