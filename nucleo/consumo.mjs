// Quanto cada modelo trabalhou nos últimos 7 dias, pelos registros que os agentes já guardam neste computador.
// Roda à parte e responde um JSON na saída: a primeira volta lê mais de 1 GB de conversas; as seguintes, só o que cresceu.
import { closeSync, openSync, readSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASA, PASTA_CLAUDE, PASTA_CONFIG, criarPastas, gravarJson, lerJson } from './caminhos.mjs';

const ARQUIVO = path.join(PASTA_CONFIG, 'consumo.json');
// Duas semanas guardadas: a de agora e a anterior, para comparar.
const SEMANA = 7 * 86400e3, GUARDA = 2 * SEMANA, PEDACO = 8 * 1024 * 1024, VERSAO = 2;
/**
 * Quanto pesa cada tipo de token, na proporção do preço da API (platform.claude.com, lido em 22/12/2026): entrada, guardar por
 * 5 min, guardar por 1 h, reler, escrever. Serve só para comparar: a assinatura não cobra por token, e reler custa 1/20 de ler.
 */
const PESOS = { opus: [4, 5, 8, 0.2, 20], fable: [8, 10, 16, 0.2, 40], sonnet: [2, 2.5, 4, 0.1, 10], haiku: [0.1, 0.125, 0.2, 0.01, 0.5] };
const LONGA = 200000;

