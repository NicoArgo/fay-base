// O convidado: outra pessoa, num celular dela, presa a uma cópia de um projeto. O Claude dela roda com a conta dela, dentro de uma caixa
// (bubblewrap) que só enxerga essa cópia. Esconder os outros projetos na tela não bastaria: quem pede a um agente alcança o que ele alcança.
//
// O que a caixa não tem, e por quê:
// - a pasta pessoal do dono, as chaves e as memórias: nada disso é montado;
// - a rede daqui: com ela, a tela do dono atendia pelo soquete abstrato do X (medido em 23/12/2026), e dava para digitar nas janelas dele.
//   Só sai, pelo soquete `rede.sock`, para os endereços de `SAIDAS`;
// - os soquetes da FAY: cada terminal ganha os dele, que só falam em nome dele.
// O que vem de lá de dentro é texto de estranho. Nada roda Git nem abre programa nessa pasta depois de criada (um `.git/config` de lá mandaria
// no computador), e arquivo de lá só se lê por `lerDeDentro`, que não segue atalho para fora.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, readlinkSync, realpathSync, rmSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { CASA, PASTA_VIVA, ambienteLimpo, gravarJson, lerJson, semHeranca } from './caminhos.mjs';
import { limparTexto } from './recados.mjs';

const rodar = promisify(execFile);
export const PASTA_CONVIDADOS = process.env.FAY_DIR ? path.join(process.env.FAY_DIR, 'convidados') : path.join(process.env.XDG_DATA_HOME || path.join(CASA, '.local/share'), 'fay/convidados');
export const TIPO = 'convidado', MAX_TERMINAIS = 2;
const REDE = fileURLToPath(new URL('./caixa_rede.py', import.meta.url)), PONTE = fileURLToPath(new URL('./ponte_mcp.py', import.meta.url));
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// ---------- quem é ----------
const simples = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
export const idValido = (id) => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,60}$/.test(id);
const raizDe = (id) => { if (!idValido(id)) throw new Error('Convidado desconhecido.'); return path.join(PASTA_CONVIDADOS, id); };
/** { id, nome, projeto, cor, copia, ramo } */
export function fichaDoConvidado(id) { const f = lerJson(path.join(raizDe(id), 'ficha.json'), null); if (!f) throw new Error('Esse convite não vale mais.'); return f; }
export const recebidosDe = (id) => path.join(raizDe(id), 'recebidos');
/** Como o caminho se chama lá dentro. */
export const RECEBIDOS_LA = '/trabalho/recebidos';
const casaDe = (id) => path.join(raizDe(id), 'casa');
export const entrou = (id) => { try { return lstatSync(path.join(casaDe(id), '.claude/.credentials.json')).size > 2; } catch { return false; } };

// ---------- quanto ele pode ocupar, e como sai ----------
/** O que a cópia pode crescer, em KB. O sistema não tem cota por pasta: o núcleo mede de minuto em minuto, e dentro desse minuto dá para passar. */
const TETO_KB = Number(process.env.FAY_TETO_CONVIDADO) || 5e6;
const medirKb = async (raiz) => parseInt((await rodar('du', ['-sk', raiz], { timeout: 60000 }).catch((e) => e)).stdout, 10) || 0; // arquivo que some no meio dá erro, e a soma vem assim mesmo
export async function passouDoTeto(id) { const f = fichaDoConvidado(id); return (await medirKb(raizDe(id))) > (f.kb ?? 0) + TETO_KB; }
export const SEM_ESPACO = 'O espaço deste convite acabou. Quem convidou precisa abrir lugar.';
/** Desligado, a conta dele sai daqui. A casa é dele: `.claude` pode ser um atalho para a pasta do dono, e então só o atalho sai. */
export function apagarEntrada(id) {
  try {
    const p = path.join(realpathSync(casaDe(id)), '.claude');
    if (lstatSync(p).isDirectory()) rmSync(path.join(p, '.credentials.json'), { recursive: true, force: true }); else rmSync(p, { force: true });
  } catch (e) { if (e.code !== 'ENOENT') throw e; }
}
export async function listarConvidados() {
  let l = []; try { l = readdirSync(PASTA_CONVIDADOS).filter(idValido); } catch { return []; }
  return Promise.all(l.flatMap((id) => { try { const f = fichaDoConvidado(id); return [medirKb(raizDe(id)).then((kb) => ({ id, nome: f.nome, projeto: f.projeto, criado: f.criado, kb }))]; } catch { return []; } }));
}
/** A cópia, as conversas e a conta. O que ele fez e ninguém trouxe vai junto: quem chama já avisou. */
export async function apagarConvidado(id) { fichaDoConvidado(id); await rm(raizDe(id), { recursive: true, force: true, maxRetries: 3 }); }

