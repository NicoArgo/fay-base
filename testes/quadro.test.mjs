// O quadro de ponta a ponta no núcleo: o terminal publica pela ponte MCP, o dono responde, o recado chega digitado.
import './casa.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { comoColar, emCurso, haRascunho, limparTexto, podeEntregar } from '../nucleo/recados.mjs';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-'));
const pasta = path.join(dir, 'raiz', 'covil');
mkdirSync(pasta, { recursive: true });
Object.assign(process.env, { FAY_DIR: dir, FAY_RAIZES: path.join(dir, 'raiz'), CLAUDE_CONFIG_DIR: path.join(dir, 'claude'), FAY_CLAUDE: fileURLToPath(new URL('./claude-falso.sh', import.meta.url)) });
const { conectar } = await import('../nucleo/cliente.mjs');
const { tipoDaImagem, vaoLivre } = await import('../nucleo/quadro.mjs');
const c = await conectar();
after(async () => { await c.pedir('encerrar').catch(() => {}); await new Promise((ok) => setTimeout(ok, 500)); rmSync(dir, { recursive: true, force: true }); });
const espere = async (f, oque) => { for (let i = 0; i < 120; i++) { const r = await f(); if (r) return r; await new Promise((ok) => setTimeout(ok, 50)); } assert.fail('não chegou: ' + oque); };
const estado = () => c.pedir('estado');
const ver = async () => (await estado()).terminais.find((t) => t.id === id);
const no = (e) => espere(async () => (await ver()).estado === e, e);
const tela = async () => (await c.pedir('ligar', { t: id })).foto;
const digitar = (d) => c.pedir('escrever', { t: id, d });
let id;

