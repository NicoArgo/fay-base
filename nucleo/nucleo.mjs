// O núcleo: segura os terminais. Roda solto da janela, então fechar a FAY não derruba nenhuma sessão.
// Fala por soquete Unix em pasta 0700, sem porta de rede.
import { execFile, spawn } from 'node:child_process';
import { Partes } from './partes.mjs';
import { Disco } from './disco.mjs';
import { Imagens } from './imagens.mjs';
import { Vozes } from './vozes.mjs';
import { Processos } from './processos.mjs';
import { linhaDeEstado, Uso, maquina } from './uso.mjs';
import { Agentes } from './subagentes.mjs';
import { SUBAGENTES, ficha, fichas } from './agentes.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, openSync, closeSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASA, PASTA_CLAUDE, PASTA_CONFIG, PASTA_VIVA, REGISTRO, SOQUETE, SOQUETE_CELULAR, SOQUETE_GANCHOS, SOQUETE_MCP, ambienteLimpo, aoAcharIlegivel, criarPastas, gravarJson, lerJson, semHeranca } from './caminhos.mjs';
import { Conversa } from './conversa.mjs';
import { Aprendiz, apagarLicao, corrigirLicao, guardarDaSala, ligarAprendiz, resumoDoPerfil } from './aprendiz.mjs';
import { Covil, jeitoDe } from './covil.mjs';
import { copiar, copias } from './copia.mjs';
import { montar, parecer } from './parceria.mjs';
import { existeConversa, listarConversas } from './conversas.mjs';
import { fotografar, repassar } from './espelho.mjs';
import { decisao, pedidoDePermissao } from './permissao.mjs';
import { aplicarGancho, conferirParado, estadoPuro } from './estado.mjs';
import { PASTA_GRAVACOES, concluir, descartar, faxina, nova, processar } from './gravacao.mjs';
import { ARQUIVO as INDICE, abrirBanco, buscar as buscarNo, estragado } from './indice.mjs';
import { TEMPERO, ehDora, paraFalar, personaDe } from './fala.mjs';
import { conectar } from './cliente.mjs';
import { DA_JANELA, emUso } from './em_uso.mjs';
import { marcar } from './versao.mjs';
import { FALADO, SOBRE_FALADO, semMarcas } from './marcas.mjs';
import { enviarLinha, lerLinhas } from './linhas.mjs';
import { FERRAMENTAS, atender, MOMENTO, JEITO } from './mcp.mjs';
import { CORES, Projetos } from './projetos.mjs';
import { MAX_TERMINAIS, TIPO as CONVIDADO, SEM_ESPACO, abrirPortas, apagarConvidado, apagarEntrada, cancelarEntrada, codigoDeEntrada, entrar, entrou, fichaDoConvidado, imagemDeDentro, listarConvidados, passouDoTeto, prepararConvidado } from './convidado.mjs';
import { apagarMomento, momentos, resumoDoHumor } from './momentos.mjs';
import { PASTA_QUADRO, Quadro, lerGosto, tipoDaImagem } from './quadro.mjs';
import { empacotar } from './pagina.mjs';
import { PaginasGuardadas, arquivoDaPagina } from './paginas_guardadas.mjs';
import { COMPUTADOR, Memorias, PASTA_MEMORIAS, classificar, enviar, puxar } from './sincronia.mjs';
import { Pareamento } from './pareamento.mjs';
import { ParDoQuadro } from './par_do_quadro.mjs';
import { guardarOuvida } from './ouvidas.mjs';
import { PROPRIA, Voz, abrirFala, abrirOuvido, dizerLeve, dizerPropria, notarFalta, semLugar, temLeve } from './voz.mjs';
import { Treino } from './treino.mjs';
import { Juizo } from './juizo.mjs';
import { acrescentar as acrescentarCultura, ajustar as ajustarCultura, apagarCultura, aprovar as aprovarCultura, corrigir as corrigirCultura, publico as culturaPublica, resumoDaCultura } from './cultura.mjs';
import { ID as TERMUX, Vigia } from './termux.mjs';
import { Passos, trechosPorTipo } from './pordentro.mjs';
import { lerJeito } from './jeito.mjs';
import { MAC } from './sistema.mjs';
import { dono, mudarDono } from './dono.mjs';
import { criarVistos, mexeuNoCampo, LIVRE, comoColar, emCurso, ficouNoCampo, haRascunho, limparTexto, podeEntregar } from './recados.mjs';

const require = createRequire(import.meta.url);
const pty = require('node-pty');
const { Terminal } = require('@xterm/headless');
const { SerializeAddon } = require('@xterm/addon-serialize');
const VERSAO = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
/** O código com que ele subiu: a janela compara com o de agora e avisa quando ficou para trás. */
const codigo = marcar('nucleo');
const CLAUDE = process.env.FAY_CLAUDE || 'claude';
const ARQUIVO = path.join(PASTA_CONFIG, 'terminais.json'), PREFERENCIAS = path.join(PASTA_CONFIG, 'preferencias.json');
const HISTORICO = 5000;
const VISTOS = path.join(PASTA_CONFIG, 'recados-vistos.json'), recadosVistos = criarVistos([lerJson(VISTOS, [])].flat());

const aviso = (...a) => console.log(new Date().toISOString(), ...a);
process.on('uncaughtException', (e) => aviso('ERRO', e.stack));
process.on('unhandledRejection', (e) => aviso('ERRO', e?.stack || e));

criarPastas();
/** Um núcleo por vez, decidido antes de ler o estado: dois subindo no mesmo instante passavam os dois pela conferência do soquete, e um gravava
    por cima do outro. O nome é do kernel e some com o processo, sem trava velha para limpar; ninguém fala por ele, só o ocupa. */
const atende = () => new Promise((ok) => { const s = net.connect(SOQUETE); s.on('connect', () => { s.destroy(); ok(true); }); s.on('error', () => ok(false)); });
// O Mac não tem nome sem arquivo: lá a trava é um soquete na pasta viva, e o que sobrou de um núcleo morto ninguém atende.
const trava = net.createServer((s) => s.destroy()), NOME_DA_TRAVA = MAC ? path.join(path.dirname(SOQUETE), 'trava.sock') : '\0fay-nucleo-' + createHash('sha256').update(realpathSync(path.dirname(SOQUETE))).digest('hex').slice(0, 24);
for (let i = 0; ; i++) {
  if (await atende()) { aviso('já há um núcleo'); process.exit(0); }
  const erro = await new Promise((ok) => { trava.once('error', ok); trava.listen(NOME_DA_TRAVA, () => { trava.off('error', ok); ok(null); }); });
  if (!erro) break;
  if (erro.code !== 'EADDRINUSE') { aviso('sem a trava de um núcleo só:', erro.message); break; }
  if (MAC && !(await new Promise((ok) => { const s = net.connect(NOME_DA_TRAVA); s.on('connect', () => { s.destroy(); ok(true); }); s.on('error', () => ok(false)); }))) { rmSync(NOME_DA_TRAVA, { force: true }); if (i < 50) continue; }
  if (i >= 50) { aviso('outro núcleo está subindo ou saindo, e não terminou'); process.exit(0); } // 5 s: o que sai espera até 3 s pelos terminais
  await new Promise((ok) => setTimeout(ok, 100));
}
const projetos = new Projetos();
const terminais = new Map(); // id -> { dados, pty, tela, foto, ouvintes }
const clientes = new Set();
/** O processo do celular fica ligado o dia todo, para avisar: só conta como alguém olhando com o aplicativo aberto. */
const olhando = () => [...clientes].some((c) => !c.celular || c.olhando);
let externas = [];
// Teste não enxerga o treino de verdade: com FAY_DIR, a pasta dele é outra e o botão nem aparece.
const treino = new Treino(process.env.FAY_DIR ? { obra: path.join(process.env.FAY_DIR, 'voz-piper') } : {});
const juizo = new Juizo();
const voz = new Voz(undefined, () => (treino.modo ? { FAY_VOZ_PLACA: 'nao' } : {})), propria = new Voz(PROPRIA);
/** Só som que a janela acabou de gravar na pasta viva; some depois de lido. */
const somDaJanela = (a) => { if (typeof a !== 'string' || path.dirname(a) !== PASTA_VIVA || !path.basename(a).startsWith('som-')) throw new Error('Som desconhecido.'); return a; };

// ---------- o que a janela vê ----------
const publico = (t) => t.dados;
const paraTodos = (m) => { for (const c of clientes) enviarLinha(c, m); };
/** Fechados há instantes, com o Desfazer ainda valendo. O prazo mora aqui, e não na janela: fechá-la no meio não os traz de volta. */
const fechando = new Map();
const todosVivos = () => [...terminais.values(), ...[...fechando.values()].map((f) => f.t)];
const mudou = (t, parte) => {
  // Fica até ele voltar a trabalhar: o estado de erro some quando o dono olha, e a oferta de passar a tarefa ia junto.
  if (parte.estado === 'erro') parte.parou = parte.motivo || 'Parou com erro'; else if (parte.estado === 'trabalhando' && t.dados.parou) parte.parou = null;
  if (parte.estado && parte.estado !== 'espera' && t.abertas?.size) { for (const p of t.abertas.values()) p.res.end(); t.abertas.clear(); parte = { ...parte, permissoes: [] }; }
  const acabou = parte.estado === 'terminou' && t.dados.estado !== 'terminou';
  Object.assign(t.dados, parte); if (acabou) depoisDeTerminar(t); if (fechando.has(t.dados.id)) return; paraTodos({ ev: 'terminal', t: publico(t) }); guardar(); if (t.dados.recados?.length) entregar(t); };
const paginas = new PaginasGuardadas();
const quadro = new Quadro((c) => { paginas.tocou(c); parDoQuadro.tocou(c.id); paraTodos({ ev: 'cartao', c }); }, (id) => { parDoQuadro.tocou(id); paraTodos({ ev: 'cartaoSumiu', id }); });
const parDoQuadro = new ParDoQuadro(PASTA_MEMORIAS, quadro, () => projetos.listar());
/** Pedidos com o mesmo `passo` se desfazem juntos: soltar cinco arquivos é um Ctrl+Z só. */
const doPasso = (passo) => (typeof passo === 'string' && passo ? 'passo:' + passo : null);
let guardando = null, saindo = false;
function guardar() {
  clearTimeout(guardando); if (saindo) return; // a lista já foi gravada, e o próximo núcleo pode já ter subido
  guardando = setTimeout(guardarJa, 300);
}
function guardarJa() {
  clearTimeout(guardando);
  gravarJson(ARQUIVO, [...terminais.values()].map((t) => t.dados).filter((d) => d.conversa && ficha(d.tipo)?.retoma));
}
for (const d of lerJson(ARQUIVO, [])) if (ficha(d.tipo)) terminais.set(d.id, { dados: { ...d, agente: ficha(d.tipo).nome, avisa: true, projeto: d.convidado ? d.projeto : projetos.atual(d.projeto), estado: 'dormindo', motivo: '', espera: null, permissoes: [] }, ouvintes: new Set() });

