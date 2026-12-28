// O núcleo de verdade, com pty de verdade e um claude de mentira, numa pasta descartável.
import './casa.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-'));
const pasta = path.join(dir, 'raiz', 'projeto com ação');
mkdirSync(pasta, { recursive: true });
const fichaDe = (id, nome, estado) => ({ id, quando: 1, mudou: 1, nome, de: 'Yu Yu Hakusho', oque: 'referência ' + nome, graca: '', cabe: '', fonte: '', estado });
writeFileSync(path.join(dir, 'cultura.json'), JSON.stringify([fichaDe('a', 'O suco de laranja do Toguro', 'vale'), fichaDe('b', 'ainda na fila', 'fila')]));
Object.assign(process.env, { FAY_DIR: dir, FAY_RAIZES: path.join(dir, 'raiz'), CLAUDE_CONFIG_DIR: path.join(dir, 'claude'),
  FAY_CLAUDE: fileURLToPath(new URL('./claude-falso.sh', import.meta.url)), FAY_OPENCODE: fileURLToPath(new URL('./opencode-falso.sh', import.meta.url)), FAY_AGY: fileURLToPath(new URL('./agy-falso.sh', import.meta.url)), FAY_PASTA_AGY: path.join(dir, 'agy'), CLAUDECODE: '1' });
const { conectar } = await import('../nucleo/cliente.mjs'), { criarVistos, ficouNoCampo, mexeuNoCampo } = await import('../nucleo/recados.mjs');

const eventos = [];
let c = await conectar({ aoEvento: (e) => eventos.push(e) });
const espere = async (f, oque) => { for (let i = 0; i < 100; i++) { const r = await f(); if (r) return r; await new Promise((ok) => setTimeout(ok, 50)); } assert.fail('não chegou: ' + oque); };
const ver = async (id) => (await c.pedir('estado')).terminais.find((t) => t.id === id);
const noEstado = (id, e) => espere(async () => { const t = await ver(id); return t?.estado === e && t; }, e);
const tela = async (id) => (await c.pedir('ligar', { t: id })).foto;
after(async () => { try { await c.pedir('encerrar'); } catch { /* já caiu */ } await new Promise((ok) => setTimeout(ok, 500)); rmSync(dir, { recursive: true, force: true }); });