test('regras de quando digitar pelo dono', () => {
  for (const e of ['espera', 'iniciando', 'trabalhando', 'dormindo', 'erro']) assert.equal(podeEntregar({ estado: e }, { forcar: true }), false, e);
  assert.equal(podeEntregar({ estado: 'pronto' }, { rascunho: true }), false);
  assert.equal(limparTexto('oi\x1b[201~\rfim\x03'), 'oi[201~\nfim', 'não dá para escapar do colar');
  assert.equal(comoColar('a\nb', false), 'a b');
  assert.equal(haRascunho(false, 'o'), true); assert.equal(haRascunho(true, '\r'), false); assert.equal(haRascunho(false, '\x1b[I'), false); assert.equal(haRascunho(false, '\x1b[A'), true);
});
test('imagem se reconhece pelos bytes, e o cartão novo acha um vão', () => {
  assert.equal(tipoDaImagem(Buffer.from('<svg xmlns="x"/>')), 'svg'); assert.equal(tipoDaImagem(Buffer.from('<html><svg/>')), null);
  const a = { x: 0, y: 0, w: 360, h: 300 }, v = vaoLivre([a], 360, 300);
  assert.ok(v.x >= 384 && v.y === 0);
});
test('o terminal publica e a resposta chega digitada nele', async () => {
  writeFileSync(path.join(pasta, 'a.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  id = (await c.pedir('abrir', { pasta })).id; await no('pronto');
  await digitar('cartao {"titulo":"Capa","tipo":"imagem","caminho":"a.svg"}\r');
  const cartao = await espere(async () => (await estado()).cartoes[0], 'cartão');
  assert.equal(cartao.projeto.nome, 'covil'); await no('terminou');
  assert.deepEqual(await c.pedir('responderCartao', { id: cartao.id, veredito: 'rejeitado', comentario: 'muito escuro' }), { foi: id });
  await espere(async () => (await tela()).includes('REJEITADO. muito escuro'), 'recado na tela');
  await espere(async () => !(await ver()).recados.length, 'fila vazia');
  assert.equal((await c.pedir('gosto'))[0].comentario, 'muito escuro');
});
test('com permissão aberta o recado espera, e não vira resposta', async () => {
  await no('terminou'); await digitar('permissao\r'); await no('espera');
  await c.pedir('recado', { t: id, texto: 'sim' }); await new Promise((ok) => setTimeout(ok, 900));
  assert.equal((await ver()).estado, 'espera'); assert.deepEqual((await ver()).recados, ['sim']);
  await assert.rejects(c.pedir('recadosAgora', { t: id }), /não está livre/);
  await digitar('sim\r'); await espere(async () => !(await ver()).recados.length, 'entrega depois');
});
test('falo enquanto ele trabalha: entra no meio, mas nunca com ferramenta em curso', async () => {
  await no('terminou'); await digitar('demora\r'); await espere(async () => (await tela()).includes('rodando'), 'ferramenta');
  await c.pedir('recado', { t: id, texto: 'muda para azul' }); await new Promise((ok) => setTimeout(ok, 600)); assert.doesNotMatch(await tela(), /azul/, 'entrou com ferramenta em curso');
  await espere(async () => (await tela()).includes('ouvi no meio: muda para azul'), 'no meio'); await no('terminou'); await espere(async () => !(await ver()).recados.length, 'fila vazia');
});
test('ferramentas em curso, pelos ganchos', () => {
  const g = (hook_event_name, tool_use_id, agent_id) => ({ hook_event_name, tool_use_id, agent_id }), roda = (...l) => l.reduce(emCurso, null).size;
  assert.equal(roda(g('UserPromptSubmit')), 0); assert.equal(roda(g('PreToolUse', 'a'), g('PreToolUse', 'b'), g('PostToolUse', 'a')), 1, 'em paralelo, falta uma');
  assert.equal(roda(g('PreToolUse', 'a'), g('PostToolUseFailure', 'a')), 0); assert.equal(roda(g('PreToolUse', 'negada'), g('Stop')), 0);
  assert.equal(roda(g('PreToolUse', 'x', 'sub1'), g('UserPromptSubmit')), 1, 'subagente em segundo plano segue valendo');
});
test('rascunho do dono não é atropelado', async () => {
  await new Promise((ok) => setTimeout(ok, 300)); await digitar('meio pedido');
  await c.pedir('recado', { t: id, texto: 'recado novo' }); await new Promise((ok) => setTimeout(ok, 600));
  assert.equal((await ver()).recados.length, 1); assert.doesNotMatch(await tela(), /recado novo/);
  await digitar('\r'); await espere(async () => (await tela()).includes('ação: recado novo'), 'entrega depois do Enter');
});
test('clicar em Enviar leva o recado mesmo com texto no campo; sozinho, ele avisa que ficou preso', async () => {
  await no('terminou'); await espere(async () => !(await ver()).recados.length, 'fila vazia'); await digitar('comeco ');
  assert.equal((await c.pedir('recado', { t: id, texto: 'primeira fala' })).como, 'preso');
  assert.equal((await c.pedir('recado', { t: id, texto: 'segunda fala', forcar: true })).como, 'fila');
  await espere(async () => !(await ver()).recados.length, 'entrega pelo clique');
  assert.match(await tela(), /comeco .*primeira fala[\s\S]*segunda fala/);
});
test('clicar em Enviar não responde a uma permissão', async () => {
  await no('terminou'); await digitar('permissao\r'); await no('espera');
  await c.pedir('recado', { t: id, texto: 'sim', forcar: true }); await new Promise((ok) => setTimeout(ok, 900));
  assert.equal((await ver()).estado, 'espera'); assert.deepEqual((await ver()).recados, ['sim']);
  await c.pedir('recadosTirar', { t: id }); await digitar('sim\r'); await no('terminou');
});
test('tecla dada antes de a sessão começar não prende o recado', async () => {
  const outro = (await c.pedir('abrir', { pasta })).id, dele = async () => (await estado()).terminais.find((t) => t.id === outro);
  assert.equal((await dele()).estado, 'iniciando'); await c.pedir('escrever', { t: outro, d: '\x1b[B' });
  await espere(async () => (await dele()).estado === 'pronto', 'pronto');
  assert.equal((await c.pedir('recado', { t: outro, texto: 'oi' })).como, 'fila');
  await espere(async () => !(await dele()).recados.length, 'entrega'); await c.pedir('fechar', { t: outro });
});
test('publicação ruim volta com o motivo', async () => {
  for (const [p, e] of [[{ tipo: 'imagem', caminho: '/etc/hostname' }, /não é imagem/], [{ tipo: 'pagina', endereco: 'https://exemplo.com' }, /servidor local/], [{ tipo: 'link', endereco: 'javascript:1' }, /http/], [{ tipo: 'x' }, /Tipo de cartão/]]) await assert.rejects(c.pedir('publicarCartao', p), e);
});
test('o agente fala no meio do trabalho: a frase chega limpa à janela, e uma por vez', async () => {
  const { atender } = await import('../nucleo/mcp.mjs');
  const { ferramentas } = { ferramentas: (await atender({ id: 1, method: 'tools/list' }, { soBusca: true, extras: { ferramentas: [] } })).result.tools }; assert.deepEqual(ferramentas.map((f) => f.name), ['guardar_momento'], 'no modo conversa ela já está falando');
  const t = (await c.pedir('abrir', { pasta })).id, dele = async () => (await estado()).terminais.find((x) => x.id === t), falas = [];
  const { conectar } = await import('../nucleo/cliente.mjs'); const janela = await conectar({ aoEvento: (m) => { if (m.ev === 'fala') falas.push(m); } });
  await espere(async () => (await dele()).estado === 'pronto', 'pronto'); await c.pedir('escrever', { t, d: 'fala Achei **um** problema.\r' }); await espere(async () => falas.length, 'fala');
  assert.deepEqual([falas[0].t, falas[0].texto], [t, 'Achei um problema.']); await espere(async () => (await dele()).estado === 'terminou', 'fim');
  await c.pedir('escrever', { t, d: 'fala De novo.\r' }); await espere(async () => /acabou de falar/.test((await c.pedir('ligar', { t })).foto), 'recusa'); assert.equal(falas.length, 1);
  janela.fechar(); await c.pedir('fechar', { t });
});
test('arquivar tira da tela sem apagar: leva o balão, abre a pilha, não ocupa lugar, volta com Desfazer ou pelo painel, e a versão nova o traz', async () => {
  const { Quadro, vaoLivre } = await import('../nucleo/quadro.mjs'), { vaiAoCelular } = await import('../nucleo/leitura.mjs'), sumiram = [], q = new Quadro(() => {}, (id) => sumiram.push(id)); q.cartoes = [];
  const g = (f) => q.gesto(null, f), doT = { terminal: 'T', conversa: 'C', projeto: null, cwd: dir }; writeFileSync(path.join(dir, 'p.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>'.padEnd(5000));
  const im = q.publicar({ tipo: 'imagem', titulo: 'im', caminho: 'p.svg' }, doT), b = q.anotar({ texto: 'balão', preso: im.id }), v = q.publicar({ tipo: 'texto', titulo: 'v', texto: 'x' }, doT); q.ligar(v.id, im.id);
  const antes = JSON.stringify(q.cartoes), A = (id) => q.achar(id);
  g(() => q.arquivar([im.id])); assert.ok(A(im.id).arquivado && A(b.id).arquivado && !A(v.id).arquivado); assert.deepEqual(sumiram, [], 'nada foi apagado'); assert.equal(vaiAoCelular(A(im.id)), false);
  assert.deepEqual(vaoLivre([A(im.id)], 100, 100), { x: 0, y: 0 }); assert.doesNotMatch(q.plano(v.id), /im"/, 'o arquivado não vai no plano'); assert.equal(A(v.id).liga.length, 1);
  const pesos = await q.pesos(); assert.equal(pesos.cartoes[im.id], 5000); assert.ok(pesos.total >= 5000);
  q.desfazer(); assert.equal(JSON.stringify(q.cartoes), antes);
  // Lugar ocupado enquanto esteve fora: volta para um vão, e o balão mantém a distância.
  g(() => q.arquivar([im.id])); const { x, y } = A(im.id), longe = A(b.id).x - x; const novo = q.anotar({ texto: 'n', x, y }); assert.deepEqual(g(() => q.desarquivar([im.id])).length, 2);
  assert.ok(!A(im.id).arquivado && (A(im.id).x !== novo.x || A(im.id).y !== novo.y)); assert.equal(A(b.id).x - A(im.id).x, longe);
  // Pilha: cada um é arquivado sozinho, e ela sai. Arquivado um de dentro, ela fica até o último.
  const p = g(() => q.colapsar([v.id, novo.id])); g(() => q.arquivar([v.id])); assert.ok(q.naPilha(p.id).length === 1 && !A(v.id).pilha); g(() => q.arquivar([p.id])); assert.ok(!q.cartoes.some((c) => c.tipo === 'pilha')); assert.ok(A(novo.id).arquivado);
  q.publicar({ tipo: 'texto', titulo: 'v2', texto: 'y', substitui: v.id }, doT); assert.equal(A(v.id).arquivado, undefined, 'a versão nova é para ser vista');
});
test('notas: balão anda com o cartão, ligação dá a ordem do plano, e tirar desfaz', async () => {
  const { Quadro } = await import('../nucleo/quadro.mjs'); const q = new Quadro(() => {}); q.cartoes = [];
  const prop = q.publicar({ tipo: 'texto', titulo: 'Proposta', texto: 'x' }, { terminal: 'T', conversa: null, projeto: null, cwd: '/' });
  const b = q.anotar({ texto: 'gostei do azul', preso: prop.id }), bb = q.anotar({ texto: 'e do rosa', preso: b.id }), antes = [b.x, bb.x];
  q.mover(prop.id, { x: prop.x + 100, y: prop.y }); assert.deepEqual([b.x, bb.x], [antes[0] + 100, antes[1] + 100]);
  q.mover(b.id, { x: 5, y: 5 }); assert.equal(prop.x, 100 + 0, 'mexer no balão não mexe no cartão');
  const [c3, c1, c2] = ['terceiro', 'primeiro', 'segundo'].map((texto, i) => q.anotar({ texto, x: 2000, y: i * 300 }));
  q.ligar(c1.id, c2.id, 'depois'); q.ligar(c2.id, c3.id);
  const p = q.plano(c2.id); assert.match(p, /1\. primeiro\n\n2\. segundo\n\n3\. terceiro\n\nLigações: 1 leva a 2 \(depois\); 2 leva a 3\./); assert.doesNotMatch(p, /gostei/, 'só vai o ligado');
  assert.match(q.plano(b.id), /sobre o cartão "Proposta".*gostei do azul$/); assert.doesNotMatch(q.plano(b.id), /rosa/);
  q.ligar(c3.id, c1.id); assert.match(q.plano(c1.id), /em 3 blocos/, 'em círculo não trava'); q.ligar(c3.id, c1.id, null); assert.deepEqual(c3.liga, []);
  q.gesto(null, () => q.tirar(c2.id)); assert.deepEqual(c1.liga, []); q.devolver(c2.id); assert.deepEqual(c1.liga, [{ para: c2.id, rotulo: 'depois' }]); assert.deepEqual(c2.liga.map((l) => l.para), [c3.id]);
  q.tirar(prop.id); assert.equal(b.preso, null); assert.ok(q.cartoes.includes(b), 'o balão é dele, e fica');
  q.editar(c1.id, { texto: 'y'.repeat(30000), cor: 'javascript:1' }); assert.equal(c1.cor, null); assert.throws(() => q.plano(c1.id), /comprido/);
  assert.throws(() => q.publicar({ tipo: 'nota', texto: 'x' }, { cwd: '/' }), /Tipo de cartão/, 'agente não escreve nota');
});
test('humor: a reação dele fica guardada, entra na instrução dos próximos e pode ser esquecida', async () => {
  const { atender } = await import('../nucleo/mcp.mjs'), { apagarMomento, momentos, resumoDoHumor } = await import('../nucleo/momentos.mjs'), { jeito } = await import('../nucleo/conversa.mjs');
  assert.equal(resumoDoHumor(), '', 'sem reação, a instrução não cresce');
  const guardar = async (a) => (await atender({ id: 1, method: 'tools/call', params: { name: 'guardar_momento', arguments: a } }, { soBusca: true })).result;
  await guardar({ tirada: 'Três recados\nmofaram na fila.', reacao: 'funcionou', palavras: 'boa, ri', assunto: 'a própria falha' }); await guardar({ tirada: 'Outra.', reacao: 'não colou', palavras: 'fraca' });
  const r = resumoDoHumor(); assert.match(r, /Funcionou:\n- "Três recados mofaram na fila\." \(a própria falha\)\. Ele: "boa, ri"\nNão colou/); assert.ok(jeito({ terminais: [], projetos: [], humor: r }).endsWith(r));
  assert.equal((await guardar({ tirada: 'x', reacao: 'talvez', palavras: 'y' })).isError, true); assert.equal((await guardar({ tirada: 'x', reacao: 'funcionou', palavras: '' })).isError, true, 'silêncio não conta');
  await guardar({ tirada: 'Outra.', reacao: 'funcionou', palavras: 'pensando bem, boa' }); assert.equal(momentos().length, 2, 'a reação nova vale no lugar da antiga');
  for (const m of momentos()) apagarMomento(m.id); assert.equal(resumoDoHumor(), '');
});
test('desfazer do quadro: grupo, ligações e imagem voltam; o arquivo só sai do disco quando ninguém o cita', async () => {
  const { existsSync } = await import('node:fs'), { Quadro, PASTA_QUADRO } = await import('../nucleo/quadro.mjs');
  const vistos = [], sumidos = [], q = new Quadro((x) => vistos.push(x.id), (x) => sumidos.push(x)); q.cartoes = [];
  const meu = { terminal: null, conversa: null, projeto: null, cwd: '/' }, g = (f, k = null) => q.gesto(k, f), svg = path.join(pasta, 'a.svg'); writeFileSync(svg, '<svg xmlns="x"/>');
  const { arquivo } = await q.guardarMidia({ caminho: svg }), no = path.join(PASTA_QUADRO, 'arquivos', arquivo);
  const i = g(() => q.publicar({ tipo: 'imagem', titulo: 'I', arquivo, w: 300, h: 250, centro: { x: 1000, y: 1000 } }, meu)); assert.deepEqual([i.x, i.y, i.w, i.h], [850, 875, 300, 250]);
  const n = g(() => q.anotar({ texto: 'n', x: 0, y: 0 })), b = g(() => q.anotar({ texto: 'b', preso: i.id })), bx = b.x;
  g(() => q.ligar(n.id, i.id, 'vai')); const antes = JSON.stringify(q.cartoes.toSorted((a, z) => (a.id < z.id ? -1 : 1))), igual = () => assert.equal(JSON.stringify(q.cartoes.toSorted((a, z) => (a.id < z.id ? -1 : 1))), antes);
  g(() => q.moverVarios([i.id, b.id, n.id], 10, 20)); assert.deepEqual([i.x, b.x, n.x], [860, bx + 10, 10], 'o balão escolhido junto anda uma vez só'); q.desfazer(); igual();
  vistos.length = 0; g(() => [i.id, n.id].forEach((x) => q.tirar(x))); assert.deepEqual(sumidos.sort(), [i.id, n.id].sort()); assert.deepEqual(vistos, [b.id]); assert.ok(existsSync(no), 'espera o desfazer');
  q.desfazer(); igual(); assert.equal(q.refazer(), true); assert.equal(q.cartoes.length, 1); q.desfazer(); igual();
  assert.throws(() => g(() => { q.tirar(n.id); q.tirar('nao-ha'); }), /não existe/); igual();
  // A versão que o terminal publicou depois de um gesto fica; só o gesto volta.
  const doT = { ...meu, terminal: 'T' }, p = q.publicar({ tipo: 'texto', titulo: 'v1', texto: 'x', x: 5, centro: { x: 1, y: 1 } }, doT); assert.notEqual(p.x, 5, 'agente não escolhe o lugar'); assert.throws(() => q.publicar({ tipo: 'video', arquivo }, doT), /Tipo de cartão/);
  const px = p.x; g(() => q.mover(p.id, { x: 777 })); q.publicar({ tipo: 'texto', titulo: 'v2', texto: 'y', substitui: p.id }, doT); q.desfazer();
  const pp = q.achar(p.id); assert.deepEqual([pp.x, pp.titulo, pp.versao], [px, 'v2', 2]);
  // Limpeza: com o passo guardado o arquivo fica; sem ele, sai.
  g(() => q.tirar(i.id)); for (const a in q.soltos) q.soltos[a] = 0; q.limpar(); assert.ok(existsSync(no)); q.soltos[arquivo] = 0; q.feitos = []; q.desfeitos = []; q.limpar(); assert.ok(!existsSync(no));
});
test('copiar leva o grupo solto, com as ligações de dentro; nota vazia e digitação não enchem o desfazer', async () => {
  const { Quadro } = await import('../nucleo/quadro.mjs'), q = new Quadro(() => {}); q.cartoes = [];
  const p = q.publicar({ tipo: 'texto', titulo: 'P', texto: 'x' }, { terminal: 'T', conversa: 'C', projeto: null, cwd: '/' }); q.responder(p.id, { veredito: 'aprovado' });
  const b = q.anotar({ texto: 'balão', preso: p.id }), fora = q.anotar({ texto: 'fora', x: 3000, y: 0 }); q.ligar(b.id, p.id, 'veja'); q.ligar(p.id, fora.id);
  q.gesto(null, () => q.soltarBalao(b.id)); assert.equal(b.preso, null); assert.equal(b.liga.length, 1, 'soltar o balão não mexe nas ligações'); q.desfazer(q.ultimo); assert.equal(b.preso, p.id);
  q.copiar([p.id, b.id]); q.tirar(p.id);
  const [np, nb] = q.gesto(null, () => q.colar({ centro: { x: 5000, y: 5000 } })).sort((a, z) => (a.tipo === 'texto' ? -1 : 1));
  assert.deepEqual([np.terminal, np.conversa, np.veredito, np.respostas, np.liga], [null, null, null, [], []]); assert.equal(nb.preso, np.id); assert.deepEqual(nb.liga, [{ para: np.id, rotulo: 'veja' }]);
  assert.ok(np.x < 5000 && nb.x + nb.w > 5000); q.desfazer(); assert.equal(q.cartoes.length, 2);
  const antes = q.feitos.length, v = q.gesto((c) => 'nota:' + c.id, () => q.anotar({ x: 0, y: 0 })); q.gesto('nota:' + v.id, () => q.tirar(v.id), true); assert.equal(q.feitos.length, antes, 'nota vazia');
  for (const t of ['a', 'ab', 'abc']) q.gesto('nota:' + fora.id, () => q.editar(fora.id, { texto: t })); assert.equal(q.feitos.length, antes + 1); q.desfazer(); assert.equal(fora.texto, 'fora');
  assert.equal(new Quadro(() => {}).desfazer(), false);
});
test('mídia se reconhece pelos bytes, e o que não serve diz por quê', async () => {
  const { Quadro, tipoDaMidia } = await import('../nucleo/quadro.mjs'), b = (h, t = '') => Buffer.concat([Buffer.from(h, 'hex'), Buffer.from(t)]);
  assert.deepEqual([b('00000020', 'ftypisom'), b('00000020', 'ftypM4A '), b('1a45dfa3'), b('', 'RIFF1234WAVE'), b('', 'ID3'), b('fffb90')].map((x) => tipoDaMidia(x)?.ext), ['mp4', 'm4a', 'webm', 'wav', 'mp3', 'mp3']);
  const q = new Quadro(() => {}); await assert.rejects(q.guardarMidia({ caminho: '/etc/hostname' }), /não entra no quadro/); await assert.rejects(q.guardarMidia({ caminho: pasta }), /Pasta/); await assert.rejects(q.guardarMidia({ caminho: 'a.png' }), /Não achei/);
});
test('vários colapsam em um cartão: andam, copiam, saem e voltam juntos, e nada se perde no caminho', async () => {
  const { Quadro, vaoLivre } = await import('../nucleo/quadro.mjs'), { vaiAoCelular } = await import('../nucleo/leitura.mjs'), q = new Quadro(() => {}); q.cartoes = [];
  const g = (f) => q.gesto(null, f), A = { pasta: '/a', nome: 'A' }, doT = { terminal: 'T', conversa: 'C', projeto: A, cwd: '/' };
  let a = q.publicar({ tipo: 'texto', titulo: 'a', texto: 'um' }, doT), b = q.anotar({ texto: 'dois', x: 500, y: 300 }, A); const c = q.anotar({ texto: 'fora', x: 900, y: 0 }), balao = q.anotar({ texto: 'balão', preso: a.id }); q.ligar(b.id, c.id, 'leva');
  const antes = JSON.stringify(q.cartoes);
  assert.throws(() => g(() => q.colapsar([b.id])), /pelo menos dois/); assert.equal(JSON.stringify(q.cartoes), antes); [a, b] = [q.achar(a.id), q.achar(b.id)]; // recusado, a lista é refeita
  const p = g(() => q.colapsar([a.id, b.id], b.id)); assert.deepEqual([p.x, p.y, p.projeto, q.naPilha(p.id).length], [500, 300, A, 3], 'no lugar do clicado, e o balão vai junto');
  assert.deepEqual(vaoLivre([a], 100, 100), { x: 0, y: 0 }, 'guardado não ocupa lugar'); assert.deepEqual([vaiAoCelular(p), vaiAoCelular(a)], [false, true]);
  q.desfazer(); assert.equal(JSON.stringify(q.cartoes), antes); q.refazer(); const p1 = q.achar(p.id);
  // Versão nova do terminal entra com ele guardado, e o plano leva os de dentro.
  q.publicar({ tipo: 'texto', titulo: 'a2', texto: 'um', substitui: a.id }, doT); assert.deepEqual([a.versao, a.pilha], [2, p.id]);
  const plano = q.plano(p.id); assert.match(plano, /a2/); assert.match(plano, /leva a/); assert.doesNotMatch(plano, /colapsados|0 leva/);
  // Cópia: outra pilha, com cópias dentro, e o mesmo arranjo ao abrir.
  const nova = g(() => q.colar({ ids: [p.id], dx: 1000, dy: 0 })), pc = nova.find((x) => x.tipo === 'pilha'); assert.equal(q.naPilha(pc.id).length, 3); g(() => q.moverVarios([pc.id], 0, 50));
  const bc = g(() => q.expandir(pc.id)).find((x) => x.texto === 'dois'); assert.deepEqual([bc.x, bc.y, bc.pilha], [1500, 350, undefined]);
  g(() => q.moverVarios([p1.id], 10, 20)); g(() => q.expandir(p1.id)); assert.deepEqual([b.x, b.y, a.x, q.cartoes.some((x) => x.id === p1.id)], [510, 320, 10, false]); assert.equal(b.liga.length, 1);
  // Pilha escolhida junto se desfaz na nova; tirar leva todos, e o Desfazer devolve; saindo o último, ela some.
  const p2 = g(() => q.colapsar([a.id, b.id])), p3 = g(() => q.colapsar([p2.id, c.id])); assert.equal(q.naPilha(p3.id).length, 4); assert.ok(!q.cartoes.some((x) => x.id === p2.id));
  const n = q.cartoes.length; g(() => q.tirar(p3.id)); assert.equal(q.cartoes.length, n - 5); q.desfazer(); assert.equal(q.naPilha(p3.id).length, 4);
  g(() => q.naPilha(p3.id).forEach((x) => q.tirar(x.id))); assert.ok(!q.cartoes.some((x) => x.id === p3.id)); q.desfazer();
  // Chegou do outro computador que a pilha saiu: os de dentro aparecem, em vez de sumir.
  q.receber([[p3.id, null]]); assert.ok(q.cartoes.every((x) => !x.pilha));
});
test('cartão que já se resolveu sai da espera, sem virar gosto nem passar por cima do dono', async () => {
  const { Quadro, lerGosto } = await import('../nucleo/quadro.mjs'), { atender } = await import('../nucleo/mcp.mjs'), q = new Quadro(() => {}); q.cartoes = [];
  const projeto = { nome: 'covil', pasta: '/p/covil', cor: '#35c5d0' }, de = (terminal, p = projeto) => ({ terminal, conversa: null, projeto: p, cwd: '/' }), novo = (titulo, d) => q.publicar({ tipo: 'texto', titulo, texto: 'x' }, d);
  const a = novo('Meu', de('T')), b = novo('De outra sessão', de('U')), alheio = novo('Alheio', de('V', { ...projeto, nome: 'jogo', pasta: '/p/jogo' })), gosto = lerGosto({ limite: 999 }).length;
  const chamar = async (name, args = {}) => (await atender({ id: 1, method: 'tools/call', params: { name, arguments: args } }, { terminal: () => ({ dados: { id: 'T', conversa: null, projeto } }), quadro: q })).result, fechar = (cartao, situacao = 'implementado', motivo = 'Já está no ar.') => chamar('encerrar_cartao', { cartao, situacao, motivo });
  const lista = (await chamar('ler_quadro')).content[0].text; assert.match(lista, /De outra sessão/); assert.doesNotMatch(lista, /Alheio/);
  assert.ok(!(await fechar(a.id)).isError); assert.equal(a.veredito, 'aprovado'); assert.equal(a.respostas[0].por, 'fay');
  assert.ok(!(await fechar(b.id, 'descartado')).isError); assert.equal(b.veredito, 'rejeitado');
  assert.ok((await fechar(alheio.id)).isError, 'de outro projeto'); assert.equal(alheio.veredito, null);
  assert.equal(lerGosto({ limite: 999 }).length, gosto, 'não é a palavra do dono');
  q.responder(a.id, { veredito: 'rejeitado' }); assert.ok((await fechar(a.id)).isError, 'a resposta dele fica'); assert.equal(a.veredito, 'rejeitado');
  assert.throws(() => q.encerrar(alheio.id, { situacao: 'implementado', motivo: '' }), /frase/); assert.throws(() => q.encerrar(alheio.id, { situacao: 'implementado', motivo: 'x', versao: 9 }), /versão nova/);
  assert.throws(() => q.encerrar(q.anotar({ texto: 'nota' }).id, { situacao: 'implementado', motivo: 'x' }), /não espera/);
});
