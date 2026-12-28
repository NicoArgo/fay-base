// Com que código a janela e o núcleo estão rodando, e se já há outro mais novo (dono, 24/12/2026: a FAY aberta era a da véspera, e nada dizia).
// A versão é uma impressão do conteúdo, e não a data: o commit que só guarda o que já está rodando não é novidade, e o que veio do outro computador é.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CODIGO = process.env.FAY_CODIGO || fileURLToPath(new URL('..', import.meta.url));
export const PARTES = { janela: ['web', 'app'], nucleo: ['nucleo', 'voz'] };
const git = (raiz, args, entrada) => new Promise((ok, nao) => { const p = execFile('git', ['-C', raiz, ...args], { maxBuffer: 16e6, timeout: 10000 }, (e, s) => (e ? nao(e) : ok(s))); p.stdin.on('error', () => {}); p.stdin.end(entrada ?? ''); });
const resumo = (pares) => createHash('sha1').update(pares.map(([p, h]) => h + ' ' + p).sort().join('\n')).digest('hex');
const guardada = async (raiz, partes) => resumo((await git(raiz, ['ls-tree', '-r', '-z', 'HEAD', '--', ...partes])).split('\0').filter(Boolean).map((l) => { const [a, p] = l.split('\t'); return [p, a.split(' ')[2]]; }));
async function naPasta(raiz, partes) {
  const l = [...new Set((await git(raiz, ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...partes])).split('\0').filter(Boolean))].filter((p) => existsSync(path.join(raiz, p)));
  const h = (await git(raiz, ['hash-object', '--stdin-paths'], l.join('\n') + '\n')).trim().split('\n'); return resumo(l.map((p, i) => [p, h[i]]));
}
/** O que se guarda ao construir a janela e ao subir o núcleo. `cabeca`: o último commit; `feito`: o que rodou mesmo, com o que ainda não tinha commit.
    Sem Git, null: não se sabe, e não se avisa. */
export async function marcar(parte, raiz = CODIGO) {
  try {
    const [cabeca, feito, c] = await Promise.all([guardada(raiz, PARTES[parte]), naPasta(raiz, PARTES[parte]), git(raiz, ['log', '-1', '--format=%H %ct'])]), [commit, ct] = c.trim().split(' ');
    return { cabeca, feito, commit, quando: Number(ct) * 1000 };
  } catch { return null; }
}
/** O código do núcleo como está no disco, sem Git e na hora: o processo do celular usa quase todo ele, e olhar só quatro arquivos
    deixava de fora a trava que impede abrir shell de longe (vistoria de 25/12/2026). */
export function impressaoDoNucleo(raiz = CODIGO) {
  const dir = path.join(raiz, 'nucleo'), h = createHash('sha1');
  for (const n of readdirSync(dir).filter((x) => /\.(mjs|py)$/.test(x)).sort()) h.update(n + '\0').update(readFileSync(path.join(dir, n)));
  return h.digest('hex');
}
/** As peças instaladas são as que o projeto pede? Compara com a lista que o próprio npm deixa. */
export function pecasEmDia(raiz = CODIGO) {
  const ler = (p) => { try { return JSON.parse(readFileSync(path.join(raiz, p), 'utf8')).packages; } catch { return null; } }, pede = ler('package-lock.json'), tem = ler('node_modules/.package-lock.json');
  if (!pede) return true;
  if (!tem) return false;
  return Object.entries(pede).every(([k, v]) => !k || (tem[k] ? tem[k].version === v.version && tem[k].integrity === v.integrity : !!(v.optional || v.devOptional || v.peer))) && Object.keys(tem).every((k) => pede[k]);
}
/** `rodando`: as marcas da janela e do núcleo. A que falta (undefined) é de antes deste aviso, e portanto antiga; null é não saber. */
export async function situacao(rodando, raiz = CODIGO) {
  const r = { nova: false, janela: false, nucleo: false, mudou: [], instalar: false };
  try {
    const faixas = [];
    for (const p of ['janela', 'nucleo']) {
      const m = rodando[p]; if (m === null) continue;
      const atual = await guardada(raiz, PARTES[p]); r[p] = !m || (atual !== m.cabeca && atual !== m.feito);
      if (r[p] && m) faixas.push([m.commit, PARTES[p]]);
    }
    r.nova = r.janela || r.nucleo; if (!r.nova) return r;
    // Commit que não existe mais (histórico refeito) só deixa a lista vazia.
    const linhas = await Promise.all(faixas.map(([c, partes]) => git(raiz, ['log', '-n', '30', '--format=%ct %s', `${c}..HEAD`, '--', ...partes]).catch(() => '')));
    r.mudou = [...new Set(linhas.join('\n').split('\n').filter(Boolean))].sort((a, b) => parseInt(b) - parseInt(a)).slice(0, 8).map((l) => l.replace(/^\d+ /, ''));
    r.instalar = !pecasEmDia(raiz);
  } catch { /* sem Git não há o que dizer */ }
  return r;
}
// `node nucleo/versao.mjs pecas`: o instalador pergunta se precisa refazer o node_modules.
if (process.argv[1] && process.argv[2] === 'pecas' && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(pecasEmDia() ? 0 : 1);
