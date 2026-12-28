// O índice do passado: conversas com o Claude, documentos dos projetos, memórias e commits, num SQLite local.
// Roda à parte (node indice.mjs) para não travar os terminais; o núcleo só consulta.
import { execFileSync } from 'node:child_process';
import { chmodSync, closeSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { PASTA_MEMORIAS } from './sincronia.mjs';
import { CASA, PASTA_CLAUDE, PASTA_CONFIG, criarPastas } from './caminhos.mjs';
import { dasDitas, pastasDeProjeto } from './projetos.mjs';
import { FALADO, semFalado } from './marcas.mjs';
import { semSegredo } from './segredos.mjs';

export const ARQUIVO = path.join(PASTA_CONFIG, 'indice.db');
// Mudou o que se guarda? Suba o número, e o índice se refaz sozinho.
const VERSAO = 3;
const PEDACO = 8 * 1024 * 1024;

/** O que foi dito numa linha da conversa: só texto do dono e do Claude, sem saída de ferramenta nem recheio do sistema. */
export function falaDaLinha(d) {
  if ((d.type !== 'user' && d.type !== 'assistant') || d.isSidechain || d.isMeta) return null;
  const c = d.message?.content;
  let t = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b?.type === 'text').map((b) => b.text).join('\n') : '';
  t = t.replace(/<(system-reminder|command-[\w-]+|local-command-[\w-]+|task-notification)[^>]*>[\s\S]*?<\/\1>/g, '').trim();
  const falado = t.includes(FALADO); if (falado) t = semFalado(t).trim();
  return t.length < 3 ? null : { quem: d.type === 'user' ? 'dono' : 'claude', texto: semSegredo(t).slice(0, 6000), quando: Date.parse(d.timestamp) || 0, ...(falado && { falado }) };
}
/** O que a pessoa digitou vira busca segura do FTS5: cada palavra entre aspas, valendo começo de palavra. */
export const consulta = (q, junta = ' ') => (q.normalize('NFC').match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 12).map((p) => `"${p}"*`).join(junta);