// ---------- abrir ----------
/** Ganchos só destas sessões, por --settings: o ~/.claude/settings.json do dono não é tocado. */
function ajustesDosGanchos(id, autoMemoryDirectory) {
  const aspas = (s) => "'" + s.replaceAll("'", "'\\''") + "'";
  // Saída descartada (texto de gancho entra na conversa) e sempre sucesso: FAY fora do ar não atrapalha o Claude.
  const command = `curl -s -m 2 -o /dev/null --unix-socket ${aspas(SOQUETE_GANCHOS)} -H 'content-type: application/json' --data-binary @- http://fay/${id} || true`;
  // A única que escreve na saída, e só quando o dono respondeu no celular. A pergunta aparece no computador ao mesmo tempo, e vale
  // quem responder primeiro (conferido com o Claude 2.1.355 em 22/12/2026). Sem celular, o núcleo devolve vazio na hora.
  const doCelular = { type: 'command', timeout: 3600, command: `curl -sf -m 3590 --unix-socket ${aspas(SOQUETE_GANCHOS)} -H 'content-type: application/json' --data-binary @- http://fay/${id}/permissao || true` };
  const um = [{ hooks: [{ type: 'command', command, timeout: 5 }] }];
  const nomes = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'PostToolUseFailure', 'Stop', 'StopFailure'];
  // Só leitura, e só do que a própria FAY guarda. O --add-dir daria também edição e execução, e por isso o Claude
  // perguntava "confia nesta pasta?" em todo terminal (visto em 22/12/2026).
  // A linha de estado é por onde o Claude conta a cota. A do dono, se houver, continua aparecendo.
  const statusLine = linhaDeEstado(command.replace(`/${id} ||`, `/${id}/linha ||`), lerJson(path.join(PASTA_CLAUDE, 'settings.json'), {}).statusLine);
  const permissions = { allow: [PASTA_QUADRO, PASTA_GRAVACOES].map((p) => `Read(/${p}/**)`) };
  return JSON.stringify({ statusLine, permissions, ...(autoMemoryDirectory && { autoMemoryDirectory }), hooks: Object.fromEntries(nomes.map((n) => [n, n === 'PermissionRequest' ? [{ hooks: [...um[0].hooks, doCelular] }] : um])) });
}

// ---------- os dois computadores ----------
const memorias = new Memorias(PASTA_MEMORIAS, new Pareamento(PASTA_MEMORIAS, parDoQuadro));
/** Uma falha só já aparece no terminal; a terceira seguida se diz na janela, uma vez, porque nada mais viaja entre os computadores. */
async function sincronizarMemorias() {
  const antes = memorias.seguidas, disse = await memorias.sincronizar();
  if (antes < 3 && memorias.seguidas === 3) paraTodos({ ev: 'recado', texto: 'As memórias, o gosto e o quadro não passam para o outro computador há três tentativas. ' + disse });
  return disse;
}
/** Como a sessão aparece em claude.ai/code, para se saber de qual computador ela é. */
const nomeRemoto = (d) => `${d.projeto.nome}, ${COMPUTADOR}`;
const dizerGit = (t, git) => { if ((t.dados.git ?? null) !== git) mudou(t, { git }); };
/** Antes de o Claude ler a pasta. No máximo 8 s: sem rede o terminal abre do mesmo jeito, com o que já está aqui. */
async function antesDeAbrir(pasta) {
  const dentro = (c) => c === pasta || c?.startsWith(pasta + path.sep);
  const ocupado = () => todosVivos().some((t) => t.dados.estado === 'trabalhando' && dentro(t.dados.projeto.pasta)) || externas.some((e) => e.status === 'busy' && dentro(e.cwd));
  let r; const demora = new Promise((ok) => { r = setTimeout(ok, 8000, [null, null]); });
  const [projeto, memoria] = await Promise.race([Promise.all([puxar(pasta, { ocupado }), sincronizarMemorias()]).catch((e) => { aviso('git ao abrir', e.message); return [null, null]; }), demora]); clearTimeout(r);
  return [projeto, memoria].filter(Boolean).join(' ') || null;
}
function depoisDeTerminar(t) {
  if (t.dados.convidado) return; // Git nenhum roda na pasta dele: o `.git/config` de lá mandaria aqui
  Promise.all([enviar(t.dados.projeto.pasta), sincronizarMemorias()]).then((l) => dizerGit(t, l.filter(Boolean).join(' ') || null)).catch((e) => aviso('git ao terminar', e.message));
}
// Terminal que fica aberto o dia todo também precisa ver a memória que chegou do outro.
setInterval(() => sincronizarMemorias(), 10 * 60e3).unref();

// ---------- cota e consumo ----------
const uso = new Uso({ avisar: (agentes, avisos) => paraTodos({ ev: 'uso', agentes, avisos }), env: () => ambienteLimpo(process.env) });
setTimeout(() => uso.ler(), 5000).unref();
setInterval(() => { if (olhando()) uso.ler(); }, 5 * 60000).unref();

const arvore = new Agentes();
const partes = new Partes(() => ({ janelas: [...clientes].map((c) => c.janela).filter(Boolean), falar: propria.pid, ouvir: voz.pid, terminais: todosVivos().filter((t) => t.pty).map(({ pty: p, dados: d }) => ({ id: d.id, pid: p.pid, nome: d.projeto.nome + (d.titulo ? ': ' + d.titulo : ''), cor: d.projeto.cor, tipo: d.tipo })) }));
// O computador inteiro: o disco e os programas abertos. O ambiente é o limpo, o mesmo dos terminais.
// Em teste (FAY_DIR) o disco é a pasta do teste, ou a de mentira que ele indicar: prova nenhuma alcança a pasta pessoal do dono.
const disco = new Disco({ casa: process.env.FAY_DISCO || process.env.FAY_DIR || CASA, env: () => ambienteLimpo(process.env), projetos: () => projetos.listar().map((p) => p.pasta) });
const imagens = new Imagens({ avisar: (i) => paraTodos({ ev: 'imagens', i }), env: () => ambienteLimpo(process.env), projetos: () => projetos.listar(), aviso, segurada: () => [...clientes].some((c) => c.segura) });
const vozes = new Vozes({ avisar: (v) => paraTodos({ ev: 'vozes', v }), projetos: () => projetos.listar(), aviso, segurada: () => [...clientes].some((c) => c.segura) });
const processos = new Processos(() => [...clientes].map((c) => c.janela).filter(Boolean));

// ---------- cópia de segurança ----------
/** Só com janela aberta: o que se achou antes espera por ela. */
function dizerIlegivel(nome) { aviso('arquivo ilegível:', nome); paraTodos({ ev: 'recado', texto: `O arquivo ${nome} está ilegível, e comecei sem ele. O que havia nele não se apaga: fica guardado ao lado.` }); }
const copia = { ultima: null, erro: null };
function fazerCopia() {
  try { if (copiar()) aviso('cópia do dia feita'); copia.erro = null; } catch (e) {
    aviso('não fiz a cópia de segurança:', e.message);
    if (copia.erro !== e.message) paraTodos({ ev: 'recado', texto: 'Não fiz a cópia de segurança de hoje. ' + e.message });
    copia.erro = e.message;
  }
  copia.ultima = copias().at(-1) ?? null;
}
fazerCopia(); setInterval(fazerCopia, 3600 * 1000).unref();
setTimeout(() => paginas.passar(quadro.cartoes), 5000).unref(); setInterval(() => paginas.passar(quadro.cartoes), 3600 * 1000).unref();

const PONTE = fileURLToPath(new URL('./ponte_mcp.py', import.meta.url));
// ---------- memória ----------
mkdirSync(PASTA_GRAVACOES, { recursive: true, mode: 0o700 });
faxina(); setInterval(faxina, 6 * 3600 * 1000).unref();
const CENTRAL = (() => { try { return realpathSync(process.env.FAY_CENTRAL || path.join(CASA, '.claude', 'master-claude')); } catch { return null; } })();
const PASTA_JEITO = CENTRAL && path.join(CENTRAL, 'jeito');
const OBJETIVOS = CENTRAL && path.join(CENTRAL, 'contexto', 'objetivos.md');
let banco = null, indexando = null, indexado = 0;
let qualBanco = null;
/** O índice estragado se refaz com outro arquivo no mesmo nome: quem segurava o velho reabre. */
const oBanco = () => { let i = null; try { i = statSync(INDICE).ino; } catch { /* ainda não há */ } if (banco && i !== qualBanco) { try { banco.close(); } catch { /* o velho não fecha bem */ } banco = null; } if (!banco) { banco = abrirBanco(); qualBanco = statSync(INDICE).ino; } return banco; };
const buscar = (q, o) => { try { return buscarNo(oBanco(), q, o); } catch (e) { if (!estragado(e)) throw e; banco = null; indexado = 0; indexar(); throw new Error('O índice da busca estragou, e estou refazendo. Tente daqui a pouco.'); } };
/** Num processo à parte: a primeira volta leva 25 s; as seguintes, 0,4 s (medido em 22/12/2026, 24 mil trechos). */
function indexar() {
  if (indexando || Date.now() - indexado < 60000) return;
  const log = openSync(REGISTRO, 'a', 0o600);
  indexando = spawn(process.execPath, ['--no-warnings', fileURLToPath(new URL('./indice.mjs', import.meta.url))], { stdio: ['ignore', log, log], env: process.env });
  closeSync(log);
  const inicio = Date.now(), fim = () => { indexando = null; indexado = Date.now(); };
  indexando.on('error', fim);
  // Em teste, não: gastaria a cota do dono sozinho.
  indexando.on('exit', (codigo) => { fim(); if (codigo === 0) { lidoAte = inicio; if (!process.env.FAY_DIR) aprendiz.aprender(oBanco(), inicio).catch((e) => aviso('aprendizado:', e.message)); } });
}
let lidoAte = 0;
/** O que ela aprende do jeito dele: uma vez por dia, depois de o índice ler as conversas novas. */
const aprendiz = new Aprendiz({ claude: () => ({ programa: CLAUDE, env: ambienteLimpo(process.env) }), aviso, aoMudar: () => paraTodos({ ev: 'aprendizado', a: aprendiz.publico() }) });
/** Humor e jeito: o que muda como ela fala com ele. */
/** O que a janela "Por dentro" acende: quando ouve, pensa e fala, e quanto levou. */
const passos = new Passos((p) => paraTodos({ ev: 'passos', passos: p }));
/** A voz que o dono escolheu, pela cópia das Preferências; a reserva que entra sozinha, por falta de placa, não muda a personagem. */
const vozDele = (campo = 'voz') => lerJson(PREFERENCIAS, null)?.p?.[campo];
/** O humor e as referências são da Fay: a Dora não faz piada. */
/** Vem de fábrica ligado; a Dora não tem. */
const temBaiano = () => lerJson(PREFERENCIAS, null)?.p?.baiano !== false;
const comoFalar = (voz) => (ehDora(voz) ? [resumoDoPerfil()] : [temBaiano() && TEMPERO, resumoDoHumor(), resumoDoPerfil(), resumoDaCultura()]).filter(Boolean).join('\n\n');
setTimeout(indexar, 15000).unref();
setInterval(() => { if (olhando()) indexar(); }, 10 * 60000).unref();
const SEM_MARCA = new RegExp('[' + String.fromCharCode(1, 2) + ']', 'g');
const extras = {
  ferramentas: [{ name: 'buscar_no_passado', description: 'Busca nas conversas antigas do dono com o Claude, nos documentos de todos os projetos dele, nas memórias e nos commits. Use antes de perguntar algo que ele já pode ter decidido.', inputSchema: { type: 'object', required: ['busca'], properties: {
    busca: { type: 'string', description: 'Poucas palavras que estariam no texto' }, projeto: { type: 'string', description: 'Nome da pasta do projeto em ~/github, para limitar' } } } }],
  chamar: async (_nome, a) => {
    indexar();
    const r = buscar(String(a.busca ?? ''), { projeto: a.projeto || null, limite: 15 });
    return r.map((x) => `[${x.tipo}${x.quem ? ', ' + x.quem : ''}${x.projeto ? ', ' + x.projeto : ''}, ${new Date(x.quando).toLocaleDateString('pt-BR')}] ${x.fonte}\n${x.trecho.replace(SEM_MARCA, '')}`).join('\n\n') || 'Não achei nada com essas palavras.';
  },
};
const liberadas = () => [...FERRAMENTAS, MOMENTO, JEITO, ...extras.ferramentas].map((f) => 'mcp__fay__' + f.name).join(',');

