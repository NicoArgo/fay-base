// Liga este computador à memória comum (um repositório privado seu, dito em ~/.config/fay/enderecos.json) e, na primeira vez, leva as que já havia.
//   node tools/memorias.mjs ver      só mostra para onde cada pasta de memória iria
//   node tools/memorias.mjs ligar    baixa o repositório, copia as daqui, junta e envia. Rodar de novo só sincroniza
// As originais, em ~/.claude/projects, ficam onde estão. Com a mesma nota diferente nos dois lados vale a mais nova, e a outra
// vai para antigas/. O que parece ter senha não é copiado: aparece na lista, para o dono limpar.
import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { CASA, PASTA_CLAUDE, lerJson } from '../nucleo/caminhos.mjs';
import { endereco } from '../nucleo/dono.mjs';
import { Pareamento } from '../nucleo/pareamento.mjs';
import { ParDoQuadro } from '../nucleo/par_do_quadro.mjs';
import { COMPUTADOR, Memorias, PASTA_MEMORIAS, chaveDaMemoria, simples } from '../nucleo/sincronia.mjs';
import { temSegredo } from '../nucleo/segredos.mjs';

const REMOTO = process.env.FAY_REMOTO_MEMORIAS || endereco('memorias'), RAIZ = path.join(PASTA_CLAUDE, 'projects');
const listar = (p) => { try { return readdirSync(p, { withFileTypes: true }); } catch { return []; } };

/** A pasta em que a conversa aconteceu está dentro dela: o nome da pasta de memória perde acento e espaço, e não volta atrás. */
function lugarDe(p) {
  for (const f of listar(p).filter((x) => x.name.endsWith('.jsonl'))) {
    const fd = openSync(path.join(p, f.name), 'r'), b = Buffer.alloc(200000); let n; try { n = readSync(fd, b, 0, b.length, 0); } finally { closeSync(fd); }
    const m = b.toString('utf8', 0, n).match(/"cwd":("(?:[^"\\]|\\.)*")/); if (m) return JSON.parse(m[1]);
  }
  return null;
}
/** Os repositórios daqui pelo nome da pasta: projeto que mudou de lugar ainda acha o dele. Dois com o mesmo nome não decidem. */
function porNome() {
  const m = new Map();
  const andar = (p, fundo) => { for (const d of listar(p)) { if (!d.isDirectory() || d.name.startsWith('.') || d.name === 'node_modules') continue; const c = path.join(p, d.name); if (existsSync(path.join(c, '.git'))) m.set(d.name, [...(m.get(d.name) ?? []), c]); if (fundo) andar(c, fundo - 1); } };
  andar(CASA, 6); return m;
}
async function destinos() {
  const nomes = porNome(), saida = [];
  for (const d of listar(RAIZ)) {
    const p = path.join(RAIZ, d.name, 'memory'), notas = listar(p).filter((x) => x.isFile() && x.name.endsWith('.md')).map((x) => x.name); if (!notas.length) continue;
    const cwd = lugarDe(path.join(RAIZ, d.name)); let chave;
    if (cwd && existsSync(cwd)) chave = await chaveDaMemoria(cwd);
    else {
      const nome = cwd ? path.basename(cwd) : null, achados = [...nomes].filter(([n]) => (nome ? n === nome : d.name.endsWith('-' + n.normalize('NFC').replace(/[^A-Za-z0-9]/g, '-')))).sort(([a], [b]) => b.length - a.length)[0]?.[1] ?? [];
      const chaves = new Set(await Promise.all(achados.map(chaveDaMemoria)));
      chave = chaves.size === 1 ? [...chaves][0] : 'pasta-' + simples(nome ?? d.name.replace(/^-home-[^-]+-/, ''));
    }
    saida.push({ de: p, chave, notas });
  }
  return saida;
}
/** O índice junta as linhas dos dois; a mesma nota citada nos dois fica com a linha da versão mais nova. */
export function juntarIndice(novo, velho) {
  const alvo = (l) => l.match(/\]\(([^)]+)\)/)?.[1] ?? l.trim(), tem = new Set(novo.split('\n').map(alvo));
  const mais = velho.split('\n').filter((l) => l.trim() && !tem.has(alvo(l)));
  return novo.trimEnd() + '\n' + (mais.length ? mais.join('\n') + '\n' : '');
}
async function levar() {
  const DATAS = path.join(PASTA_MEMORIAS, '.datas.json'), datas = lerJson(DATAS, {}), presas = [], onde = simples(COMPUTADOR); let n = 0, antigas = 0;
  for (const { de, chave, notas } of await destinos()) for (const nota of notas) {
    const f = path.join(de, nota), texto = readFileSync(f, 'utf8'), quando = statSync(f).mtimeMs, id = chave + '/' + nota, para = path.join(PASTA_MEMORIAS, id);
    if (temSegredo(texto)) { presas.push(f); continue; }
    mkdirSync(path.dirname(para), { recursive: true, mode: 0o700 });
    if (existsSync(para)) {
      const la = readFileSync(para, 'utf8'); if (la === texto) continue;
      const nova = quando > (datas[id] ?? 0);
      if (nota === 'MEMORY.md') { writeFileSync(para, nova ? juntarIndice(texto, la) : juntarIndice(la, texto)); if (nova) datas[id] = quando; n++; continue; }
      const guarda = path.join(PASTA_MEMORIAS, 'antigas', chave, `${path.basename(nota, '.md')}--${onde}-${++antigas}.md`); mkdirSync(path.dirname(guarda), { recursive: true });
      writeFileSync(guarda, nova ? la : texto); if (!nova) continue;
    }
    writeFileSync(para, texto); datas[id] = quando; n++;
  }
  writeFileSync(DATAS, JSON.stringify(datas, null, 1) + '\n');
  console.log(`ok       ${n} memórias copiadas, ${antigas} versões mais antigas em antigas/`);
  for (const p of presas) console.log('Atenção: parece ter senha escrita e não foi copiada: ' + p.replace(CASA, '~'));
}
if (process.argv[2] === 'ver') for (const { de, chave, notas } of (await destinos()).sort((a, b) => a.chave.localeCompare(b.chave))) console.log(chave.padEnd(34), String(notas.length).padStart(3), path.basename(path.dirname(de)));
else if (process.argv[2] === 'ligar') {
  const m = new Memorias(PASTA_MEMORIAS, new Pareamento(PASTA_MEMORIAS, new ParDoQuadro(PASTA_MEMORIAS))), git = (...a) => execFileSync('git', a, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
  if (!m.ligada && !REMOTO) { console.error('Falta o endereço do seu repositório de memórias. Crie um repositório PRIVADO no GitHub e ponha em ~/.config/fay/enderecos.json: { "memorias": "https://github.com/voce/memorias.git" }'); process.exit(1); }
  if (!m.ligada) { mkdirSync(path.dirname(PASTA_MEMORIAS), { recursive: true }); git('clone', '--quiet', REMOTO, PASTA_MEMORIAS); }
  // Dentro do .git: vale para este computador e não viaja.
  const marca = path.join(PASTA_MEMORIAS, '.git/fay-levou');
  if (!existsSync(marca)) {
    await levar();
    git('-C', PASTA_MEMORIAS, 'add', '.datas.json');
    writeFileSync(marca, new Date().toISOString() + '\n');
  }
  const p = await m.sincronizar();
  if (p) { console.log('Atenção: ' + p); process.exitCode = 1; } else console.log('ok       memória, gosto, humor e quadro em dia');
} else { console.error('Use: node tools/memorias.mjs ver | ligar'); process.exitCode = 2; }