/** A cópia do projeto, num ramo dele. `--no-hardlinks`: sem isso os objetos do Git seriam os mesmos arquivos do dono. */
export async function prepararConvidado({ nome, projeto }) {
  nome = String(nome ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!simples(nome)) throw new Error('Diga o nome de quem você vai convidar.');
  if (!existsSync(path.join(projeto.pasta, '.git'))) throw new Error('Só dá para convidar para um projeto com Git: o trabalho da pessoa volta num ramo.');
  if (!existsSync('/usr/bin/bwrap')) throw new Error('Falta o isolamento neste computador. Rode: pkexec apt install -y bubblewrap');
  const base = path.basename(projeto.pasta), id = `${simples(nome)}-${simples(base) || 'projeto'}`, raiz = raizDe(id), copia = path.join(raiz, 'projeto', base), ramo = simples(nome);
  if (existsSync(path.join(raiz, 'ficha.json'))) { const f = fichaDoConvidado(id); if (f.de !== projeto.pasta) throw new Error('Já há um convite com esse nome para outra pasta. Use outro nome.'); return f; }
  // Convite que caiu no meio não deixa cópia pela metade: só vale depois da ficha, que é a última a ser escrita.
  rmSync(raiz, { recursive: true, force: true });
  for (const p of ['casa', 'recebidos', 'projeto']) mkdirSync(path.join(raiz, p), { recursive: true, mode: 0o700 });
  const env = ambienteLimpo(process.env), git = (...a) => rodar('git', a, { env, timeout: 120000 });
  // Só o estado de agora: um clone comum leva todos os ramos e o histórico, inclusive segredo que já saiu do projeto (vistoria de
  // 24/12/2026). O endereço file:// é o que faz o Git obedecer ao `depth` numa pasta daqui.
  await git('clone', '-q', '--depth', '1', '--single-branch', '--no-tags', pathToFileURL(projeto.pasta).href, copia);
  await git('-C', copia, 'remote', 'remove', 'origin');
  await git('-C', copia, 'switch', '-q', '-C', ramo);
  await git('-C', copia, 'config', 'user.name', nome); await git('-C', copia, 'config', 'user.email', `${id}@convidado.invalid`);
  // Lá dentro não se baixa o Electron: o que já está instalado vai junto.
  if (existsSync(path.join(projeto.pasta, 'node_modules'))) await rodar('cp', ['-a', '--reflink=auto', path.join(projeto.pasta, 'node_modules'), copia], { timeout: 120000 });
  rmSync(path.join(copia, 'node_modules/.cache'), { recursive: true, force: true }); // as ferramentas guardam ali o e-mail e o número da conta do dono
  // Só as perguntas de cor e de boas-vindas. "Confia nesta pasta?" continua sendo do dono, na tela.
  gravarJson(path.join(raiz, 'casa/.claude.json'), { hasCompletedOnboarding: true, theme: 'dark' });
  const f = { id, nome, projeto: projeto.nome, cor: projeto.cor, de: projeto.pasta, copia, ramo, criado: Date.now(), kb: await medirKb(raiz) };
  gravarJson(path.join(raiz, 'ficha.json'), f);
  return f;
}