/** A lista de segredos cresceu: tapa o que já estava guardado. Refazer do zero perderia as conversas que o Claude já apagou do disco. */
function taparDeNovo(db) {
  db.exec('BEGIN IMMEDIATE');
  try {
    if (db.prepare('PRAGMA user_version').get().user_version === 2) {
      const por = db.prepare('UPDATE passado SET texto = ? WHERE rowid = ?');
      for (const { rowid, texto } of db.prepare('SELECT rowid, texto FROM passado').all()) { const t = semSegredo(texto); if (t !== texto) por.run(t, rowid); }
      db.exec('PRAGMA user_version = 3');
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}
/** SQLITE_CORRUPT e SQLITE_NOTADB. */
export const estragado = (e) => [11, 26].includes((e?.errcode ?? 0) & 255);
export function abrirBanco(arquivo = ARQUIVO) {
  const db = new DatabaseSync(arquivo);
  chmodSync(arquivo, 0o600);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS fontes (caminho TEXT PRIMARY KEY, lido INTEGER, mexido REAL);
    CREATE VIRTUAL TABLE IF NOT EXISTS passado USING fts5(texto, tipo UNINDEXED, fonte UNINDEXED, quem UNINDEXED, projeto UNINDEXED, quando UNINDEXED, tokenize = "unicode61 remove_diacritics 2");`);
  if (db.prepare('PRAGMA user_version').get().user_version === 2) taparDeNovo(db);
  if (db.prepare('PRAGMA user_version').get().user_version !== VERSAO) db.exec(`DELETE FROM fontes; DELETE FROM passado; PRAGMA user_version = ${VERSAO}`);
  return db;
}
/** No trecho, char(1) e char(2) cercam o que casou: a tela pinta sem interpretar HTML. */
export function buscar(db, q, { projeto = null, limite = 30 } = {}) {
  const rodar = (m) => db.prepare(`SELECT snippet(passado, 0, char(1), char(2), ' … ', 28) AS trecho, tipo, fonte, quem, projeto, quando FROM passado
    WHERE passado MATCH ? ${projeto ? 'AND projeto = ?' : ''} ORDER BY bm25(passado) * (1 + 1 / (1 + (? - quando) / 2592000000.0)) LIMIT ?`).all(...[m, ...(projeto ? [projeto] : []), Date.now(), limite]);
  const todas = consulta(q);
  if (!todas) return [];
  const r = rodar(todas);
  return r.length ? r : rodar(consulta(q, ' OR ')); // nenhuma com tudo: vale qualquer palavra
}

// ---------- montar ----------
const soltos = new Set(pastasDeProjeto().filter((p) => path.dirname(p) === CASA).map((p) => path.basename(p)));
const longe = dasDitas();
function projetoDe(texto, cwd) {
  for (const t of [texto, cwd ?? '']) {
    const l = longe.find((p) => t.includes(p + '/') || t === p); if (l) return path.basename(l);
    const m = t.match(/\/github\/([\w.-]+)/); if (m) return m[1];
    for (const [, n] of t.matchAll(/\/home\/\w+\/([\w.-]+)/g)) if (soltos.has(n)) return n;
  }
  return null;
}
/** Um arquivo sem leitura, ou que sumiu no meio, não para a busca inteira. Defeito do próprio índice continua parando. */
let pulados = 0;
const pulou = (e) => { if (!e.syscall) throw e; pulados++; };
function lerConversas(db, por) {
  const raiz = path.join(PASTA_CLAUDE, 'projects');
  let pastas = []; try { pastas = readdirSync(raiz); } catch { return; }
  for (const p of pastas) {
    if (p.startsWith('-tmp-')) continue;
    let nomes = []; try { nomes = readdirSync(path.join(raiz, p)); } catch { continue; }
    for (const n of nomes.filter((x) => x.endsWith('.jsonl'))) try { lerConversa(db, por, path.join(raiz, p, n)); } catch (e) { pulou(e); }
  }
}
/** Só o que cresceu desde a última vez: há conversa de 80 MB. */
function lerConversa(db, por, arquivo) {
  const tam = statSync(arquivo).size, antes = por.fonte.get(arquivo);
  let lido = antes?.lido ?? 0;
  if (tam < lido) { por.apagar.run(arquivo); lido = 0; }
  if (tam === lido) return;
  const id = path.basename(arquivo, '.jsonl'), fd = openSync(arquivo, 'r');
  let resto = Buffer.alloc(0), projeto = null, pos = lido;
  db.exec('BEGIN');
  try {
    while (pos < tam) {
      const b = Buffer.alloc(Math.min(PEDACO, tam - pos)), n = readSync(fd, b, 0, b.length, pos);
      if (!n) break;
      pos += n;
      const junto = Buffer.concat([resto, b.subarray(0, n)]), fim = junto.lastIndexOf(10);
      resto = junto.subarray(fim + 1);
      if (fim < 0) continue;
      for (const l of junto.toString('utf8', 0, fim).split('\n')) {
        if (!l.includes('"type":"user"') && !l.includes('"type":"assistant"')) continue;
        let d; try { d = JSON.parse(l); } catch { continue; }
        projeto = projetoDe(l.length < 200000 ? l : '', d.cwd) ?? projeto;
        const f = falaDaLinha(d);
        if (f) por.por.run(f.texto, 'conversa', id, f.quem, projeto, f.quando);
      }
    }
    por.marcar.run(arquivo, pos - resto.length, 0); // linha pela metade fica para a próxima
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; } finally { closeSync(fd); }
}
function* documentos() {
  const andar = function* (pasta, fundo) {
    let itens = []; try { itens = readdirSync(pasta, { withFileTypes: true }); } catch { return; }
    for (const i of itens) {
      if (i.name.startsWith('.') || /^(node_modules|dist|build|target|vendor|\w*venvs?)$/.test(i.name)) continue;
      const c = path.join(pasta, i.name);
      if (i.isDirectory() && fundo > 0) yield* andar(c, fundo - 1);
      else if (i.isFile() && i.name.endsWith('.md')) yield c;
    }
  };
  for (const p of pastasDeProjeto()) for (const c of andar(p, 2)) yield [c, path.basename(p), 'documento'];
  const raiz = path.join(PASTA_CLAUDE, 'projects');
  let pastas = []; try { pastas = readdirSync(raiz); } catch { return; }
  for (const p of pastas) for (const c of andar(path.join(raiz, p, 'memory'), 0)) yield [c, null, 'memória'];
  // As que vêm e vão entre os dois computadores.
  for (const c of andar(PASTA_MEMORIAS, 1)) yield [c, null, 'memória'];
}
function lerDocumentos(db, por) {
  const vistos = new Set();
  db.exec('BEGIN');
  for (const [c, projeto, tipo] of documentos()) {
    let st; try { st = statSync(c); } catch { continue; }
    vistos.add(c);
    if (st.size > 1e6 || por.fonte.get(c)?.mexido === st.mtimeMs) continue;
    let texto; try { texto = readFileSync(c, 'utf8'); } catch (e) { pulou(e); continue; } // o que já se sabia dele fica
    por.apagar.run(c);
    // Por seção, para o achado apontar o trecho e não o documento inteiro.
    for (const s of texto.split(/\n(?=#{1,3} )/)) if (s.trim()) por.por.run(semSegredo(s).slice(0, 6000), tipo, c, null, projeto, st.mtimeMs);
    por.marcar.run(c, 0, st.mtimeMs);
  }
  for (const { caminho } of db.prepare("SELECT caminho FROM fontes WHERE caminho LIKE '%.md'").all()) if (!vistos.has(caminho)) { por.apagar.run(caminho); por.esquecer.run(caminho); }
  db.exec('COMMIT');
}
function lerCommits(db, por) {
  for (const pasta of pastasDeProjeto()) {
    const git = (...a) => execFileSync('git', ['-C', pasta, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000, maxBuffer: 32e6 });
    let log, cabeca; const chave = 'git:' + pasta;
    try {
      statSync(path.join(pasta, '.git'));
      cabeca = parseInt(git('rev-parse', 'HEAD').trim().slice(0, 12), 16);
      if (por.fonte.get(chave)?.lido === cabeca) continue;
      log = git('log', '-n', '300', '--no-merges', '--format=%at%x1f%s%n%b%x1e');
    } catch { continue; } // pasta sem git, ou repositório vazio
    db.exec('BEGIN'); por.apagar.run(chave);
    for (const c of log.split('\x1e')) { const [q, t] = c.trim().split('\x1f'); if (t) por.por.run(semSegredo(t.replace(/\nCo-Authored-By:.*/gi, '')).slice(0, 3000), 'commit', chave, null, path.basename(pasta), +q * 1000); }
    por.marcar.run(chave, cabeca, 0); db.exec('COMMIT');
  }
}
export function atualizar(db) {
  const apagar = db.prepare('DELETE FROM passado WHERE fonte = ?');
  const por = {
    fonte: db.prepare('SELECT lido, mexido FROM fontes WHERE caminho = ?'), marcar: db.prepare('INSERT OR REPLACE INTO fontes VALUES (?, ?, ?)'), esquecer: db.prepare('DELETE FROM fontes WHERE caminho = ?'),
    por: db.prepare('INSERT INTO passado (texto, tipo, fonte, quem, projeto, quando) VALUES (?, ?, ?, ?, ?, ?)'),
    // A conversa entra pelo código dela, e não pelo caminho do arquivo.
    apagar: { run: (f) => apagar.run(f.endsWith('.jsonl') ? path.basename(f, '.jsonl') : f) },
  };
  lerDocumentos(db, por); lerConversas(db, por); lerCommits(db, por);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  criarPastas();
  const t = Date.now(); let db;
  try { db = abrirBanco(); atualizar(db); } catch (e) {
    if (!estragado(e)) throw e;
    try { db?.close(); } catch { /* já não abre */ }
    // Guardado ao lado: pode ter conversa que o Claude já apagou do disco.
    const velho = `${ARQUIVO}.ilegivel-${new Date().toISOString().slice(0, 19).replaceAll(':', '')}`; renameSync(ARQUIVO, velho); for (const x of ['-wal', '-shm']) rmSync(ARQUIVO + x, { force: true });
    console.log(new Date().toISOString(), 'índice estragado, refeito do zero. O antigo ficou em', velho); db = abrirBanco(); atualizar(db);
  }
  console.log(new Date().toISOString(), 'índice em', Date.now() - t, 'ms,', db.prepare('SELECT count(*) n FROM passado').get().n, 'trechos' + (pulados ? `, ${pulados} sem leitura` : ''));
}