/** Põe um recado do dono na fila do terminal; entra sozinho quando for seguro. */
function deixarRecado(t, texto, falado = false) {
  let limpo = limparTexto(texto);
  if (!limpo) throw new Error('O recado está vazio.');
  if (!t.dados.avisa) {
    // Sem saber se há pergunta aberta, escreve e não aperta Enter: quem confirma é o dono. Só com colagem em bloco,
    // porque sem ela cada letra seria uma tecla de comando.
    if (!t.pty || !t.tela.modes.bracketedPasteMode) throw new Error('Esse terminal não aceita texto agora.');
    t.pty.write(comoColar(limpo.replace(/\s*\n\s*/g, ' '), true));
    return 'escrito';
  }
  if (falado) limpo += ' ' + FALADO; // só aqui: onde a FAY não aperta Enter, é o dono quem confirma
  mudou(t, { recados: [...(t.dados.recados || []), limpo] });
}
/** Só no Claude com ganchos, e só depois de um gancho: sem saber das ferramentas, espera ele parar. */
const semFerramenta = (t) => t.dados.tipo === 'claude' && !t.dados.puro && t.emCurso?.size === 0;
const linhasDaTela = (tela) => Array.from({ length: tela.rows }, (_, i) => tela.buffer.active.getLine(tela.buffer.active.baseY + i)?.translateToString(true) ?? '');
function entregar(t, forcar = false, conferido = false) {
  // Sem ganchos o estado pode estar 4 s velho, e o Enter cairia numa permissão: confere na hora.
  // A consulta que falha, ou que não fala deste terminal, não diz nada: o recado espera e tenta de novo (vistoria de 24/12/2026).
  if (t.dados.puro && !conferido) return void verExternas(true).then((vistos) => {
    if (vistos.has(t)) return entregar(t, forcar, true);
    t.denovo ??= setTimeout(() => { t.denovo = null; if (t.pty && t.dados.recados?.length) entregar(t, forcar); }, 1500);
  });
  if (t.entregando || !t.pty || !t.dados.recados?.length || !podeEntregar(t.dados, { rascunho: t.rascunho, forcar, semFerramenta: semFerramenta(t) })) return;
  const p = t.pty, n = t.dados.recados.length, texto = t.dados.recados.join('\n\n');
  t.entregando = true; t.mexeu = null;
  const saiu = () => { t.entregando = false; mudou(t, { recados: t.dados.recados.slice(n) }); };
  const ficouEscrito = () => { t.rascunho = true; paraTodos({ ev: 'recado', texto: `O recado ficou escrito em ${t.dados.projeto.nome}, sem enviar. Aperte Enter lá.` }); };
  p.write(comoColar(texto, t.tela.modes.bracketedPasteMode));
  const confirmar = (vezes) => setTimeout(() => {
    if (t.pty !== p) { t.entregando = false; return; }
    // Ele mexeu no campo enquanto o Enter esperava: já mandou, ou está escrevendo, e aí quem aperta é ele.
    if (t.mexeu) { if (t.mexeu === 'escreveu') ficouEscrito(); return saiu(); }
    // Algo abriu entre o colar e o Enter (uma permissão): o Enter espera, porque responderia a ela.
    if (!podeEntregar(t.dados, { forcar: true, semFerramenta: semFerramenta(t) })) return confirmar(vezes + 1); // sem prazo: desistir com o texto já no campo fazia o recado sair dobrado
    const pedidos = t.pedidos;
    p.write('\r');
    t.rascunho = false;
    // Solta só depois que o gancho do pedido teve tempo de mudar o estado. Se o Enter se perdeu, aperta de novo; se o dono
    // digitou no meio, o campo é dele.
    const conferir = (vez) => setTimeout(() => {
      const preso = t.pty === p && ['claude', CONVIDADO].includes(t.dados.tipo) && t.pedidos === pedidos && LIVRE.has(t.dados.estado) && !t.rascunho && ficouNoCampo(linhasDaTela(t.tela), texto);
      if (preso && vez < 10) { p.write('\r'); return conferir(vez + 1); }
      if (vez < 1) return conferir(vez + 1);
      if (preso) ficouEscrito();
      saiu();
    }, 750);
    conferir(0);
  }, vezes ? 500 : 180);
  confirmar(0);
}

// ---------- modo conversa ----------
const conversa = new Conversa(() => ({
  programa: CLAUDE, env: ambienteLimpo(process.env), cwd: CASA, mcp: { command: 'python3', args: [PONTE, SOQUETE_MCP, 'conversa'] },
  contexto: { nome: dono().nome, dora: ehDora(vozDele('vozConversa')), humor: comoFalar(vozDele('vozConversa')), projetos: projetos.listar().slice(0, 40).map((p) => p.nome), terminais: [...terminais.values()].filter((t) => !t.dados.convidado /* o título é texto dele, e isto é instrução */).map(({ dados: d }) => `${d.projeto.nome}${d.titulo ? ' (' + d.titulo + ')' : ''}, ${d.estado}`) },
}));

// ---------- a Fay no Covil ----------
const noCovil = (privada) => new Conversa(() => {
  const memoria = privada && covil.dados.memoria;
  return { programa: CLAUDE, env: ambienteLimpo(process.env), cwd: CASA, guardar: privada, sistema: jeitoDe(privada, memoria, privada ? comoFalar() : ''), mcp: memoria ? { command: 'python3', args: [PONTE, SOQUETE_MCP, 'conversa'] } : null };
});
const indoAoCovil = new Set();
const conversasDoCovil = { privada: noCovil(true), sala: noCovil(false) };
const covil = new Covil({ arquivo: path.join(PASTA_CONFIG, 'covil.json'), conversas: conversasDoCovil, aoMudar: (c) => paraTodos({ ev: 'covil', c }), aviso, aoConversar: ({ qual, ...f }) => { if (qual === 'sala') guardarDaSala(f); } });

const medida = (n, min, max, padrao) => (Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : padrao);

function ligarProcesso(t, { cols, rows, pedido = '' }) {
  const d = t.dados;
  cols = medida(cols, 20, 500, 120); rows = medida(rows, 5, 200, 32);
  const f = ficha(d.tipo), portas = d.tipo === CONVIDADO ? portasDoConvidado(t) : null, de = { id: d.id, soquete: SOQUETE_GANCHOS, conversa: d.conversa, pedido, dados: d, viva: portas?.viva };
  if (!f) throw new Error('Esse agente não está mais na lista.');
  // O ambiente do dono não vai nem ao bwrap: lá dentro, o /proc mostra o dele.
  const env = portas ? { PATH: '/usr/bin:/bin', TERM: 'xterm-256color' } : ambienteLimpo(process.env); Object.assign(env, f.env?.(de, env));
  let args; try { args = f.args?.(de); } catch (e) { portas?.fechar(); throw e; }
  if (d.tipo === 'claude') {
    args = d.puro ? [] : ['--settings', ajustesDosGanchos(d.id, t.memoria)];
    args.push('--remote-control', nomeRemoto(d));
    // Conversa que nunca recebeu um pedido não tem arquivo, e --resume falharia: começa com o mesmo número.
    args.push(...(existeConversa(d.conversa) ? ['--resume', d.conversa] : ['--session-id', d.conversa]));
    // Quem dá segunda opinião não edita. O terminal ainda roda comando: o resto é o pedido que diz.
    if (d.par?.modo === 'revisar') args.push('--disallowedTools', 'Edit,Write,NotebookEdit');
    if (!d.puro) args.push('--mcp-config', JSON.stringify({ mcpServers: { fay: { command: 'python3', args: [PONTE, SOQUETE_MCP, d.id] } } }), '--allowedTools', liberadas());
    if (!d.puro) args.push('--append-system-prompt', [d.cwd !== d.projeto.pasta && `O projeto desta sessão é "${d.projeto.nome}", na pasta ${d.projeto.pasta}.`, SUBAGENTES, SOBRE_FALADO, personaDe(vozDele(), dono().nome), comoFalar(vozDele())].filter(Boolean).join('\n\n'));
    // Depois de "--": as opções acima aceitam vários valores e engoliriam o pedido.
    if (pedido) args.push('--', pedido);
  }
  const p = pty.spawn(...semHeranca(f.programa(), args), { name: 'xterm-256color', cols, rows, cwd: d.cwd, env });
  const tela = new Terminal({ cols, rows, scrollback: HISTORICO, allowProposedApi: true });
  const foto = new SerializeAddon();
  tela.loadAddon(foto);
  t.pty = p; t.tela = tela; t.foto = foto; t.rascunho = false; t.entregando = false; t.emCurso = null;

  // Junta 8 ms de saída por envio. Só repassa depois que a tela-espelho leu: assim quem chega no meio recebe
  // a foto e, em seguida, exatamente o que veio depois dela, sem falta nem repetição.
  let fila = '', relogio = null;
  const soltar = () => { relogio = null; const s = fila; fila = ''; repassar({ tela, ouvintes: t.ouvintes }, d.id, s); };
  p.onData((s) => { fila += s; relogio ??= setTimeout(soltar, 8); });
  // Perguntas do programa ao terminal (posição, cor): a janela responde; sem janela, responde o espelho.
  tela.onData((s) => { if (!t.ouvintes.size && t.pty === p) p.write(s); });
  // Antes de a sessão começar o Claude pode perguntar algo sem gancho ("confia nesta pasta?"): 8 s calado é você.
  if (d.avisa) setTimeout(() => {
    if (t.pty === p && d.estado === 'iniciando') mudou(t, { estado: 'espera', motivo: 'Abriu e espera uma resposta sua na tela', desde: Date.now() });
  }, 8000).unref();
  p.onExit(({ exitCode }) => {
    portas?.fechar();
    if (t.pty !== p) return;
    t.pty = null;
    aviso('fim', d.id, d.tipo, exitCode);
    if (!terminais.has(d.id) && !fechando.has(d.id)) return;
    if (d.tipo === TERMUX && !fechando.has(d.id)) termux.saiu(exitCode, Date.now() - d.criado);
    if (!f.retoma || !d.conversa) { clearTimeout(fechando.get(d.id)?.relogio); fechando.delete(d.id); terminais.delete(d.id); paraTodos({ ev: 'sumiu', t: d.id }); return; }
    mudou(t, { estado: 'dormindo', espera: null, desde: Date.now(), motivo: exitCode ? `O ${f.nome} saiu com código ${exitCode}` : '' });
  });
}

