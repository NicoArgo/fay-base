// Onde a FAY guarda cada coisa. FAY_DIR junta tudo numa pasta só: é o que os testes usam para não tocar no uso real.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CASA = os.homedir();
const dir = process.env.FAY_DIR;
export const PASTA_CONFIG = dir || path.join(process.env.XDG_CONFIG_HOME || path.join(CASA, '.config'), 'fay');
export const PASTA_VIVA = dir || path.join(process.env.XDG_RUNTIME_DIR || path.join(CASA, '.cache'), 'fay');
export const SOQUETE = path.join(PASTA_VIVA, 'nucleo.sock');
export const SOQUETE_GANCHOS = path.join(PASTA_VIVA, 'ganchos.sock');
export const SOQUETE_MCP = path.join(PASTA_VIVA, 'mcp.sock');
export const SOQUETE_CELULAR = path.join(PASTA_VIVA, 'celular.sock');
export const REGISTRO = path.join(PASTA_CONFIG, 'nucleo.log');
export const PASTA_CLAUDE = process.env.CLAUDE_CONFIG_DIR || path.join(CASA, '.claude');

export function criarPastas() {
  // 0700: quem alcança o soquete digita nos seus terminais.
  for (const p of [PASTA_CONFIG, PASTA_VIVA]) mkdirSync(p, { recursive: true, mode: 0o700 });
}
/** Os que existem e não se deixaram ler. Ilegível era lido como vazio, e a gravação seguinte apagava o resto: 50 cartões viraram 1
    (vistoria de 24/12/2026). Só ao gravar se guarda o velho ao lado, porque também se lê arquivo que não é da FAY. */
const ilegiveis = new Set(), porDizer = []; let dizer = null;
/** Diz ao dono, uma vez por arquivo, inclusive os achados antes de haver a quem dizer. */
export function aoAcharIlegivel(f) { dizer = f; for (const n of porDizer.splice(0)) f(n); }
export function lerJson(arquivo, padrao) {
  try { const v = JSON.parse(readFileSync(arquivo, 'utf8')); ilegiveis.delete(arquivo); return v; } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR' || ilegiveis.has(arquivo)) return padrao;
    ilegiveis.add(arquivo); const nome = path.relative(PASTA_CONFIG, arquivo);
    if (!nome.startsWith('..')) { if (dizer) dizer(nome); else porDizer.push(nome); }
    return padrao;
  }
}
/** Grava ao lado e troca: queda de luz no meio não deixa arquivo pela metade. */
export function gravarJson(arquivo, valor) {
  if (ilegiveis.has(arquivo)) { try { renameSync(arquivo, `${arquivo}.ilegivel-${new Date().toISOString().slice(0, 19).replaceAll(':', '')}`); } catch (e) { if (e.code !== 'ENOENT') throw e; } ilegiveis.delete(arquivo); }
  writeFileSync(arquivo + '.tmp', JSON.stringify(valor, null, 2), { mode: 0o600 });
  renameSync(arquivo + '.tmp', arquivo);
}
const SEM_HERANCA = fileURLToPath(new URL('./sem_heranca.py', import.meta.url));
/** O programa e os argumentos que o abrem sem os terminais e soquetes do núcleo (o porquê está em sem_heranca.py). */
export const semHeranca = (programa, args = []) => ['/usr/bin/python3', ['-I', '-S', SEM_HERANCA, programa, ...args]];
/** Aberta de dentro de uma sessão do Claude, a FAY passaria as marcas dela adiante, e a nova se acharia aninhada. */
export function ambienteLimpo(env) {
  const e = { ...env, TERM: 'xterm-256color', COLORTERM: 'truecolor' };
  if (e.CLAUDECODE) for (const k of Object.keys(e)) if (k === 'CLAUDECODE' || k.startsWith('CLAUDE_CODE_')) delete e[k];
  delete e.ELECTRON_RUN_AS_NODE;
  return e;
}