// ---------- ler o que é dele ----------
/** O arquivo aberto tem de morar mesmo em `raiz`: conferido depois de aberto, para um atalho trocado no meio não enganar. */
export function lerDeDentro(raiz, relativo, { max = 25e6, doFim = false } = {}) {
  const real = realpathSync(raiz), fd = openSync(path.resolve(real, '.' + path.posix.normalize('/' + relativo)), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const st = fstatSync(fd); if (!readlinkSync('/proc/self/fd/' + fd).startsWith(real + path.sep) || !st.isFile()) throw new Error('Esse arquivo não é do projeto.');
    if (st.size > max && !doFim) throw new Error('O arquivo é grande demais.');
    const n = Math.min(max, st.size), b = Buffer.alloc(n); return b.subarray(0, readSync(fd, b, 0, n, st.size - n));
  } finally { closeSync(fd); }
}
const la = (f) => `/trabalho/${path.basename(f.copia)}`;
/** As linhas do fim da conversa dele, que moram na casa dele. */
export function linhasDoConvidado(d) {
  if (!UUID.test(d.conversa ?? '')) return [];
  try {
    return lerDeDentro(casaDe(d.convidado), `.claude/projects/${la(fichaDoConvidado(d.convidado)).replace(/[^a-zA-Z0-9]/g, '-')}/${d.conversa}.jsonl`, { max: 1024 * 1024, doFim: true })
      .toString('utf8').split('\n').flatMap((l) => { try { const x = JSON.parse(l); return x && typeof x === 'object' ? [x] : []; } catch { return []; } });
  } catch { return []; }
}
/** Um arquivo do projeto dele, pelo nome que ele tem lá dentro. */
export function imagemDeDentro(id, caminho) {
  const f = fichaDoConvidado(id), dentro = path.posix.resolve(la(f), String(caminho ?? ''));
  if (!dentro.startsWith(la(f) + '/')) throw new Error('Salve a imagem dentro da pasta do projeto e publique de lá.');
  try { return lerDeDentro(f.copia, dentro.slice(la(f).length)).toString('base64'); } catch (e) { throw new Error(e.code ? 'Não achei a imagem: ' + dentro : e.message); }
}

// ---------- a caixa ----------
function acharPrograma(nome) {
  if (path.isAbsolute(nome)) return realpathSync(nome);
  for (const p of [...(process.env.PATH ?? '').split(':'), path.join(CASA, '.local/bin')]) { const a = path.join(p, nome); if (p && existsSync(a)) return realpathSync(a); }
  throw new Error(`Não achei o programa ${nome} neste computador.`);
}
const DO_SISTEMA = ['ssl', 'ca-certificates', 'passwd', 'group', 'nsswitch.conf', 'ld.so.cache', 'ld.so.conf', 'ld.so.conf.d', 'alternatives', 'localtime', 'fonts'];
/** Com teto de memória e de processos, para um laço dele não travar o computador. É o systemd do usuário quem segura; onde ele não atende, vai sem.
    As variáveis que ele pede saem antes do bwrap. */