const tem = (id) => { const t = terminais.get(id); if (!t) throw new Error('Esse terminal não existe mais.'); return t; };

/** Os dois na mesma pasta ao mesmo tempo se atropelam: quem fez o trabalho precisa estar parado. */
function parceiro(id, modo) {
  if (modo !== 'revisar' && modo !== 'passar') throw new Error('Pedido desconhecido.');
  const t = tem(id);
  if (!ficha(t.dados.tipo)?.ultimas) throw new Error('Não sei ler a conversa deste terminal.');
  if (t.dados.estado === 'trabalhando' || t.dados.estado === 'espera') throw new Error('Ele está no meio de uma resposta. Espere terminar, ou interrompa com Esc.');
  return t;
}

const abrindo = new Map(); // conversa -> a abertura em curso
async function abrirTerminal({ pasta, tipo = 'claude', puro = false, emCasa = false, conversa = null, titulo = '', pedido = '', cols, rows, par = null }) {
  const f = tipo === CONVIDADO ? null : ficha(tipo);
  if (!f) throw new Error('Tipo de terminal desconhecido.');
  const projeto = projetos.usar(pasta || CASA), git = await antesDeAbrir(projeto.pasta);
  let cwd = emCasa ? CASA : projeto.pasta;
  if (conversa) {
    await verExternas();
    if (externas.some((e) => e.conversa === conversa)) throw new Error('Essa conversa está aberta em outro terminal. Feche-a lá antes de trazer.');
    const ja = [...terminais.values()].find((t) => t.dados.conversa === conversa);
    if (ja) return publico(ja);
    if (tipo === 'claude') {
      const c = listarConversas().find((x) => x.id === conversa);
      if (!c) throw new Error('Não achei essa conversa.');
      cwd = c.cwd; titulo ||= c.titulo; // o --resume procura pela pasta em que ela nasceu
    } else if (!f.retoma || !/^\w[\w-]{0,99}$/.test(conversa)) throw new Error('Essa conversa não dá para retomar.'); // vai na linha de comando do agente, que é quem sabe se ela existe
  }
  const id = randomUUID().slice(0, 8);
  const t = { ouvintes: new Set(), memoria: await memorias.de(cwd), dados: {
    git, id, tipo, agente: f.nome, avisa: f.avisa, puro: tipo === 'claude' && !!puro, projeto, cwd, conversa: conversa || (tipo === 'claude' ? randomUUID() : null), titulo: String(titulo).slice(0, 120),
    estado: f.avisa ? 'iniciando' : 'pronto', motivo: '', pedido: '', espera: null, criado: Date.now(), desde: Date.now(), ultimoGancho: 0, ...(par && { par, nomeado: true }),
  } };
  ligarProcesso(t, { cols, rows, pedido: limparTexto(pedido) });
  terminais.set(id, t);
  mudou(t, {});
  return publico(t);
}
const acoes = {
  async estado() {
    return { numera: true, versao: VERSAO, codigo: await codigo, pid: process.pid, casa: CASA, cores: CORES, dono: dono(), terminais: [...terminais.values()].map(publico), externas, cartoes: quadro.cartoes, uso: uso.dados, copia };
  },
  /** Vale para os próximos terminais; o que está aberto já leu a instrução dele. */
  async mudarDono(p = {}) { const d = mudarDono(p); conversa.parar(); return d; },
  async agentes() { return fichas().map(({ id, nome, dica }) => ({ id, nome, dica })); },
  async projetos() { return projetos.listar(); },
  async conversas() {
    const aqui = new Set(todosVivos().map((t) => t.dados.conversa));
    const fora = new Set(externas.map((e) => e.conversa));
    return listarConversas().filter((c) => !aqui.has(c.id)).map((c) => ({ ...c, aberta: fora.has(c.id) }));
  },
  /** O convite: a cópia do projeto para uma pessoa. Só a janela chega aqui; o QR é do processo do celular. */
  async prepararConvidado({ nome, pasta }) {
    const projeto = projetos.listar().find((p) => p.pasta === pasta); if (!projeto) throw new Error('Escolha um projeto da lista.');
    const f = await prepararConvidado({ nome, projeto }); return { id: f.id, nome: f.nome, projeto: f.projeto, cor: f.cor };
  },
  async convidado({ convidado: id }) { const f = fichaDoConvidado(id); return { nome: f.nome, projeto: f.projeto, cor: f.cor, entrou: entrou(id) }; },
  async entrarConvidado({ convidado: id }) { fichaDoConvidado(id); return entrar(id, CLAUDE); },
  async codigoConvidado({ convidado: id, codigo }) { await codigoDeEntrada(id, codigo); },
  async abrirConvidado({ convidado: id, pedido = '' }) {
    const g = fichaDoConvidado(id); if (!entrou(id)) throw new Error('Entre primeiro na sua conta do Claude.');
    if (await passouDoTeto(id)) throw new Error(SEM_ESPACO);
    if ([...terminais.values()].filter((t) => t.dados.convidado === id).length >= MAX_TERMINAIS) throw new Error(`Cabem ${MAX_TERMINAIS} terminais. Feche um antes.`);
    const f = ficha(CONVIDADO), t = { ouvintes: new Set(), memoria: null, dados: { git: null, id: randomUUID().slice(0, 8), tipo: CONVIDADO, convidado: id, agente: f.nome, avisa: true, puro: false, projeto: { pasta: g.copia, nome: `${g.projeto}, ${g.nome}`, cor: g.cor }, cwd: g.copia, conversa: randomUUID(), titulo: '',
      estado: 'iniciando', motivo: '', pedido: '', espera: null, criado: Date.now(), desde: Date.now(), ultimoGancho: 0 } };
    ligarProcesso(t, { pedido: limparTexto(pedido) }); terminais.set(t.dados.id, t); mudou(t, {}); return publico(t);
  },
  /** O dono desligou o celular dele: o que estava aberto fecha, e a conta dele no Claude sai daqui (dono, 27/12/2026). A cópia, as conversas e o trabalho ficam. */
  async encerrarConvidado({ convidado: id }) { const vivos = []; cancelarEntrada(id); for (const t of todosVivos().filter((x) => x.dados.convidado === id)) { if (fechando.has(t.dados.id)) { clearTimeout(fechando.get(t.dados.id).relogio); fechando.delete(t.dados.id); terminais.set(t.dados.id, t); } if (t.pty) vivos.push(t.pty.pid); await acoes.fechar({ t: t.dados.id }); }
    // Só com ele parado: vivo, regravaria a entrada ao renovar.
    const anda = (p) => { try { process.kill(p, 0); return true; } catch { return false; } }; for (let i = 0; i < 60 && vivos.some(anda); i++) await new Promise((ok) => setTimeout(ok, 100));
    apagarEntrada(id); },
  async convidados() { return listarConvidados(); },
  async apagarConvidado({ convidado: id }) {
    if (lerJson(path.join(PASTA_CONFIG, 'celular.json'), {}).aparelhos?.some((a) => a.convidado?.id === id)) throw new Error('O celular dessa pessoa ainda está ligado aqui. Desligue antes.');
    await acoes.encerrarConvidado({ convidado: id }); await apagarConvidado(id);
  },
  /** Duas aberturas da mesma conversa ao mesmo tempo (computador e celular) dariam dois Claudes nela: a segunda espera a primeira. */
  async abrir(a) {
    const antes = a.conversa && abrindo.get(a.conversa); if (antes) return antes;
    const vez = abrirTerminal(a); if (!a.conversa) return vez;
    abrindo.set(a.conversa, vez); try { return await vez; } finally { abrindo.delete(a.conversa); }
  },
  /** O dono disse se enviar põe este projeto no ar. Só o "não publica" deixa a FAY enviar sozinha. */
  async classificarEnvio({ t: id, publica }) { const t = tem(id); if (t.dados.convidado) throw new Error('Este projeto é do convidado.'); await classificar(t.dados.projeto.pasta, publica === true); dizerGit(t, await enviar(t.dados.projeto.pasta)); },
  /** O texto que outro agente receberia, e quem pode receber. Nada é aberto aqui. */
  async prepararParceria({ t: id, modo }) {
    const t = parceiro(id, modo), f = ficha(t.dados.tipo);
    return { texto: montar(modo, f.nome, f.ultimas(t)), agentes: fichas().filter((x) => x.ultimas && x.id !== f.id).map(({ id: i, nome, dica }) => ({ id: i, nome, dica })) };
  },
  async abrirParceria({ t: id, modo, tipo, texto }) {
    const t = parceiro(id, modo), f = ficha(tipo);
    if (!f?.ultimas || f.id === t.dados.tipo) throw new Error('Escolha outro agente.');
    if (!limparTexto(texto)) throw new Error('O pedido está vazio.');
    const nome = `${t.dados.projeto.nome}, ${ficha(t.dados.tipo).nome}`;
    return acoes.abrir({ pasta: t.dados.projeto.pasta, tipo, pedido: texto, titulo: modo === 'revisar' ? 'Segunda opinião' : 'Continuação de ' + (t.dados.titulo || nome), par: { modo, de: id, conversa: t.dados.conversa, nome } });
  },
  /** O parecer volta para quem fez o trabalho, pela fila. */
  async devolverParecer({ t: id }) {
    const t = tem(id), { par } = t.dados;
    if (par?.modo !== 'revisar') throw new Error('Este terminal não está dando segunda opinião.');
    if (!LIVRE.has(t.dados.estado)) throw new Error('Ele ainda não terminou o parecer.');
    const autor = terminais.get(par.de) ?? [...terminais.values()].find((x) => par.conversa && x.dados.conversa === par.conversa);
    if (!autor) throw new Error('O terminal que fez o trabalho já foi fechado.');
    const u = ficha(t.dados.tipo).ultimas(t).at(-1);
    if (u?.quem !== 'agente') throw new Error('Não consegui ler o parecer. Copie da tela.');
    deixarRecado(autor, parecer(t.dados.agente, u.texto));
    mudou(t, { par: { ...par, devolvido: true } });
    return { foi: autor.dados.id };
  },
  async acordar({ t: id, cols, rows }) {
    const t = tem(id);
    if (t.pty) return publico(t);
    await verExternas();
    if (externas.some((e) => e.conversa === t.dados.conversa)) throw new Error('Essa conversa está aberta em outro terminal. Feche-a lá antes de retomar.');
    if (!existsSync(t.dados.cwd)) throw new Error('A pasta desse terminal não existe mais.');
    if (t.dados.convidado && await passouDoTeto(t.dados.convidado)) throw new Error(SEM_ESPACO);
    const dele = !!t.dados.convidado, git = dele ? null : await antesDeAbrir(t.dados.projeto.pasta); t.memoria = dele ? null : await memorias.de(t.dados.cwd);
    if (t.pty) return publico(t); // outro clique chegou primeiro
    if (terminais.get(id) !== t) throw new Error('Esse terminal foi fechado.'); // senão o Claude abria solto, sem ninguém para vê-lo
    ligarProcesso(t, { cols, rows });
    mudou(t, { estado: 'iniciando', motivo: '', desde: Date.now(), git });
    return publico(t);
  },
  async ligar({ t: id }, cliente) {
    const t = tem(id);
    if (!t.tela) return { foto: '' };
    return fotografar(t, cliente);
  },
  async desligar({ t: id }, cliente) { terminais.get(id)?.ouvintes.delete(cliente); },
  async escrever({ t: id, d }) {
    if (typeof d !== 'string') return;
    const t = tem(id);
    t.rascunho = haRascunho(t.rascunho, d);
    if (t.entregando && t.dados.estado !== 'espera') t.mexeu = mexeuNoCampo(t.mexeu, d); // em espera, a tecla responde à pergunta, e não ao campo
    t.pty?.write(d);
    if (!t.rascunho && t.dados.recados?.length) entregar(t);
  },
  /** `falado`: veio da voz, sem ele ler e clicar.
      `forcar`: o dono clicou em Enviar. O que já estava no campo vai junto; permissão aberta continua segurando.
      `n`: o número que o celular deu a este recado. O mesmo número de novo é a mesma entrega, cuja resposta se perdeu. */
  async recado({ t: id, texto, forcar = false, falado = false, n = null }) {
    n = typeof n === 'string' && /^[\w-]{8,64}$/.test(n) ? n : null;
    if (n && recadosVistos.tem(n)) return { como: 'repetido' };
    const t = tem(id), como = deixarRecado(t, texto, falado === true);
    if (n) { guardarJa(); gravarJson(VISTOS, recadosVistos.por(n)); } // o recado antes do número: caindo no meio, chegar de novo é melhor que sumir
    if (como) return { como };
    if (forcar === true) entregar(t, true);
    return { como: !forcar && t.rascunho && podeEntregar(t.dados, { forcar: true, semFerramenta: semFerramenta(t) }) ? 'preso' : 'fila' };
  },
  async recadosAgora({ t: id }) {
    const t = tem(id);
    if (!podeEntregar(t.dados, { forcar: true, semFerramenta: semFerramenta(t) })) throw new Error('O terminal não está livre. O recado vai assim que ele parar.');
    entregar(t, true);
  },
  async recadosTirar({ t: id }) { const t = tem(id); if (!t.entregando) mudou(t, { recados: [] }); },
  async guardarMidia(p) { return quadro.guardarMidia(p); },
  async publicarCartao(p) {
    const projeto = p.t ? tem(p.t).dados.projeto : null;
    return quadro.gesto(doPasso(p.passo), () => quadro.publicar(p, { terminal: null, conversa: null, projeto, cwd: CASA }));
  },
  // Notas, balões e ligações são do dono: só a janela chega aqui. Ao Claude vai o que ele mandar, com o texto à vista.
  async anotar({ t: id, pasta, passo, ...p }) {
    const projeto = (pasta && [...terminais.values()].find((x) => x.dados.projeto.pasta === pasta)?.dados.projeto) || (id && terminais.get(id)?.dados.projeto) || null;
    return quadro.gesto((c) => doPasso(passo) ?? 'nota:' + c.id, () => quadro.anotar(p, projeto));
  },
  async editarNota({ id, ...p }) { quadro.gesto(p.texto === undefined ? null : 'nota:' + id, () => quadro.editar(id, p)); },
  async ligarCartoes({ de, para, rotulo, passo }) { quadro.gesto(doPasso(passo), () => quadro.ligar(de, para, rotulo)); },
  async soltarBalao({ id }) { quadro.gesto(null, () => quadro.soltarBalao(id)); return quadro.ultimo; },
  async devolverNota({ id }) { quadro.devolver(id); },
  async verPlano({ id }) { const c = quadro.achar(id), d = c.preso ? quadro.achar(c.preso) : null; return { texto: quadro.plano(id), t: (d?.terminal && terminais.has(d.terminal) && d.terminal) || null }; },
  async mandarPlano({ t, texto }) { const x = tem(t); return { como: deixarRecado(x, texto) ?? 'fila' }; },
  async moverCartao({ id, ...p }) { quadro.gesto(null, () => quadro.mover(id, p)); },
  async moverCartoes({ ids, dx, dy, setas }) { quadro.gesto(setas ? 'setas:' + ids.join() : null, () => quadro.moverVarios(ids, dx, dy)); },
  /** `foram` vazio: já estavam assim, e não há passo para desfazer. */
  async aproximarCartoes({ ids, modo }) { const foram = quadro.gesto(null, () => quadro.aproximar(ids, modo)).map(({ id, x, y }) => ({ id, x, y })); return { foram, passo: foram.length ? quadro.ultimo : null }; },
  async colapsarCartoes({ ids, em }) { const p = quadro.gesto(null, () => quadro.colapsar(ids, em)); return { id: p.id, passo: quadro.ultimo }; },
  async expandirCartoes({ ids }) { return quadro.gesto(null, () => ids.flatMap((id) => quadro.expandir(id))).map((c) => c.id); },
  /** `vazia`: a nota em que ele não escreveu nada sai sem deixar passo. */
  async tirarCartao({ id, vazia }) { quadro.gesto('nota:' + id, () => quadro.tirar(id), !!vazia); },
  async tirarCartoes({ ids }) { quadro.gesto(null, () => ids.forEach((id) => quadro.tirar(id))); return quadro.ultimo; },
  async arquivarCartoes({ ids }) { quadro.gesto(null, () => quadro.arquivar(ids)); return quadro.ultimo; },
  async desarquivarCartoes({ ids }) { return quadro.gesto(null, () => quadro.desarquivar(ids)).map((c) => c.id); },
  /** Com o painel de gasto aberto, a janela pergunta de vez em quando. */
  async pesosDoQuadro() { return quadro.pesos(paginas.pesos); },
  async copiarCartoes({ ids }) { quadro.copiar(ids); },
  async colarCartoes(p) { return quadro.gesto(null, () => quadro.colar(p)).map((c) => c.id); },
  async desfazerQuadro({ passo = null } = {}) { return quadro.desfazer(passo); },
  async refazerQuadro() { return quadro.refazer(); },
  async responderCartao({ id, ...r }) {
    const texto = quadro.responder(id, r), c = quadro.achar(id);
    // O terminal pode ter sido fechado e a conversa retomada em outro: vale a conversa.
    const t = terminais.get(c.terminal) ?? [...terminais.values()].find((x) => c.conversa && x.dados.conversa === c.conversa);
    if (!t) return { foi: null };
    deixarRecado(t, texto);
    return { foi: t.dados.id };
  },
  /** Sem recado ao terminal: não é resposta do dono. */
  async encerrarCartao({ id, ...r }) { quadro.encerrar(id, r); },
  async mandarCartao({ id, t }) { const c = quadro.achar(id), s = tem(t); deixarRecado(s, quadro.descrever({ ...c, pagina: (await arquivoDaPagina(c)) ?? c.pagina })); },
  /** Só por clique do dono: nada do quadro vai sozinho para o Covil. `medidas`: de cada imagem, na ordem, o que só a janela sabe medir. */
  async compartilharNoCovil({ id, medidas = [], capa = null }) {
    const c = quadro.achar(id);
    if (!['imagem', 'comparacao', 'pagina'].includes(c.tipo)) throw new Error('Só imagem, antes e depois e página viva vão para o Covil.');
    if (c.tipo === 'pagina' && !c.pagina) throw new Error('Esta página vem de um servidor deste computador, que o Covil não alcança. Só vai página que é um arquivo.');
    if (indoAoCovil.has(id)) throw new Error('Este cartão já está indo para o Covil.');
    indoAoCovil.add(id);
    try {
      const versao = c.versao, pagina = c.tipo === 'pagina' ? empacotar((await arquivoDaPagina(c)) ?? c.pagina) : null;
      // O projeto do convidado leva o nome dele, e quem lê lá é o grupo.
      const projeto = c.convidado && c.projeto ? { ...c.projeto, nome: c.projeto.nome.replace(/, [^,]*$/, '') } : c.projeto;
      const r = await covil.compartilhar({ ...c, projeto }, (pagina ? quadro.capaDe(capa) : quadro.imagensDo(c)).map((i, n) => {
        const m = medidas[n] ?? {}, mini = typeof m.mini === 'string' ? Buffer.from(m.mini, 'base64') : null;
        return { ...i, largura: medida(m.largura, 1, 20000, 0), altura: medida(m.altura, 1, 20000, 0), mini: mini?.length && mini.length <= 600 * 1024 ? mini : null };
      }), pagina?.html);
      // Tirado do quadro enquanto subia: lá fica, e aqui não há o que marcar.
      if (quadro.cartoes.some((x) => x.id === id)) quadro.noCovil(id, versao);
      return { ...r, faltou: pagina?.faltou.length ?? 0, comentarios: !!pagina?.comentarios };
    } finally { indoAoCovil.delete(id); }
  },
  async tirarDoCovil({ id }) { await covil.tirarDoQuadro(id); quadro.noCovil(id, null); },
  async treino() { return treino.ler(); },
  /** O botão do modo treino e a espera das Preferências. Entrar tira a voz e o ouvido da placa na hora: o treino pede 4.850 MB dela. */
  async treinoMudar({ modo, espera } = {}) {
    const antes = treino.modo; treino.mudar({ modo, espera });
    if (treino.modo !== antes) { propria.desligar(); voz.desligar(); }
    if (treino.modo && !antes) { const falta = await treino.garantir(); if (falta) { treino.mudar({ modo: false }); throw new Error(falta); } }
    paraTodos({ ev: 'treino', treino: treino.ler() });
    return treino.ler();
  },
  async vozEstado() { return { instalada: voz.instalada, propria: propria.instalada }; },
  // Ele começou a falar: o Whisper precisa da placa, que sem ela cai no modelo pior.
  async prepararVoz() { await abrirOuvido({ voz, propria }); },
  /** A janela manda a fala em frases, enquanto ele ainda fala: aqui não se troca de modelo. Quem adianta a resposta é adiantarVoz. */
  async ouvir({ arquivo, nomes = [], antes = '' }) {
    const a = somDaJanela(arquivo);
    try { const r = await passos.medir('ouvir', () => voz.pedir('transcrever', { arquivo: a, nomes: nomes.join(', ').slice(0, 400), antes: String(antes).slice(-200) }), (x) => (x?.forte === true ? 'bom' : x?.forte === false ? 'leve' : null)); guardarOuvida(a, r, { nomes, antes, aviso }); return r; } finally { rmSync(a, { force: true }); }
  },
  /** Acabou de ouvir: carrega a voz da resposta enquanto o Claude trabalha. São uns segundos. */
  async adiantarVoz({ seCouber } = {}) { if (propria.instalada && !treino.reservada && !await semLugar() && await abrirFala({ voz, propria, seCouber })) propria.pedir('preparar').catch((e) => notarFalta(e, propria)); },
  async dizer({ texto, voz: pedida, velocidade }) {
    let qual = pedida;
    return passos.medir('falar', async () => {
      if (qual === 'fay_leve') {
        const som = await dizerLeve({ voz, texto: limparTexto(texto).slice(0, 600), velocidade, arquivo: path.join(PASTA_VIVA, 'som-' + randomUUID() + '.wav'), aviso });
        if (som) return { som: som.toString('base64'), como: qual };
        qual = 'fay'; // o modelo leve não está neste computador: a original é a mesma voz
      }
      if (qual === 'fay') {
        const som = await dizerPropria({ propria, voz, texto: limparTexto(texto).slice(0, 600), velocidade, aviso, soGuardada: treino.reservada });
        if (som) return { som: som.toString('base64'), como: qual };
        qual = 'pf_dora'; // sem espaço na placa, ou neste computador ela não existe: melhor a Dora que o silêncio
      }
      const arquivo = path.join(PASTA_VIVA, 'som-' + randomUUID() + '.wav');
      try { await voz.pedir('dizer', { texto: semMarcas(limparTexto(texto)).slice(0, 600), voz: qual, velocidade, arquivo }); return { som: (await readFile(arquivo)).toString('base64'), como: qual }; } finally { rmSync(arquivo, { force: true }); }
    }, () => qual);
  },
  async gosto() { return lerGosto({ limite: 200 }); },
  async novaGravacao() { return nova(); },
  async processarGravacao({ id }) { return processar(id, voz); },
  async concluirGravacao({ id, quadros, partes, observacao }) { return { texto: concluir(id, { quadros, partes, observacao: limparTexto(observacao).slice(0, 2000) }) }; },
  async descartarGravacao({ id }) { descartar(id); },
  async apagarMomento({ id }) { apagarMomento(id); },
  async aprendizado() { return aprendiz.publico(); },
  async ligarAprendizado({ ligado }) { ligarAprendiz(ligado); return aprendiz.publico(); },
  async apagarLicao({ id }) { apagarLicao(id); return aprendiz.publico(); },
  async corrigirLicao({ id, licao }) { corrigirLicao(id, licao); return aprendiz.publico(); },
  /** Pelo botão: não espera o dia nem as vinte falas, mas espera o índice terminar. */
  async aprenderAgora() {
    indexar(); for (let i = 0; indexando && i < 480; i++) await new Promise((ok) => setTimeout(ok, 250));
    if (!lidoAte || indexando) throw new Error('Ainda estou lendo as conversas pela primeira vez. Tente daqui a pouco.');
    return { ...(await aprendiz.aprender(oBanco(), lidoAte, { agora: true })), ...aprendiz.publico() };
  },
  async memoria() {
    indexar();
    let objetivos = null; try { objetivos = readFileSync(OBJETIVOS, 'utf8'); } catch { /* ainda não escritos */ }
    return { central: CENTRAL, arquivo: OBJETIVOS, objetivos, gosto: lerGosto({ limite: 200 }), humor: momentos().reverse(), trechos: oBanco().prepare('SELECT count(*) n FROM passado').get().n };
  },
  /** As partes da Fay, lidas na hora. O texto da personalidade é o mesmo que vai na instrução dos terminais. */
  async porDentro() {
    return { passos: passos.dados, personalidade: [personaDe(vozDele(), dono().nome), !ehDora(vozDele()) && temBaiano() && TEMPERO].filter(Boolean).join('\n\n'), regras: PASTA_JEITO ? lerJeito(PASTA_JEITO).map((a) => a.titulo.split(':')[0]) : [], memoria: trechosPorTipo(oBanco()), lidoAte: lidoAte || null,
      voz: { ouve: voz.instalada, propria: propria.instalada, leve: voz.instalada && temLeve(), ouvindo: voz.ligada } };
  },
  /** A parte Cultura: referências que só valem com o sim dele. Cada mudança devolve a lista inteira, que é curta. */
  async cultura() { return culturaPublica(); },
  async culturaAprovar({ id }) { aprovarCultura(id); return culturaPublica(); },
  async culturaCorrigir({ id, ...campos }) { corrigirCultura(id, campos); return culturaPublica(); },
  async culturaApagar({ id }) { apagarCultura(id); return culturaPublica(); },
  async culturaAcrescentar(f) { acrescentarCultura(f); return culturaPublica(); },
  async culturaAjustar(p) { ajustarCultura(p); return culturaPublica(); },
  /** A aba Voz: as frases da base com o juízo dele, e quais vozes há neste computador. `como`, no dizer, conta quem falou de fato. */
  async vozBase() { return { ...juizo.ler(), vozes: { fay_leve: voz.instalada && temLeve(), fay: propria.instalada, pf_dora: voz.instalada } }; },
  async vozJulgar(p) { return juizo.julgar(p); },
  async vozFrase({ arquivo }) { return { som: juizo.som(String(arquivo)).toString('base64') }; },
  async buscarPassado({ q }) {
    indexar();
    const nomes = new Map(listarConversas().map((c) => [c.id, c]));
    return buscar(String(q), { limite: 40 }).map((x) => { const c = nomes.get(x.fonte); return { ...x, titulo: c?.titulo ?? null, pasta: c ? c.projeto || c.cwd : null }; });
  },
  async tamanho({ t: id, cols, rows }) {
    const t = tem(id);
    if (!t.pty) return;
    cols = medida(cols, 20, 500, 120); rows = medida(rows, 5, 200, 32);
    if (t.tela.cols === cols && t.tela.rows === rows) return;
    t.pty.resize(cols, rows); t.tela.resize(cols, rows);
  },
  async visto({ t: id }) { const t = tem(id); if (t.dados.estado === 'terminou' || t.dados.estado === 'erro') mudou(t, { estado: 'pronto', desde: Date.now() }); },
  async renomear({ t: id, titulo }) { mudou(tem(id), { titulo: String(titulo).trim().slice(0, 120), nomeado: !!String(titulo).trim() }); },
  async fechar({ t: id, prazo }) {
    const t = tem(id), lugar = [...terminais.keys()].indexOf(id);
    const encerrar = () => { fechando.delete(id); if (t.pty) { const p = t.pty; p.kill('SIGHUP'); setTimeout(() => { if (t.pty === p) p.kill('SIGKILL'); }, 4000).unref(); } };
    prazo = medida(prazo, 0, 30000, 0);
    terminais.delete(id);
    if (prazo) fechando.set(id, { t, lugar, relogio: setTimeout(encerrar, prazo) }); else encerrar();
    paraTodos({ ev: 'sumiu', t: id }); guardar();
  },
  async desfazerFechar({ t: id }) {
    const f = fechando.get(id);
    if (!f) throw new Error('O terminal já foi encerrado. A conversa está em Retomar conversa.');
    clearTimeout(f.relogio); fechando.delete(id);
    const l = [...terminais]; l.splice(f.lugar, 0, [id, f.t]); terminais.clear(); for (const [k, v] of l) terminais.set(k, v);
    mudou(f.t, {});
  },
  async ajustarProjeto({ pasta, nome, cor }) {
    const p = projetos.ajustar(pasta, { nome, cor });
    for (const t of terminais.values()) if (t.dados.projeto.pasta === pasta) mudou(t, { projeto: p });
    return p;
  },
  /** Cada frase dela chega por evento, com o número da vez; a janela ignora a vez que ele interrompeu. */
  async conversar({ texto, n }, cliente) {
    const limpo = limparTexto(texto); if (!limpo) throw new Error('Não ouvi nada.');
    // O tempo de pensar é até a primeira frase: é o que ele espera calado.
    let primeira; const comecou = new Promise((ok) => { primeira = ok; });
    const fala = conversa.falar(limpo, (frase) => { primeira(); enviarLinha(cliente, { ev: 'conversa', n, frase }); });
    passos.medir('pensar', () => Promise.race([comecou, fala])).catch(() => {}); // quem diz o erro é a linha de baixo
    await fala;
  },
  async pedidoDaConversa() {
    const { projeto, pedido } = await conversa.virarPedido(), p = projeto && projetos.listar().find((x) => x.nome.toLowerCase() === projeto.toLowerCase());
    return { pedido, pasta: p?.pasta ?? null, nome: p?.nome ?? null };
  },
  async covil() { return covil.publico(); },
  /** A janela mostra cada uma por `espera` segundos e só então pede para mandar. Sem janela, nada sai. */
  async perolas() { return covil.perolas; },
  async perolaMandar({ id }) { return covil.mandarPerola(id); },
  async perolaSegurar({ id }) { covil.segurarPerola(id); },
  async termux() { return termux.publico(); },
  async ajustarTermux(a) { return termux.ajustar(a ?? {}); },
  async ajustarCovil(a) { return covil.ajustar(a); },
  async pausarConversa() { conversa.parar(); },
  async novaConversa() { conversa.esquecer(); },
  /** O que já se sabe da cota vem no "estado"; isto relê, e a novidade chega por evento. */
  async lerUso() { await uso.ler(); return uso.dados; },
  async maquina() { return maquina(); },
  /** A janela diz o próprio número: o Electron reescreve a linha de comando e apaga o ambiente, e de fora não se sabe de quem ela é. */
  async souJanela({ pid }, c) { if (Number.isInteger(pid) && pid > 1) c.janela = pid; aoAcharIlegivel(dizerIlegivel); },
  /** Quem consome: tokens por projeto e o computador por parte. A janela pede de tempo em tempo, só com o painel à vista. */
  async consumo() {
    // A primeira conta lê semanas de conversa e leva segundos: as partes não esperam por ela.
    const [m] = await Promise.all([partes.medir(), Promise.race([uso.contar(30000), new Promise((ok) => setTimeout(ok, 1500))])]), o = uso.origem;
    const nomes = new Map(projetos.listar().map((p) => [p.pasta, p]));
    return { ...m, contando: !o && uso.contando, tokens: o && { ...o, projetos: o.projetos.map((p) => ({ ...p, nome: p.pasta ? nomes.get(p.pasta)?.nome ?? projetos.nomePadrao(p.pasta) : 'Provas e rascunhos', cor: nomes.get(p.pasta)?.cor ?? null })) } };
  },
  /** O computador: só a janela pede, e toda ação daqui vem de clique com o comando à vista. */
  async discoResumo(a) { return disco.resumo(a ?? {}); },
  async discoPasta(a) { return disco.pasta(a ?? {}); },
  async discoArquivos(a) { return disco.arquivos(a ?? {}); },
  async discoApagar(a) { return disco.apagar(a ?? {}); },
  async discoEsvaziar() { return disco.esvaziar(); },
  async discoLimpar(a) { return disco.limpar(a ?? {}); },
  async discoJogo(a) { return disco.jogo(a ?? {}); },
  async discoPrograma(a) { return disco.programa(a ?? {}); },
  async processos() { return processos.medir(); },
  /** O modo Imagens. Gerar gasta a cota do dono: só a janela chega aqui, e sempre por clique. */
  async imagens() { return imagens.publico(); },
  async imagensAcrescentar(p) { return imagens.acrescentar(p ?? {}); },
  async imagensEditar({ id, ...p }) { imagens.editar(id, p); },
  async imagensReferencia({ id, ...p }) { imagens.referencia(id, p); },
  async imagensSugestao({ id, ...p }) { imagens.sugestao(id, p); },
  async imagensTirar({ id }) { imagens.tirar(id); },
  async imagensDevolver({ id }) { imagens.devolver(id); },
  async imagensAprovar({ id, arquivo = null }) { return imagens.aprovar(id, arquivo); },
  async imagensOrdem({ ids }) { imagens.ordenar([ids].flat()); },
  async imagensGerar({ ids }) { return imagens.gerar([ids].flat()); },
  // Gastar é do clique na janela (regra 1): voz, terminal e celular não chegam aqui.
  async imagensPagar({ ids, ate }, c) { if (!c.janela) throw new Error('Pagar é só pela janela da FAY.'); return imagens.pagar([ids].flat(), ate); },
  async imagensPaga(p, c) { if (!c.janela) throw new Error('Isso se muda só pela janela da FAY.'); imagens.ajustarPaga(p ?? {}); },
  async imagensCancelar({ id }) { imagens.cancelar(id); },
  async imagensContinuar() { imagens.continuar(); },
  async imagensAjustar(p) { imagens.ajustar(p ?? {}); },
  /** O modo Vozes. O que gasta crédito, ou mexe na conta dele no ElevenLabs, só pela janela e por clique. */
  async vozes() { return vozes.publico(); },
  async vozesAcrescentar(p) { return vozes.acrescentar(p ?? {}); },
  async vozesEditar({ id, ...p }) { vozes.editar(id, p); },
  async vozesTirar({ id }) { vozes.tirar(id); },
  async vozesDevolver({ id }) { vozes.devolver(id); },
  async vozesAprovar({ id, arquivo = null }) { return vozes.aprovar(id, arquivo); },
  async vozesPersonagem({ id, ...p }) { vozes.ajustar(id, p); },
  async vozesCancelar({ id = null } = {}) { if (id) vozes.cancelar(id); else vozes.pararTudo(); },
  async vozesConta() { await vozes.lerConta(); },
  async vozesDaConta() { return vozes.vozes(); },
  async vozesAmostra({ id }) { return vozes.amostra(id); },
  async vozesChave({ chave }, c) { soJanela(c); await vozes.porChave(chave); },
  async vozesGerar({ ids, ate }, c) { soJanela(c); return vozes.gerar([ids].flat(), ate); },
  async vozesCriar({ id, ...p }, c) { soJanela(c); return vozes.criar(id, p); },
  async vozesGuardar({ id, ...p }, c) { soJanela(c); await vozes.guardar(id, p); },
  async encerrarPrograma(a) { return processos.encerrar(a ?? {}); },
  /** O painel de agentes. A janela pede de 2 em 2 s, só aberta: fechada, nenhuma conversa é lida. */
  async arvoreDeAgentes() { return arvore.ler([...terminais.values()].filter((t) => t.dados.tipo === 'claude' && t.dados.conversa).map((t) => ({ id: t.dados.id, conversa: t.dados.conversa }))); },
  async falasDoSubagente({ t, id }) { return arvore.falas(terminais.get(t)?.dados.conversa, String(id)); },
  async souCelular({ olhando: o = false } = {}, c) { c.celular = true; c.olhando = !!o; },
  /** Vem de toque do dono no celular, com o pedido inteiro à vista. Quem responder primeiro, aqui ou lá, vale. */
  async responderPermissao({ t: id, id: qual, permitir, respostas }) {
    const t = tem(id), p = t.abertas?.get(qual);
    if (!p) throw new Error('Esse pedido já foi respondido.');
    const saida = decisao(p.ev, { permitir, respostas });
    t.abertas.delete(qual); p.res.end(JSON.stringify(saida));
    const permissoes = t.dados.permissoes.filter((x) => x.id !== qual);
    mudou(t, permissoes.length ? { permissoes } : { permissoes, estado: 'trabalhando', motivo: '', espera: null, desde: Date.now() });
  },
  /** A cópia das Preferências: elas moram na janela, e sumiam com o perfil do Electron (vistoria de 26/12/2026, M7). Quem confere cada campo é ela. */
  async preferencias() { const d = lerJson(PREFERENCIAS, null); return d?.p && typeof d.p === 'object' ? { p: d.p, voltou: d.voltou === true } : null; },
  async preferenciasGuardar({ p } = {}) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || JSON.stringify(p).length > 256e3) throw new Error('Preferências fora do formato.');
    const era = ehDora(vozDele('vozConversa')), baiano = temBaiano(); gravarJson(PREFERENCIAS, { quando: Date.now(), p });
    if (era !== ehDora(p.vozConversa) || baiano !== temBaiano()) conversa.trocarJeito();
  },
  /** O número de cada janela aberta: quem a reabre confere aqui que ela veio. */
  async janelas() { return [...clientes].map((c) => c.janela).filter(Boolean); },
  /** O que a janela está fazendo e um reinício cortaria: gravação, microfone, fala. Some com ela. */
  async janelaEmUso({ quais = [] } = {}, c) { c.emUso = Object.keys(DA_JANELA).filter((k) => quais.includes?.(k)); },
  /** O que falta para poder fechar. Quem pergunta com `segurar` prende a fila de imagens enquanto estiver ligado, e só quando nada mais segura. */
  async emUso({ soJanela = false, segurar = false } = {}, c) {
    const u = emUso({ terminais: [...terminais.values()].map(publico), janela: [...clientes].flatMap((x) => x.emUso ?? []), imagem: imagens.gerando, fala: vozes.gerando, soJanela });
    const antes = !!c.segura; c.segura = !!segurar && u.soImagem; if (antes && !c.segura) { imagens.andar(); vozes.andar(); }
    return u;
  },
  async encerrar() { setTimeout(sair, 50); },
};

