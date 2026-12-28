// O celular só se publica do que está no GitHub: `wrangler deploy` leva a pasta como está, com o que outra sessão deixou pela metade
// (vistoria de 24/12/2026). Roda antes de tudo em `ponto`, npm run deploy. Só lê; sai com 1 e o motivo.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Não vai no que se publica: mexer num documento não trava a publicação. */
const FORA = /^docs\/|\.md$/;
export function motivo(pasta) {
  const git = (...a) => execFileSync('git', ['-C', pasta, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const mexidos = git('status', '--porcelain', '-z', '--no-renames', '--untracked-files=all').split('\0').filter(Boolean).map((l) => l.slice(3)).filter((f) => !FORA.test(f));
  if (mexidos.length) return `há ${mexidos.length === 1 ? 'arquivo' : mexidos.length + ' arquivos'} fora do último commit: ${mexidos.slice(0, 5).join(', ')}${mexidos.length > 5 ? '...' : ''}`;
  try { git('fetch', '-q', 'origin', 'main'); } catch { return 'não consegui falar com o GitHub para comparar'; }
  const [aqui, la] = [git('rev-parse', 'HEAD').trim(), git('rev-parse', 'FETCH_HEAD').trim()];
  return aqui === la ? '' : `o commit daqui (${aqui.slice(0, 7)}) não é o da main no GitHub (${la.slice(0, 7)})`;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const m = motivo(fileURLToPath(new URL('..', import.meta.url)));
  if (m) { console.error('Não publico: ' + m + '.'); process.exit(1); }
  console.log('ok     a pasta é igual à main do GitHub');
}