export function comTeto() {
  if (teto) return teto;
  comTeto.pasta = '/run/user/' + process.getuid();
  const a = ['/usr/bin/systemd-run', '--user', '--scope', '--quiet', '--collect', '-p', 'MemoryMax=4G', '-p', 'MemorySwapMax=512M', '-p', 'TasksMax=400', '--', '/usr/bin/env', '-u', 'XDG_RUNTIME_DIR'];
  try { execFileSync(a[0], [...a.slice(1), 'true'], { timeout: 5000, stdio: 'ignore', env: { PATH: '/usr/bin:/bin', XDG_RUNTIME_DIR: comTeto.pasta } }); teto = [...a, '/usr/bin/bwrap']; }
  catch (e) { console.log(new Date().toISOString(), 'convidado sem teto de memória:', e.message); teto = ['/usr/bin/bwrap']; }
  return teto;
}
let teto = null;
/** Os argumentos do bwrap. `viva`: a pasta dos soquetes deste terminal. */
export function caixa(id, viva, programa) {
  const f = fichaDoConvidado(id), raiz = raizDe(id), a = ['--unshare-all', '--die-with-parent', '--clearenv'];
  let node = null; try { node = acharPrograma('node'); } catch { /* sem Node ele ainda lê e escreve */ }
  const prefixo = node && !node.startsWith('/usr/') ? path.dirname(path.dirname(node)) : null, doNode = prefixo && /^node/.test(path.basename(prefixo)) ? prefixo : null;
  const env = { HOME: '/home/convidado', USER: 'convidado', PATH: `/opt/fay:${doNode ? '/opt/node/bin:' : ''}/usr/bin:/bin`, TERM: 'xterm-256color', COLORTERM: 'truecolor', LANG: process.env.LANG || 'C.UTF-8',
    HTTPS_PROXY: 'http://127.0.0.1:3128', HTTP_PROXY: 'http://127.0.0.1:3128', NO_PROXY: 'localhost,127.0.0.1', DISABLE_AUTOUPDATER: '1' };
  for (const [k, v] of Object.entries(env)) a.push('--setenv', k, v);
  a.push('--ro-bind', '/usr', '/usr'); for (const p of ['bin', 'sbin', 'lib', 'lib64']) a.push('--symlink', 'usr/' + p, '/' + p);
  for (const p of DO_SISTEMA) a.push('--ro-bind-try', '/etc/' + p, '/etc/' + p);
  a.push('--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--bind', path.join(raiz, 'casa'), '/home/convidado', '--bind', f.copia, la(f), '--ro-bind', path.join(raiz, 'recebidos'), RECEBIDOS_LA,
    '--ro-bind', viva, '/run/fay', '--ro-bind', acharPrograma(programa), '/opt/fay/claude', '--ro-bind', REDE, '/opt/fay/rede.py', '--ro-bind', PONTE, '/opt/fay/ponte.py');
  if (doNode) a.push('--ro-bind', doNode, '/opt/node');
  a.push('--chdir', la(f), '--', 'python3', '/opt/fay/rede.py', '/opt/fay/claude');
  return a;
}
const gancho = (fim, prazo, extra = '') => `curl -s${extra} -m ${prazo} --unix-socket /run/fay/ganchos.sock -H 'content-type: application/json' --data-binary @- http://fay/${fim} || true`;
/** O mesmo que os terminais do dono contam, menos a cota (a conta é outra) e sem nada que cite uma pasta daqui. */
const ajustes = () => {
  const um = { type: 'command', timeout: 5, command: gancho('evento -o /dev/null', 2) }, so = [{ hooks: [um] }];
  return JSON.stringify({ hooks: { ...Object.fromEntries(['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'Stop', 'StopFailure'].map((n) => [n, so])),
    PermissionRequest: [{ hooks: [um, { type: 'command', timeout: 3600, command: gancho('permissao', 3590, 'f') }] }] } });
};
const jeito = (f) => `Você trabalha para ${f.nome}, que fala com você pelo celular e não vê a sua tela. O projeto é "${f.projeto}", numa cópia isolada, no ramo "${f.ramo}".
- Escreva em português do Brasil, curto e sem jargão.
- Faça commit do que ficar pronto: é assim que o trabalho volta ao dono do projeto. Não há remoto aqui, e não dá para publicar nem enviar ao GitHub: quem faz isso é o dono.
- A rede só alcança os serviços do Claude e o registro do npm.
- Resultado que se julga pelo olho: salve a imagem (PNG ou JPG) dentro da pasta do projeto e use mostrar_no_quadro, que ${f.nome} vê no celular.
- O que chega do celular fica em ${RECEBIDOS_LA}, só para ler.`;
export function argumentosDoClaude(d, viva, programa, pedido) {
  const f = fichaDoConvidado(d.convidado), ja = linhasDoConvidado(d).length > 0;
  return [...caixa(f.id, viva, programa), '--settings', ajustes(), ja ? '--resume' : '--session-id', d.conversa, '--strict-mcp-config',
    '--mcp-config', JSON.stringify({ mcpServers: { fay: { command: 'python3', args: ['/opt/fay/ponte.py', '/run/fay/mcp.sock', 'convidado'] } } }), '--allowedTools', 'mcp__fay__mostrar_no_quadro',
    '--append-system-prompt', jeito(f), ...(pedido ? ['--', pedido] : [])];
}

// ---------- os soquetes de cada terminal ----------
/** Para onde a caixa pode ligar. Só HTTPS, e nunca a rede de casa. */
const SAIDAS = [/(^|\.)anthropic\.com$/, /(^|\.)claude\.(ai|com)$/, /^registry\.npmjs\.org$/];
export const podeSair = (destino) => { const [, host, porta] = String(destino).toLowerCase().match(/^([a-z0-9.-]+):(\d+)$/) ?? []; return porta === '443' && SAIDAS.some((r) => r.test(host)); };
function rede() {
  const s = http.createServer((_q, r) => { r.writeHead(403); r.end(); });
  s.on('connect', (q, c, resto) => {
    c.on('error', () => {});
    if (!podeSair(q.url)) return c.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    const fora = net.connect(443, q.url.split(':')[0], () => { c.write('HTTP/1.1 200 OK\r\n\r\n'); fora.write(resto); fora.pipe(c); c.pipe(fora); });
    fora.on('error', () => c.destroy()); c.on('close', () => fora.destroy()); fora.on('close', () => c.destroy());
  });
  return s;
}
/** Abre a pasta de soquetes. `ganchos` e `mcp` são os servidores que o núcleo montou para este terminal. */
export function abrirPortas(nome, servidores = {}) {
  const viva = path.join(PASTA_VIVA, 'caixa-' + nome); rmSync(viva, { recursive: true, force: true }); mkdirSync(viva, { mode: 0o700 });
  const todos = { rede: rede(), ...servidores };
  for (const [k, s] of Object.entries(todos)) { s.on('error', (e) => console.log(new Date().toISOString(), 'caixa', k, e.message)); s.listen(path.join(viva, k + '.sock')); }
  return { viva, fechar: () => { for (const s of Object.values(todos)) { s.closeAllConnections?.(); s.close(); } rmSync(viva, { recursive: true, force: true }); } };
}

// ---------- entrar na conta dele ----------
const entrando = new Map();
/** O login oficial do Claude, dentro da caixa. Daqui só passam o endereço que ele abre e o código que ele cola; a credencial fica na casa dele. */
export function entrar(id, programa) {
  cancelarEntrada(id);
  const portas = abrirPortas('entrar-' + id), p = spawn(...semHeranca('/usr/bin/bwrap', [...caixa(id, portas.viva, programa), 'auth', 'login', '--claudeai']), { stdio: ['pipe', 'pipe', 'pipe'], env: { PATH: '/usr/bin:/bin' } });
  const x = { p, saida: '', acabou: null }; entrando.set(id, x);
  const relogio = setTimeout(() => p.kill('SIGKILL'), 10 * 60000); relogio.unref();
  x.acabou = new Promise((ok) => { const fim = () => { clearTimeout(relogio); portas.fechar(); if (entrando.get(id) === x) entrando.delete(id); ok(); }; p.on('error', fim); p.on('close', fim); });
  p.stdin.on('error', () => {});
  return new Promise((ok, nao) => {
    const prazo = setTimeout(() => { p.kill('SIGKILL'); nao(new Error('O Claude demorou para dar o endereço de entrada. Tente de novo.')); }, 30000);
    const ler = (b) => { x.saida = (x.saida + b).slice(-8000); const u = x.saida.match(/https:\/\/(?:[\w-]+\.)*claude\.(?:ai|com)\/\S*oauth\S*(?=\s)/)?.[0]; if (u) { clearTimeout(prazo); ok({ endereco: u }); } };
    p.stdout.on('data', ler); p.stderr.on('data', ler);
    x.acabou.then(() => { clearTimeout(prazo); nao(new Error('O Claude não abriu a entrada. Tente de novo.')); });
  });
}
export async function codigoDeEntrada(id, codigo) {
  const x = entrando.get(id); if (!x) throw new Error('A entrada venceu. Comece de novo.');
  codigo = limparTexto(codigo); if (!/^[\w#.~=-]{6,2000}$/.test(codigo)) throw new Error('Cole o código inteiro que o Claude mostrou.');
  x.p.stdin.write(codigo + '\n');
  const cedo = setTimeout(() => x.p.kill('SIGKILL'), 45000); await x.acabou; clearTimeout(cedo);
  if (!entrou(id)) throw new Error('O Claude não aceitou esse código. Comece de novo para receber outro.');
}
export function cancelarEntrada(id) { entrando.get(id)?.p.kill('SIGKILL'); entrando.delete(id); }