// ---------- sessões abertas em outros terminais ----------
/** Voz, terminal e celular não gastam: só a janela, onde o valor está escrito no botão. */
function soJanela(c) { if (!c?.janela) throw new Error('Isso gasta crédito ou mexe na conta: só pela janela da FAY.'); }
let vendo = null;
/** `deJa`: não aproveita uma consulta que começou antes. Devolve os terminais daqui cujo estado veio nela; se falhou, nenhum. */
function verExternas(deJa = false) {
  if (deJa && vendo) return vendo.then(() => verExternas());
  return (vendo ??= new Promise((ok) => {
    execFile(CLAUDE, ['agents', '--json'], { timeout: 8000, env: ambienteLimpo(process.env), cwd: CASA }, (erro, saida) => {
      vendo = null;
      const vistos = new Set();
      let lista;
      try { lista = JSON.parse(saida); } catch { aviso('não li as sessões de fora:', erro?.message || 'resposta estranha'); return ok(vistos); }
      if (!Array.isArray(lista)) return ok(vistos);
      const meus = new Map(todosVivos().filter((t) => t.pty && t.dados.conversa).map((t) => [t.dados.conversa, t]));
      const pids = new Map(todosVivos().filter((t) => t.pty && t.dados.puro).map((t) => [t.pty.pid, t]));
      const fora = [];
      for (const s of lista) {
        if ([conversa, ...Object.values(conversasDoCovil)].some((c) => c.ids.has(s.sessionId))) continue;
        const t = pids.get(s.pid) ?? meus.get(s.sessionId);
        if (!t) { fora.push({ conversa: s.sessionId, nome: s.name || 'Sem nome', cwd: s.cwd, status: s.status || s.state || '' }); continue; }
        vistos.add(t);
        // No puro, um /clear troca a conversa sem avisar: vale a do processo.
        const corrige = t.dados.puro ? { ...(s.sessionId !== t.dados.conversa && { conversa: s.sessionId }), ...estadoPuro(t.dados, s.status) } : conferirParado(t.dados, s.status);
        const titulo = !t.dados.nomeado && s.name && s.name !== t.dados.titulo && s.name !== nomeRemoto(t.dados) ? { titulo: s.name } : null;
        if ((corrige && Object.keys(corrige).length) || titulo) mudou(t, { ...titulo, ...corrige });
      }
      if (JSON.stringify(fora) !== JSON.stringify(externas)) { externas = fora; paraTodos({ ev: 'externas', externas }); }
      ok(vistos);
    });
  }));
}
// 4 s, e só com a janela aberta: cada consulta custa 70 ms de um processo (medido em 22/12/2026).
// O puro com recado na fila também conta: sem isto, o que ele mandou do celular ao sair ficava parado até alguém olhar.
const puroEspera = () => todosVivos().some((t) => t.pty && t.dados.puro && t.dados.recados?.length);
setInterval(() => { if (olhando() || puroEspera()) verExternas(); }, 4000).unref();
const termux = new Vigia({ aviso, aoMudar: (m) => paraTodos({ ev: 'termux', m }), aberto: () => [...terminais.values(), ...[...fechando.values()].map((x) => x.t)].some((t) => t.dados.tipo === TERMUX && t.pty), abrir: () => acoes.abrir({ pasta: CASA, tipo: TERMUX }) });
setInterval(() => termux.passo(), 15000).unref(); setTimeout(() => termux.passo(), 3000).unref();
setInterval(() => { if (olhando() && treino.mudou()) paraTodos({ ev: 'treino', treino: treino.ler() }); }, 3000).unref();
// O treino mora num serviço à parte e não volta sozinho depois de reiniciar o computador: quem o religa é a FAY.
if (!process.env.FAY_DIR) treino.garantir().then((falta) => { if (falta && treino.modo) aviso('treino:', falta); }).catch(() => {});