let id;
test('abre, digita, avisa que terminou e marca como visto', async () => {
  const t = await c.pedir('abrir', { pasta }); id = t.id;
  assert.equal(t.projeto.nome, 'projeto com ação'); assert.match(t.projeto.cor, /^#/);
  await noEstado(id, 'pronto');
  await c.pedir('escrever', { t: id, d: 'coração\r' });
  assert.equal((await noEstado(id, 'terminou')).motivo, 'Feito, conferido e no ar.');
  const foto = await tela(id);
  assert.match(foto, /ação: coração/); assert.doesNotMatch(foto, /ANINHADO/);
  assert.match(foto, /remoto: projeto com ação, \S/, 'abre com Remote Control, dizendo de qual computador é'); assert.match(foto, /memória: undefined/, 'sem a memória comum, o Claude guarda como sempre');
  assert.match(foto, /cultura: 1 aprovada, 0 da fila/, 'a referência aprovada entra na instrução, e a da fila não');
  await c.pedir('visto', { t: id }); await noEstado(id, 'pronto');
});
test('permissão entra na espera com o comando e sai quando respondida', async () => {
  await c.pedir('escrever', { t: id, d: 'permissao\r' });
  assert.equal((await noEstado(id, 'espera')).motivo, 'Bash: npm run deploy');
  await c.pedir('visto', { t: id });
  assert.equal((await ver(id)).estado, 'espera', 'olhar não responde a permissão');
  await c.pedir('escrever', { t: id, d: 'sim\r' }); await noEstado(id, 'terminou');
});
test('Enter engolido pelo Claude é apertado de novo, e só com o recado ainda no campo', async () => {
  assert.ok(ficouNoCampo(['❯ antigo', '  resposta', '❯ Quero um painel novo,', '  com lista'], 'Quero um painel novo, com lista')); assert.ok(ficouNoCampo(['❯ [Pasted text #1 +40 lines]'], 'x'));
  assert.ok(!ficouNoCampo(['❯ '], 'Quero')); assert.ok(!ficouNoCampo(['❯ 1. Yes', '  2. No'], 'Quero')); assert.ok(!ficouNoCampo(['❯ Quero', '❯ '], 'Quero'));
  assert.ok(!ficouNoCampo(['❯ 1. Yes'], '1')); assert.ok(ficouNoCampo(['❯ ok'], 'ok')); assert.ok(!ficouNoCampo([], 'Quero'));
  const t = await c.pedir('abrir', { pasta }); await noEstado(t.id, 'pronto'); await c.pedir('escrever', { t: t.id, d: 'lerdo\r' }); await noEstado(t.id, 'terminou');
  await c.pedir('recado', { t: t.id, texto: 'pinte a borda' }); await espere(async () => /ação: pinte a borda/.test(await tela(t.id)), 'o recado de verdade'); await espere(async () => !(await ver(t.id)).recados?.length, 'fila vazia');
  await c.pedir('fechar', { t: t.id });
});
test('foto mais dados novos dão a saída inteira, sem falta nem repetição', async () => {
  const s = await c.pedir('abrir', { pasta, tipo: 'shell' });
  await c.pedir('escrever', { t: s.id, d: 'for i in $(seq 1 3000); do echo "n$i;"; done; echo FIM$((1+1))\r' });
  await new Promise((ok) => setTimeout(ok, 15));
  const antes = eventos.length;
  const { foto } = await c.pedir('ligar', { t: s.id });
  await espere(() => (foto + eventos.slice(antes).filter((e) => e.t === s.id && e.ev === 'dados').map((e) => e.d).join('')).includes('FIM2'), 'o fim');
  const tudo = foto + eventos.slice(antes).filter((e) => e.t === s.id && e.ev === 'dados').map((e) => e.d).join('');
  for (let i = 1; i <= 3000; i++) assert.equal(tudo.split('n' + i + ';').length, 2, 'linha ' + i);
  await c.pedir('fechar', { t: s.id }); assert.equal(await ver(s.id), undefined);
});
test('o mesmo recado mandado de novo, porque a resposta se perdeu, entra uma vez só', async () => {
  const v = criarVistos(['a', 'b'], 2); assert.ok(v.tem('a')); assert.deepEqual(v.por('c'), ['b', 'c']); assert.ok(!v.tem('a'));
  const t = await c.pedir('abrir', { pasta }), n = 'numero-de-teste-1'; await noEstado(t.id, 'pronto');
  await c.pedir('recado', { t: t.id, texto: 'uma vez só', n }); assert.equal((await c.pedir('recado', { t: t.id, texto: 'uma vez só', n })).como, 'repetido');
  await noEstado(t.id, 'terminou'); await espere(async () => !(await ver(t.id)).recados?.length, 'fila vazia'); assert.equal((await c.pedir('recado', { t: t.id, texto: 'uma vez só', n })).como, 'repetido', 'mesmo depois de entregue');
  assert.equal((await tela(t.id)).split('ação: uma vez só').length, 2); assert.deepEqual(JSON.parse(readFileSync(path.join(dir, 'recados-vistos.json'), 'utf8')), [n], 'e o núcleo novo também lembra');
  await c.pedir('recado', { t: t.id, texto: 'sem número' }); await espere(async () => /ação: sem número/.test(await tela(t.id)), 'sem número segue valendo'); await c.pedir('fechar', { t: t.id });
});
test('o Enter que esperava uma ferramenta não manda o que ele começou a digitar', async () => {
  for (const [d, vale] of [['\r', 'enviou'], ['a', 'escreveu'], ['\x1b[I', null], ['\x1b[<0;1;1M', null], ['\x1b[A', 'escreveu'], ['\x1b[200~oi\x1b[201~', 'escreveu'], ['\x15', 'enviou']]) assert.equal(mexeuNoCampo(null, d), vale, JSON.stringify(d));
  assert.equal(mexeuNoCampo('enviou', 'a'), 'enviou'); assert.equal(mexeuNoCampo('escreveu', '\r'), 'enviou');
  const t = await c.pedir('abrir', { pasta }); await noEstado(t.id, 'pronto'); await c.pedir('escrever', { t: t.id, d: 'ferramenta\r' }); await espere(async () => /pensando/.test(await tela(t.id)), 'sem ferramenta em curso');
  await c.pedir('recado', { t: t.id, texto: 'pinte a borda' }); await new Promise((ok) => setTimeout(ok, 400)); assert.doesNotMatch(await tela(t.id), /ouvi:/, 'com a ferramenta em curso o Enter espera');
  await c.pedir('escrever', { t: t.id, d: '\r' }); await espere(async () => /ouvi: pinte a borda/.test(await tela(t.id)), 'ele mesmo apertou Enter');
  await c.pedir('escrever', { t: t.id, d: 'apague a pasta ve' }); await noEstado(t.id, 'terminou'); await new Promise((ok) => setTimeout(ok, 1200));
  assert.doesNotMatch(await tela(t.id), /ação: apague a pasta ve/); await espere(async () => !(await ver(t.id)).recados?.length, 'o recado saiu da fila'); await c.pedir('fechar', { t: t.id });
});
test('terminal novo não carrega o comando dos que já estavam abertos, e `yes | head` acaba', async () => {
  const um = await c.pedir('abrir', { pasta, tipo: 'shell' }), s = await c.pedir('abrir', { pasta, tipo: 'shell' });
  await c.pedir('escrever', { t: s.id, d: `yes | head -1; echo "herdados=$(ls -l /proc/$$/fd | grep -c ptmx)."; echo "ignora=$(awk '/SigIgn/{print $2}' /proc/$$/status)."; echo FIM$((1+1))\r` }); await espere(async () => (await tela(s.id)).includes('FIM2'), 'o fim');
  const x = await tela(s.id); assert.match(x, /herdados=0\./); assert.ok(!(parseInt(x.match(/ignora=([0-9a-f]+)\./)[1], 16) & 0x1000), 'SIGPIPE ignorado');
  await c.pedir('fechar', { t: um.id }); await c.pedir('fechar', { t: s.id });
});
test('fechar com prazo some na hora, desfaz no mesmo lugar e, passado o prazo, encerra', async () => {
  const s = await c.pedir('abrir', { pasta, tipo: 'shell' }); await c.pedir('abrir', { pasta, tipo: 'shell' }).then((x) => c.pedir('fechar', { t: x.id }));
  await c.pedir('escrever', { t: s.id, d: 'echo $$ > pid; echo VIVO$((1+1))\r' }); await espere(async () => (await tela(s.id)).includes('VIVO2'), 'terminal');
  const pid = +readFileSync(path.join(pasta, 'pid'), 'utf8'), vive = () => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const ordem = async () => (await c.pedir('estado')).terminais.map((t) => t.id), antes = await ordem();
  await c.pedir('fechar', { t: s.id, prazo: 5000 }); assert.equal(await ver(s.id), undefined); assert.ok(vive(), 'encerrou antes do prazo');
  await c.pedir('desfazerFechar', { t: s.id }); assert.deepEqual(await ordem(), antes); assert.match(await tela(s.id), /VIVO2/);
  await c.pedir('fechar', { t: s.id, prazo: 200 }); await espere(() => !vive(), 'fim do processo');
  await assert.rejects(c.pedir('desfazerFechar', { t: s.id }), /já foi encerrado/); assert.deepEqual(await ordem(), antes.filter((x) => x !== s.id));
});
test('o recado falado chega marcado ao agente, e o dono não vê a marca; o escrito vai sem ela', async () => {
  const { FALADO } = await import('../nucleo/marcas.mjs'), t = await c.pedir('abrir', { pasta }); await noEstado(t.id, 'pronto');
  const junta = async () => (await tela(t.id)).replace(/\s+/g, ' ');
  await c.pedir('recado', { t: t.id, texto: 'Sim, pode publicar.', falado: true }); await espere(async () => (await junta()).includes('ação: Sim, pode publicar. ' + FALADO), 'marcado'); assert.equal((await ver(t.id)).pedido, 'Sim, pode publicar.');
  await espere(async () => !(await ver(t.id)).recados?.length, 'fila vazia'); await c.pedir('recado', { t: t.id, texto: 'agora escrito' }); await espere(async () => /ação: agora escrito\s*>/.test(await junta()), 'sem marca'); await c.pedir('fechar', { t: t.id });
});
test('fechar enquanto acorda não deixa um Claude solto', async () => {
  const t = await c.pedir('abrir', { pasta }); await noEstado(t.id, 'pronto'); await c.pedir('escrever', { t: t.id, d: 'oi\r' }); await noEstado(t.id, 'terminou'); await c.pedir('escrever', { t: t.id, d: 'sair\r' }); await noEstado(t.id, 'dormindo');
  const acorda = c.pedir('acordar', { t: t.id }).then(() => null, (e) => e.message); await c.pedir('fechar', { t: t.id }); assert.match(await acorda, /foi fechado/);
  await new Promise((ok) => setTimeout(ok, 400)); assert.ok(!readdirSync('/proc').some((p) => { try { return readFileSync(`/proc/${p}/cmdline`, 'utf8').includes(t.conversa); } catch { return false; } }), 'sobrou processo');
});
test('Claude puro: sem nada da FAY na linha de comando, com o estado vindo do Claude', async () => {
  const t = await c.pedir('abrir', { pasta, puro: true });
  await espere(async () => /Claude de teste/.test(await tela(t.id)), 'abriu');
  const { pid } = await c.pedir('estado'); const filho = readdirSync('/proc').find((p) => { try { return readFileSync(`/proc/${p}/stat`, 'utf8').split(' ')[3] === String(pid) && readFileSync(`/proc/${p}/cmdline`, 'utf8').includes(t.conversa); } catch { return false; } });
  assert.doesNotMatch(readFileSync(`/proc/${filho}/cmdline`, 'utf8'), /settings|mcp|allowed/);
  const diz = (status) => writeFileSync(path.join(dir, 'agentes.json'), JSON.stringify([{ sessionId: 'outra', pid: +filho, name: 'Puro', cwd: pasta, status }]));
  diz('waiting'); await noEstado(t.id, 'espera');
  await c.pedir('recado', { t: t.id, texto: 'não agora' }); await new Promise((ok) => setTimeout(ok, 600)); assert.doesNotMatch(await tela(t.id), /não agora/, 'com pergunta aberta o recado espera');
  diz('idle'); await noEstado(t.id, 'pronto'); await espere(async () => /ação: não agora/.test(await tela(t.id)), 'recado entregue');
  assert.equal((await ver(t.id)).conversa, 'outra', 'segue a conversa do processo');
  // Ninguém olhando: o recado mandado do celular entra assim mesmo quando o terminal fica livre.
  await espere(async () => !(await ver(t.id)).recados?.length, 'fila vazia'); await c.pedir('souCelular', { olhando: true }); diz('busy'); await noEstado(t.id, 'trabalhando'); await c.pedir('recado', { t: t.id, texto: 'sem ninguém olhando' });
  await new Promise((ok) => setTimeout(ok, 500)); await c.pedir('souCelular', { olhando: false }); diz('idle'); await espere(async () => /ação: sem ninguém olhando/.test(await tela(t.id)), 'entrou sozinho');
  // A conferência falhou, ou não falou deste terminal: o recado espera, em vez de apertar Enter no escuro.
  for (const [texto, cega, abre] of [['falhou a consulta', () => writeFileSync(path.join(dir, 'agentes-falha'), ''), () => rmSync(path.join(dir, 'agentes-falha'))], ['sumiu da lista', () => writeFileSync(path.join(dir, 'agentes.json'), '[]'), () => diz('idle')]]) {
    await espere(async () => !(await ver(t.id)).recados?.length, 'fila vazia'); cega();
    await c.pedir('recado', { t: t.id, texto }); await new Promise((ok) => setTimeout(ok, 900)); assert.ok(!(await tela(t.id)).includes(texto), 'sem conferir, não digita'); assert.equal((await ver(t.id)).recados.length, 1, 'e o recado fica na fila');
    abre(); await espere(async () => (await tela(t.id)).includes('ação: ' + texto), 'conferiu e entregou sozinho');
  }
  await c.pedir('fechar', { t: t.id }); writeFileSync(path.join(dir, 'agentes.json'), '[]');
});
test('opencode conta que terminou, recebe o recado inteiro, dorme e retoma a mesma conversa', async () => {
  const t = await c.pedir('abrir', { pasta, tipo: 'opencode' }); await noEstado(t.id, 'pronto'); assert.doesNotMatch(await tela(t.id), /SEM PLUGIN/);
  await c.pedir('recado', { t: t.id, texto: 'troca a cor' }); const r = await noEstado(t.id, 'terminou');
  assert.deepEqual([r.motivo, r.fala, r.modelo, r.titulo, r.conversa], ['Pronto por aqui.', 'Pronto por aqui.', 'big-pickle', 'Conversa do opencode', 'ses_teste']); assert.match(await tela(t.id), /feito: .*troca a cor/);
  await espere(async () => !(await ver(t.id)).recados.length, 'fila vazia'); await c.pedir('escrever', { t: t.id, d: 'sair\r' }); await noEstado(t.id, 'dormindo');
  await c.pedir('acordar', { t: t.id }); await noEstado(t.id, 'pronto'); assert.match(await tela(t.id), /--session ses_teste/); await c.pedir('fechar', { t: t.id });
});
test('fechado de vez, a conversa do opencode e do Antigravity reabre pelo número; terminal comum e número que viraria opção, não', async () => {
  for (const [tipo, numero, diz] of [['opencode', 'ses_teste', /--session ses_teste/], ['agy', '11111111-2222-3333-4444-555555555555', /agy de teste 11111111-/]]) {
    const t = await c.pedir('abrir', { pasta, tipo, conversa: numero, titulo: 'Vela' }); assert.deepEqual([t.conversa, t.titulo, t.tipo], [numero, 'Vela', tipo]);
    await espere(async () => diz.test(await tela(t.id)), 'retomou'); assert.equal((await c.pedir('abrir', { pasta, tipo, conversa: numero })).id, t.id, 'duas cópias da mesma conversa'); await c.pedir('fechar', { t: t.id });
  }
  for (const [tipo, conversa] of [['shell', 'x'], ['opencode', '--ajuda']]) await assert.rejects(c.pedir('abrir', { pasta, tipo, conversa }), /não dá para retomar/);
});
test('Antigravity: nada é digitado na pergunta de confiança; depois recebe, pede permissão e termina', async () => {
  rmSync(path.join(pasta, 'confia'), { force: true });
  const t = await c.pedir('abrir', { pasta, tipo: 'agy' }); await espere(async () => /Confia nesta pasta/.test(await tela(t.id)), 'pergunta');
  await c.pedir('recado', { t: t.id, texto: 'revisa isto' }); await new Promise((ok) => setTimeout(ok, 700)); assert.doesNotMatch(await tela(t.id), /revisa isto|respondeu/, 'o recado respondeu à pergunta de confiança');
  await c.pedir('escrever', { t: t.id, d: '\r' });
  const r = await noEstado(t.id, 'terminou'); assert.deepEqual([r.motivo, r.modelo, r.cheio, r.titulo], ['Revisei, e faltou um caso.', 'Gemini Neon (High)', 3, 'Título dele']); assert.match(await tela(t.id), /respondeu \[\]/);
  await espere(async () => !(await ver(t.id)).recados.length, 'fila vazia'); await c.pedir('escrever', { t: t.id, d: 'perigo\r' }); await noEstado(t.id, 'espera');
  await c.pedir('recado', { t: t.id, texto: 'depois disto' }); await new Promise((ok) => setTimeout(ok, 500)); assert.doesNotMatch(await tela(t.id), /depois disto/, 'permissão aberta segura o recado');
  await c.pedir('escrever', { t: t.id, d: '\r' }); await espere(async () => /feito: .*depois disto/.test(await tela(t.id)), 'entregue depois'); await c.pedir('fechar', { t: t.id });
});
test('segunda opinião: outro agente lê a conversa, dá o parecer, e ele volta a quem fez', async () => {
  const autor = await c.pedir('abrir', { pasta }); await noEstado(autor.id, 'pronto');
  const pr = path.join(dir, 'claude/projects/-p'); mkdirSync(pr, { recursive: true });
  const linha = (type, content) => JSON.stringify({ type, cwd: pasta, timestamp: new Date().toISOString(), message: { content } });
  writeFileSync(path.join(pr, autor.conversa + '.jsonl'), [linha('user', 'Faz a soma da pasta. senha=abacaxi123'), linha('assistant', [{ type: 'text', text: 'Fiz a soma.\n\nFay: Somei.' }])].join('\n') + '\n');
  const { texto, agentes } = await c.pedir('prepararParceria', { t: autor.id, modo: 'revisar' });
  assert.deepEqual(agentes.map((a) => a.id), ['agy', 'opencode']); assert.match(texto, /Não altere arquivo[\s\S]*Dono: Faz a soma[\s\S]*Agente: Fiz a soma\.\n---$/); assert.doesNotMatch(texto, /abacaxi/);
  assert.match((await c.pedir('prepararParceria', { t: autor.id, modo: 'passar' })).texto, /^Continue o trabalho/);
  await assert.rejects(c.pedir('abrirParceria', { t: autor.id, modo: 'revisar', tipo: 'claude', texto }), /outro agente/);
  const r = await c.pedir('abrirParceria', { t: autor.id, modo: 'revisar', tipo: 'opencode', texto }); assert.equal(r.titulo, 'Segunda opinião'); await noEstado(r.id, 'pronto');
  assert.match(await tela(r.id), /--prompt/);
  await assert.rejects(c.pedir('devolverParecer', { t: autor.id }), /não está dando/);
  await c.pedir('escrever', { t: r.id, d: 'vai\r' }); await noEstado(r.id, 'terminou');
  assert.equal((await c.pedir('devolverParecer', { t: r.id })).foi, autor.id); await espere(async () => /Segunda opinião de opencode[\s\S]*Falta tratar a pasta vazia/.test(await tela(autor.id)), 'parecer no autor');
  await espere(async () => !(await ver(autor.id)).recados.length, 'parecer entregue'); // antes do Enter, o que se digita entraria na mesma linha
  await c.pedir('escrever', { t: autor.id, d: 'permissao\r' }); await noEstado(autor.id, 'espera'); await assert.rejects(c.pedir('prepararParceria', { t: autor.id, modo: 'passar' }), /no meio/);
  // O Claude que revisa não recebe as ferramentas de editar.
  const v = await c.pedir('abrirParceria', { t: r.id, modo: 'revisar', tipo: 'claude', texto: 'olha' }); await espere(async () => /SEM EDITAR/.test(await tela(v.id)), 'sem editar');
  for (const x of [autor.id, r.id, v.id]) await c.pedir('fechar', { t: x });
});
test('agente acrescentado pelo dono entra só com a ficha dele, e recebe o texto sem Enter', async () => {
  writeFileSync(path.join(dir, 'meus-agentes.json'), JSON.stringify([{ id: 'eco', nome: 'Eco', comando: 'bash', args: ['-c', "printf '\\033[?2004heco de teste\\r\\n'; exec cat"] }, { id: 'claude', comando: 'x' }, { id: '../x', comando: 'x' }]));
  assert.deepEqual((await c.pedir('agentes')).map((a) => a.id), ['claude', 'agy', 'opencode', 'eco', 'shell']);
  const t = await c.pedir('abrir', { pasta, tipo: 'eco' }); assert.equal(t.agente, 'Eco'); await espere(async () => /eco de teste/.test(await tela(t.id)), 'abriu');
  assert.equal((await c.pedir('recado', { t: t.id, texto: 'linha um\nlinha dois' })).como, 'escrito');
  await espere(async () => /linha um linha dois/.test(await tela(t.id)), 'texto'); assert.equal((await tela(t.id)).match(/linha um/g).length, 1, 'sem Enter o cat não repete');
  await c.pedir('escrever', { t: t.id, d: '\x03' }); await espere(async () => !(await ver(t.id)), 'sumiu'); writeFileSync(path.join(dir, 'meus-agentes.json'), '[]');
});
test('saída no mesmo instante em que a janela se liga não se perde', async () => {
  const require = createRequire(import.meta.url), { Terminal } = require('@xterm/headless'), { SerializeAddon } = require('@xterm/addon-serialize');
  const { fotografar, repassar } = await import('../nucleo/espelho.mjs');
  const tela = new Terminal({ cols: 80, rows: 10, allowProposedApi: true }), foto = new SerializeAddon(); tela.loadAddon(foto);
  const vivo = [], t = { tela, foto, ouvintes: new Set() }, cliente = { write: (l) => vivo.push(JSON.parse(l).d), destroyed: false, writable: true };
  const r = fotografar(t, cliente); repassar(t, 'x', 'primeira'); const f = (await r).foto; await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(f + vivo.join(''), 'primeira');
});
test('a janela fecha e o terminal segue vivo', async () => {
  c.fechar(); c = await conectar({ aoEvento: (e) => eventos.push(e) });
  assert.match(await tela(id), /Publicado|npm run deploy/);
});
test('conversa aberta fora aparece e não pode ser trazida', async () => {
  writeFileSync(path.join(dir, 'agentes.json'), JSON.stringify([{ sessionId: 'fora-1', name: 'De fora', cwd: '/tmp', status: 'busy' }]));
  await espere(async () => (await c.pedir('estado')).externas[0]?.nome === 'De fora', 'externa');
  await assert.rejects(c.pedir('abrir', { pasta, conversa: 'fora-1' }), /outro terminal/);
});
test('Claude que sai dorme e acorda; o núcleo reiniciado lembra dele', async () => {
  await c.pedir('escrever', { t: id, d: 'sair\r' }); await noEstado(id, 'dormindo');
  await c.pedir('acordar', { t: id }); await noEstado(id, 'pronto');
  await c.pedir('encerrar'); await new Promise((ok) => setTimeout(ok, 700));
  c = await conectar();
  assert.equal((await ver(id)).estado, 'dormindo');
});
test('a mesma conversa aberta duas vezes no mesmo instante dá um Claude só', async () => {
  const antes = (await c.pedir('estado')).terminais.length, conversa = '11111111-2222-4333-8444-555555555555';
  mkdirSync(path.join(dir, 'claude/projects/x'), { recursive: true }); writeFileSync(path.join(dir, 'claude/projects/x', conversa + '.jsonl'), JSON.stringify({ type: 'user', cwd: '/usr', sessionId: conversa, timestamp: new Date().toISOString(), message: { role: 'user', content: 'arruma o menu' } }) + '\n' + JSON.stringify({ lastPrompt: 'arruma o menu' }) + '\n');
  const [a, b] = await Promise.all([c.pedir('abrir', { pasta, conversa }), c.pedir('abrir', { pasta, conversa })]);
  assert.equal(a.id, b.id); assert.equal((await c.pedir('estado')).terminais.length, antes + 1); await c.pedir('fechar', { t: a.id });
});
test('oito núcleos no mesmo instante: fica um', async () => {
  const outra = path.join(dir, 'corrida'); mkdirSync(outra); const { spawn } = await import('node:child_process'), { SOQUETE } = await import('../nucleo/caminhos.mjs');
  const ps = Array.from({ length: 8 }, () => spawn(process.execPath, [fileURLToPath(new URL('../nucleo/nucleo.mjs', import.meta.url))], { stdio: 'ignore', env: { ...process.env, FAY_DIR: outra } })), vivos = () => ps.filter((p) => p.exitCode === null && p.signalCode === null);
  try { assert.ok(SOQUETE.startsWith(dir)); await espere(() => vivos().length === 1, 'só um'); await new Promise((ok) => setTimeout(ok, 500)); assert.equal(vivos().length, 1); }
  finally { for (const p of vivos()) { const saiu = new Promise((ok) => p.once('exit', ok)); p.kill(); await saiu; } }
});
test('pedido estranho recebe recusa, não queda', async () => {
  await assert.rejects(c.pedir('constructor'), /desconhecido/);
  await assert.rejects(c.pedir('abrir', { pasta: '/nao/existe' }), /não existe/);
  await assert.rejects(c.pedir('ajustarProjeto', { pasta, cor: 'red' }), /Cor inválida/);
});
// Por último: apaga a pasta de que os outros dependem.
test('com a voz da Dora, o terminal novo abre com o jeito dela, sem o humor da Fay; e volta', async () => {
  const quem = async (voz) => { await c.pedir('preferenciasGuardar', { p: { voz, vozConversa: voz } }); const t = await c.pedir('abrir', { pasta }); await noEstado(t.id, 'pronto'); const m = /quem fala: (\d) Dora, (\d) Fay/.exec(await tela(t.id)); await c.pedir('fechar', { t: t.id }); return m.slice(1).join(); };
  assert.equal(await quem('pf_dora'), '1,0');  assert.doesNotMatch((await c.pedir('porDentro')).personalidade, /Tempero baiano/); assert.match((await c.pedir('porDentro')).personalidade, /curta e grossa/); assert.equal(await quem('fay_leve'), '0,1'); assert.match((await c.pedir('porDentro')).personalidade, /Tempero baiano/); await c.pedir('preferenciasGuardar', { p: { voz: 'fay_leve', baiano: false } }); assert.doesNotMatch((await c.pedir('porDentro')).personalidade, /Tempero baiano/); assert.equal(await quem('af_heart'), '0,1', 'as de sotaque leem o texto da Fay');
});
test('sem poder gravar, o núcleo ainda encerra', async () => {
  const { pid } = await c.pedir('estado');
  rmSync(dir, { recursive: true, force: true });
  process.kill(pid, 'SIGTERM');
  await espere(() => { try { process.kill(pid, 0); return false; } catch { return true; } }, 'fim do núcleo');
  mkdirSync(pasta, { recursive: true });
  c = await conectar();
});