/** A pasta do projeto de um lugar qualquer dentro dele. Vazio: fora da pasta pessoal, que é onde rodam provas e rascunhos. */
export function projetoDe(cwd, casa = CASA) {
  if (cwd !== casa && !cwd?.startsWith(casa + '/')) return '';
  const [a, b] = path.relative(casa, cwd).split('/');
  return !a || a.startsWith('.') || (a === 'github' && !b) ? casa : path.join(casa, a, a === 'github' ? b : '');
}
/** Uma linha da conversa vira [código, [quando, modelo, novo, relido, escrito, guardado 5 min, guardado 1 h, projeto, de quem]]. A mesma resposta sai em várias linhas. */
export function respostaDaLinha(linha) {
  if (!linha.includes('"usage"')) return null;
  let d; try { d = JSON.parse(linha); } catch { return null; }
  const m = d.message, u = m?.usage;
  if (d.type !== 'assistant' || !u || !m.id || !m.model || m.model.startsWith('<')) return null;
  const guardou = u.cache_creation_input_tokens || 0, hora = Math.min(guardou, u.cache_creation?.ephemeral_1h_input_tokens || 0);
  // O modo conversa é o único Claude sem tela que a FAY abre na pasta pessoal.
  const deQuem = d.isSidechain ? 's' : d.entrypoint === 'sdk-cli' && d.cwd === CASA ? 'c' : '';
  return [m.id, [Date.parse(d.timestamp) || 0, m.model, (u.input_tokens || 0) + guardou, u.cache_read_input_tokens || 0, u.output_tokens || 0, guardou - hora, hora, projetoDe(d.cwd), deQuem]];
}
/** "claude-opus-5-6" vira "Opus 5.6"; nome que não conheço fica como veio. */
export const nomeDoModelo = (m) => { const x = m.match(/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/); return x ? x[1][0].toUpperCase() + x[1].slice(1) + ' ' + x[2] + (x[3] ? '.' + x[3] : '') : m.replace(/^opencode\//, ''); };
export function somar(respostas) {
  const s = new Map();
  for (const [, modelo, novo, relido, escrito] of respostas) {
    const x = s.get(modelo) ?? { nome: nomeDoModelo(modelo), respostas: 0, novo: 0, relido: 0, escrito: 0 };
    x.respostas++; x.novo += novo; x.relido += relido; x.escrito += escrito; s.set(modelo, x);
  }
  return [...s.values()].sort((a, b) => b.escrito - a.escrito);
}

/** O peso de uma resposta, nas três partes. O painel de agentes usa o mesmo, para a árvore e "Quem consome" não divergirem. */
export function pesoDe([, modelo, novo, relido, escrito, min5, hora]) {
  let p = PESOS[Object.keys(PESOS).find((k) => modelo.includes(k)) ?? 'opus'];
  if (modelo.includes('haiku') && novo + relido > 100000) p = p.map((x) => x * 5); // o único com preço por tamanho
  return { guardar: ((novo - min5 - hora) * p[0] + min5 * p[1] + hora * p[2]) / 1e6, reler: relido * p[3] / 1e6, escrever: escrito * p[4] / 1e6 };
}

/** De onde veio o gasto da semana, já pesado. `antes` só existe se o registro alcança a semana anterior inteira. */
export function origem(respostas, agora) {
  const s = { total: 0, antes: 0, respostas: 0, gastos: { guardar: 0, reler: 0, escrever: 0 }, subagentes: 0, longas: 0, conversa: 0 }, projetos = new Map();
  let primeira = agora;
  for (const [quando, modelo, novo, relido, escrito, min5, hora, projeto, deQuem] of respostas) {
    const { guardar, reler, escrever } = pesoDe([quando, modelo, novo, relido, escrito, min5, hora]), peso = guardar + reler + escrever;
    primeira = Math.min(primeira, quando);
    if (agora - quando > SEMANA) { s.antes += peso; continue; }
    s.total += peso; s.respostas++; s.gastos.guardar += guardar; s.gastos.reler += reler; s.gastos.escrever += escrever;
    if (deQuem === 's') s.subagentes += peso;
    if (deQuem === 'c') s.conversa += peso;
    if (novo + relido > LONGA) s.longas += peso;
    const x = projetos.get(projeto) ?? { pasta: projeto, peso: 0, tokens: 0 }; x.peso += peso; x.tokens += novo + relido + escrito; projetos.set(projeto, x);
  }
  if (agora - primeira < GUARDA - 86400e3) s.antes = null;
  return { ...s, projetos: [...projetos.values()].sort((a, b) => b.peso - a.peso) };
}

function doClaude(agora) {
  const g = lerJson(ARQUIVO, {}), velho = g.v === VERSAO ? g : { arquivos: {}, respostas: {} }, arquivos = {}, respostas = velho.respostas; let mudou = g.v !== VERSAO;
  const base = path.join(PASTA_CLAUDE, 'projects');
  let nomes = []; try { nomes = readdirSync(base, { recursive: true }); } catch { /* ainda sem conversas */ }
  for (const nome of nomes) {
    if (!nome.endsWith('.jsonl')) continue;
    const a = path.join(base, nome);
    let st; try { st = statSync(a); } catch { continue; }
    if (agora - st.mtimeMs > GUARDA) continue;
    let pos = velho.arquivos[nome] ?? 0;
    if (pos > st.size) pos = 0; // o arquivo foi refeito
    if (pos < st.size) {
      mudou = true;
      const fd = openSync(a, 'r'), b = Buffer.alloc(PEDACO); let resto = Buffer.alloc(0);
      try {
        for (let lidos, onde = pos; (lidos = readSync(fd, b, 0, PEDACO, onde)) > 0; onde += lidos) {
          const tudo = Buffer.concat([resto, b.subarray(0, lidos)]), fim = tudo.lastIndexOf(10) + 1;
          for (const l of tudo.toString('utf8', 0, fim).split('\n')) { const r = respostaDaLinha(l); if (r && !(respostas[r[0]]?.[4] > r[1][4])) respostas[r[0]] = r[1]; }
          resto = Buffer.from(tudo.subarray(fim)); pos = onde + lidos - resto.length; // linha pela metade fica para a próxima volta
        }
      } finally { closeSync(fd); }
    }
    arquivos[nome] = pos;
  }
  for (const [id, r] of Object.entries(respostas)) if (agora - r[0] > GUARDA) delete respostas[id];
  if (mudou) gravarJson(ARQUIVO, { v: VERSAO, arquivos, respostas });
  return Object.values(respostas);
}
async function doOpencode(agora) {
  const { DatabaseSync } = await import('node:sqlite');
  const banco = new DatabaseSync(process.env.FAY_OPENCODE_BANCO || path.join(process.env.FAY_DIR || path.join(CASA, '.local/share/opencode'), 'opencode.db'), { readOnly: true });
  try {
    return somar(banco.prepare(`SELECT time_created q, json_extract(data,'$.providerID') p, json_extract(data,'$.modelID') m, json_extract(data,'$.tokens') t FROM message WHERE time_created > ? AND json_extract(data,'$.role')='assistant'`).all(agora - SEMANA)
      .map((x) => { const t = JSON.parse(x.t || '{}'); return [x.q, x.p + '/' + x.m, (t.input || 0) + (t.cache?.write || 0), t.cache?.read || 0, (t.output || 0) + (t.reasoning || 0)]; }));
  } finally { banco.close(); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  criarPastas();
  const agora = Date.now(), tenta = async (f) => { try { return await f(agora); } catch (e) { console.error('consumo:', e.message); return null; } };
  const r = await tenta(doClaude);
  process.stdout.write(JSON.stringify({ claude: r && somar(r.filter((x) => agora - x[0] <= SEMANA)), origem: r && origem(r, agora), opencode: await tenta(doOpencode) }));
}