// ---------- soquetes ----------
/** Segura a resposta do gancho até o dono tocar no celular, ou até a pergunta ser respondida no computador. */
function perguntarAoCelular(t, partes, total, res) {
  if (!t?.pty || total >= 8e6 || ![...clientes].some((c) => c.celular)) return res.end();
  let ev; try { ev = JSON.parse(Buffer.concat(partes)); } catch { return res.end(); }
  const id = randomUUID().slice(0, 8), p = pedidoDePermissao(id, ev);
  (t.abertas ??= new Map()).set(id, { ev, res });
  res.on('close', () => { if (t.abertas.delete(id)) mudou(t, { permissoes: (t.dados.permissoes ?? []).filter((x) => x.id !== id) }); });
  mudou(t, { ...aplicarGancho(t.dados, ev), permissoes: [...(t.dados.permissoes ?? []), p] });
}
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** Os soquetes de um terminal de convidado: quem fala é sempre ele, diga o que disser o endereço. Só evento, permissão e publicar imagem. */
function portasDoConvidado(t) {
  const { id, convidado } = t.dados;
  const publicarDele = (a) => {
    const ler = (c) => { const b = imagemDeDentro(convidado, c); if (['svg', null].includes(tipoDaImagem(Buffer.from(b, 'base64')))) throw new Error('Valem PNG, JPG, GIF e WebP.'); return b; };
    if (!['imagem', 'comparacao', 'paleta', 'texto'].includes(a.tipo)) throw new Error('Tipo de cartão: imagem, comparacao, paleta ou texto.');
    const { titulo, tipo, nota, cores, texto, substitui } = a, d = t.dados;
    return quadro.publicar({ titulo, tipo, nota, cores, texto, substitui, ...(['imagem', 'comparacao'].includes(tipo) && { bytes: ler(a.caminho) }), ...(tipo === 'comparacao' && { bytes2: ler(a.caminho_depois) }) }, { terminal: id, conversa: null, projeto: d.projeto, cwd: d.cwd, convidado });
  };
  const mcpDele = net.createServer((c) => {
    c.on('error', () => {}); let primeira = false, veio = 0;
    c.on('data', (b) => { if ((veio += b.length) > 4e6) c.destroy(); }); // linha sem fim encheria a memória de quem segura os terminais
    c.on('data', function comeco(b) { const i = b.indexOf(10); if (primeira || i < 0) return c.destroy(); primeira = true; c.off('data', comeco); lerLinhas(c, async (m) => { const r = await atender(m, { publicarDoConvidado: publicarDele, versao: VERSAO }); if (r) enviarLinha(c, r); }); if (b.length > i + 1) c.emit('data', b.subarray(i + 1)); });
  });
  return abrirPortas(id, { ganchos: http.createServer((req, res) => receberGancho(req, res, id)), mcp: mcpDele });
}
const ganchos = http.createServer((req, res) => receberGancho(req, res));
function receberGancho(req, res, dele = null) {
  const partes = []; let total = 0;
  req.on('data', (b) => { total += b.length; if (total < 8e6) partes.push(b); });
  req.on('end', () => {
    const [, id, qual] = dele ? ['', dele, req.url === '/permissao' ? 'permissao' : ''] : req.url.split('/'), t = terminais.get(id) ?? fechando.get(id)?.t;
    if (qual === 'permissao') return void perguntarAoCelular(t, partes, total, res);
    res.end();
    if (!t?.pty || total >= 8e6) return;
    try {
      const ev = JSON.parse(Buffer.concat(partes)); if (dele && !UUID.test(ev.session_id)) delete ev.session_id;
      if (qual === 'agente') { if (Array.isArray(ev.ultimas)) t.ultimas = ev.ultimas; const m = ficha(t.dados.tipo)?.ler?.(t.dados, ev) ?? {}; if (t.dados.estado === 'iniciando' && m.estado) t.rascunho = false; if (Object.entries(m).some(([k, v]) => t.dados[k] !== v)) mudou(t, m); return; }
      if (qual === 'linha') { const c = uso.linha(ev); if (c.modelo !== t.dados.modelo || c.cheio !== t.dados.cheio) mudou(t, c); return; }
      // Tecla dada antes de a sessão começar foi para a pergunta de confiança, e não para o campo. Contada como
      // rascunho, ela prendia todo recado seguinte.
      if (ev.hook_event_name === 'SessionStart' && t.dados.estado !== 'pronto') t.rascunho = false;
      t.emCurso = emCurso(t.emCurso, ev); if (ev.hook_event_name === 'UserPromptSubmit') t.pedidos = (t.pedidos ?? 0) + 1;
      mudou(t, aplicarGancho(t.dados, ev));
    } catch (e) { aviso('gancho ilegível', e.message); }
  });
}
const servidor = net.createServer((c) => {
  clientes.add(c);
  const largar = () => { if (!clientes.delete(c)) return; for (const t of terminais.values()) t.ouvintes.delete(c); if (c.segura) { imagens.andar(); vozes.andar(); } };
  c.on('close', largar); c.on('error', largar);
  lerLinhas(c, async (m) => {
    try {
      if (!Object.hasOwn(acoes, m.op)) throw new Error('Pedido desconhecido.');
      const r = await acoes[m.op](m.a || {}, c);
      enviarLinha(c, { id: m.id, r: r ?? null });
    } catch (e) { enviarLinha(c, { id: m.id, erro: e.message }); }
  });
  verExternas();
});

/** O agente fala no meio do trabalho. Com folga entre uma e outra, para um que narre tudo não virar rádio. */
const faladas = new Map(), FOLGA_DA_FALA = 20000;
function falarPeloAgente(d, texto) {
  const dito = paraFalar(limparTexto(texto), 300, 4);
  if (!dito) throw new Error('Não há nada para dizer.');
  if (!olhando()) throw new Error('A janela da FAY está fechada: ele não ouviria. Diga no texto da resposta.');
  if (Date.now() - (faladas.get(d.id) ?? 0) < FOLGA_DA_FALA) throw new Error('Você acabou de falar com ele. Junte o que falta e diga depois, ou no fim.');
  faladas.set(d.id, Date.now()); paraTodos({ ev: 'fala', t: d.id, texto: dito });
  return 'Entregue à janela, que fala se a voz dele estiver ligada. Siga com o trabalho.';
}
const mcp = net.createServer((c) => {
  let id = null;
  c.on('error', () => {});
  // A primeira linha é o código do terminal; daí em diante, o protocolo.
  c.once('data', (b) => {
    const i = b.indexOf(10);
    if (i < 0) return c.destroy();
    id = b.subarray(0, i).toString();
    const ctx = { perola: (t) => { const p = covil.guardarPerola(t); if (p) paraTodos({ ev: 'perola', p }); }, terminal: () => tem(id), soBusca: id === 'conversa', falar: falarPeloAgente, quadro, imagens, vozes, extras, versao: VERSAO, jeito: id !== 'conversa' && PASTA_JEITO && existsSync(PASTA_JEITO) ? PASTA_JEITO : null, objetivos: OBJETIVOS && existsSync(OBJETIVOS) ? OBJETIVOS : null };
    lerLinhas(c, async (m) => { const r = await atender(m, ctx); if (r) enviarLinha(c, r); });
    if (b.length > i + 1) c.emit('data', b.subarray(i + 1));
  });
});

const PRAZO_DE_SAIR = 3000;
function sair() {
  if (saindo) return;
  // Sem poder gravar (disco cheio, pasta apagada) ainda assim sai: antes a falha prendia o núcleo vivo (22/12/2026).
  try { guardarJa(); } catch (e) { aviso('não gravei a lista ao sair:', e.message); }
  saindo = true;
  voz.desligar(); propria.desligar(); indexando?.kill(); conversa.parar(); covil.desligar(); imagens.desligar(); vozes.desligar();
  const ptys = todosVivos().map((t) => t.pty).filter(Boolean), vivo = (p) => { try { process.kill(p.pid, 0); return true; } catch { return false; } };
  for (const p of ptys) p.kill('SIGHUP');
  for (const s of [SOQUETE, SOQUETE_GANCHOS, SOQUETE_MCP]) rmSync(s, { force: true });
  for (const c of clientes) c.end(); // quem está ligado já pode procurar o próximo núcleo
  // Quem ignora o pedido sobrevivia ao núcleo, solto e sem ninguém para vê-lo (vistoria de 25/12/2026).
  const desde = Date.now(), ver = setInterval(() => {
    const ficam = ptys.filter(vivo), passou = Date.now() - desde;
    if (ficam.length && passou < PRAZO_DE_SAIR) return;
    for (const p of ficam) { aviso('não saiu quando pedi, e encerrei:', p.pid); try { process.kill(-p.pid, 'SIGKILL'); } catch { try { process.kill(p.pid, 'SIGKILL'); } catch { /* saiu agora */ } } }
    if (passou >= 300) { clearInterval(ver); setTimeout(() => process.exit(0), ficam.length ? 100 : 0); }
  }, 100);
}
process.on('SIGTERM', sair); process.on('SIGINT', sair);

/** Um de antes da trava ainda pode ter subido nesse meio; o soquete que ninguém atende é resto de queda. */
if (await atende()) { aviso('já há um núcleo'); process.exit(0); }
for (const s of [SOQUETE, SOQUETE_GANCHOS, SOQUETE_MCP]) rmSync(s, { force: true });
await new Promise((ok) => ganchos.listen(SOQUETE_GANCHOS, ok));
await new Promise((ok) => mcp.listen(SOQUETE_MCP, ok));
await new Promise((ok) => servidor.listen(SOQUETE, ok));
for (const s of [SOQUETE, SOQUETE_GANCHOS, SOQUETE_MCP]) chmodSync(s, 0o600);
aviso('núcleo', VERSAO, 'pid', process.pid);
covil.ligar();
// O processo do celular é que avisa com a janela fechada, e só ela o erguia: se caísse, os avisos paravam calados (vistoria de 26/12/2026).
// Só ergue o que falta. Trocar o antigo é da janela: dois trocando ao mesmo tempo deixariam dois vivos.
const VIGIA_DO_CELULAR = Number(process.env.FAY_VIGIA_CELULAR) || (process.env.FAY_DIR ? 0 : 60000);
if (VIGIA_DO_CELULAR) setInterval(async () => {
  if (saindo || !lerJson(path.join(PASTA_CONFIG, 'celular.json'), {})?.aparelhos?.length) return;
  try { (await conectar({ soquete: SOQUETE_CELULAR, programa: './celular.mjs' })).fechar(); } catch (e) { aviso('não ergui o processo do celular:', e.message); }
}, VIGIA_DO_CELULAR).unref();
// Desligado com o núcleo fora: o pedido ficou anotado pelo processo do celular, que pode nem estar mais de pé.
for (const id of [lerJson(path.join(PASTA_CONFIG, 'celular.json'), {})?.desligados ?? []].flat()) acoes.encerrarConvidado({ convidado: id }).catch((e) => aviso('encerrar o convidado desligado:', e.message));
const VIGIA_DO_ESPACO = Number(process.env.FAY_VIGIA_ESPACO) || 60000;
setInterval(async () => {
  for (const id of new Set(todosVivos().filter((t) => t.dados.convidado && t.pty).map((t) => t.dados.convidado))) {
    if (!(await passouDoTeto(id).catch(() => false))) continue;
    const { nome } = fichaDoConvidado(id); for (const t of todosVivos()) if (t.dados.convidado === id) t.pty?.kill('SIGHUP');
    paraTodos({ ev: 'recado', texto: `O convite de ${nome} passou do espaço e parou. O trabalho está guardado; apague o que sobra na cópia, ou o convite inteiro nas Preferências.` });
  }
}, VIGIA_DO_ESPACO).unref();
sincronizarMemorias(); // o que o outro computador mandou enquanto este estava desligado
