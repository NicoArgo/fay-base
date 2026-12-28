import './casa.mjs';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { falaDaResposta, paraFalar, semFala } from '../nucleo/fala.mjs';
import { criarEscuta } from '../web/src/escuta.ts';
import { DE_FABRICA, poderesDe, porQueNaoServe, usarPoderes, RESUME, MAIS_CURTO, DESFAZ, FECHA_ENTREGA, GUARDA, PLANEJA, CONTRARIO, maisDevagar, comPoder, pedeSeguir, SO_CONVERSA, EXPLICA_MELHOR, MAIS_IDEIAS, acabouDeFalar, dito, dizerDe, ondeFica, emPedacos, montarFala, pedeDitado, interpretar, lerConfirmacao, pedeApagar, respostaDuvidosa, quase, usarNome } from '../web/src/comando.ts';

const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-'));
process.env.FAY_DIR = dir;
const { Voz, dizerPropria } = await import('../nucleo/voz.mjs');
after(() => rmSync(dir, { recursive: true, force: true }));

const T = (id, projeto, titulo = '', x = {}) => ({ id, projeto, titulo, pasta: '/' + projeto, dormindo: false, desde: 0, ...x });
const c = { atual: 'o', projetos: [{ pasta: '/g/covil', nome: 'Covil' }, { pasta: '/g/bolo-frio', nome: 'bolo-frio' }], terminais: [T('c1', 'Covil', '', { desde: 1 }), T('c2', 'Covil', 'Som das salas', { desde: 5 }), T('s', 'Jardim'), T('o', 'Órbita'), T('ow', 'Órbita Web')] };
const para = (f, x = c) => interpretar(f, x);

test('o nome no começo escolhe o terminal, com ou sem vírgula', () => {
  assert.deepEqual(para('Jardim, deixa o pincel macio.'), { acao: 'escrever', t: 's', texto: 'Deixa o pincel macio.' });
  assert.deepEqual(para('Jardin deixa o pincel macio.'), { acao: 'escrever', t: 's', texto: 'Deixa o pincel macio.' });
  assert.equal(para('Fay, Covil, roda os testes').t, 'c2', 'entre dois do projeto, o mexido por último');
  assert.equal(para('Som das salas, aumenta o volume').t, 'c2');
  assert.equal(para('Orbita web publica').t, 'ow');
});
test('sem nome vai para o que está na frente, com a frase intacta', () => {
  assert.deepEqual(para('Roda os testes do Covil.'), { acao: 'escrever', t: 'o', texto: 'Roda os testes do Covil.' });
  assert.equal(para('Oi', { ...c, atual: null }).acao, 'semDestino');
});
test('comandos da FAY', () => {
  assert.deepEqual(para('Vai para o Jardim.'), { acao: 'ir', t: 's' });
  assert.equal(para('Abre um terminal no bolo frio').pasta, '/g/bolo-frio');
  assert.equal(para('Fay, mostra o quadro.').acao, 'quadro'); assert.equal(para('Quem precisa de mim?').acao, 'fila'); assert.equal(para('Para.').acao, 'calar');
  assert.equal(para('Mostra o quadro de preços na página').acao, 'escrever', 'pedido parecido com comando continua pedido');
  assert.equal(para('Abre a página inicial e confere').acao, 'escrever');
});
test('abrir terminal por voz: o quê e onde', () => {
  const p = { ...c, projetos: [{ pasta: '/casa/jardim-paint-tool', nome: 'Jardim' }, { pasta: '/g/painel-editorial', nome: 'painel-editorial' }, ...c.projetos] };
  const ab = (f) => { const { acao, tipo, puro, pasta, casa } = para(f, p); return [acao, tipo, puro ? 'puro' : '', casa ? 'casa' : pasta].join(' '); };
  assert.equal(ab('Abre um terminal com Claude Code puro no Jardim.'), 'abrir claude puro /casa/jardim-paint-tool');
  assert.equal(ab('Fay, abre o cloud code puro no Jardin'), 'abrir claude puro /casa/jardim-paint-tool');
  assert.equal(ab('Quero abrir um terminal com open code no projeto Covil'), 'abrir opencode  /g/covil');
  assert.equal(ab('Abre o opencode'), 'abrir opencode  '); assert.equal(interpretar('Segunda opinião.', c).acao, 'revisar'); assert.equal(interpretar('Passa a tarefa para outro agente', c).acao, 'passar'); assert.equal(interpretar('Preciso de uma segunda opinião sobre a cor', c).acao, 'escrever'); assert.equal(ab('Abre o Antigravity no Covil'), 'abrir agy  /g/covil'); assert.equal(ab('Abre um terminal com o Gemini'), 'abrir agy  '); assert.equal(ab('Abra um novo terminal.'), 'abrir claude  ');
  assert.equal(ab('Abre um terminal comum na pasta pessoal'), 'abrir shell  casa'); assert.equal(ab('Abre o Jardim'), 'abrir claude  /casa/jardim-paint-tool');
  assert.equal(ab('Abre um terminal no painel'), 'abrir claude  /g/painel-editorial'); assert.equal(ab('Abre um Claude puro'), 'abrir claude puro ');
  assert.equal(para('Abre um terminal no Netuno', p).acao, 'naoAchei');
  for (const f of ['Abre o painel lateral por padrão', 'Abre um terminal e roda os testes', 'Cria uma página nova no Jardim', 'Abre a pasta do projeto e procura o erro', 'Cria um terminal falso para os testes da janela']) assert.equal(para(f, p).acao, 'escrever', f);
});
test('"é isso" encerra só quando é a despedida', () => {
  for (const [f, t] of [['Deixa o pincel macio. É isso.', 'Deixa o pincel macio.'], ['Roda os testes, é isso', 'Roda os testes.'], ['É isso.', ''], ['Publica amanhã. Então é isso aí!', 'Publica amanhã.'], ['Muda a cor. Pronto, é só isso.', 'Muda a cor.'], ['Troca o nome. É isso, Fay.', 'Troca o nome.']]) assert.deepEqual(acabouDeFalar(f), { acabou: true, texto: t }, f);
  for (const f of ['O problema é isso.', 'Não é isso.', 'É isso que eu quero.', 'Será que é isso?', 'Olha, é isso? Não sei.', 'É só isso que falta.']) assert.deepEqual(acabouDeFalar(f), { acabou: false, texto: f }, f);
});
test('comandos ditos no meio da fala', () => {
  const m = (...t) => { const { texto, fim } = montarFala(t); return [texto, fim]; };
  assert.deepEqual(m('Jardim, muda a cor.', 'Pode enviar.'), ['Jardim, muda a cor.', 'enviar']); assert.deepEqual(m('Muda a cor. É isso. Pode mandar.'), ['Muda a cor.', 'enviar']);
  assert.deepEqual(m('Muda a cor.', 'Cancela.'), ['Muda a cor.', 'cancela']); assert.deepEqual(m('Muda a cor.', 'É isso.'), ['Muda a cor.', 'acabou']);
  assert.deepEqual(m('Aumenta o contorno da tela', 'É isso'), ['Aumenta o contorno da tela', 'acabou'], 'sem ponto, a pausa separa');
  assert.deepEqual(m('Muda a cor. Aumenta a letra.', 'Apaga a última frase.', 'Troca o fundo.'), ['Muda a cor. Troca o fundo.', null]);
  assert.deepEqual(m('Cancela.', 'Não, espera, muda a cor.'), ['Cancela. Não, espera, muda a cor.', null], 'continuou falando: não cancela');
  for (const f of ['Quando terminar, pode enviar.', 'O botão cancela.', 'Cancela o pedido do cliente.', 'Manda o arquivo.', 'Apaga a última linha da tabela.']) assert.deepEqual(m(f), [f, null]);
});
test('o "entendi certo?" aceita sim, não, cancela e a versão corrigida', () => {
  for (const f of ['É isso aí mesmo, pode enviar.', 'Sim.', 'Isso.', 'Pode mandar', 'É isso mesmo, Fay.', 'Certo, pode enviar.', 'Beleza, manda.']) assert.equal(lerConfirmacao(f).r, 'sim', f);
  for (const f of ['Não.', 'Errado.', 'Não é isso.', 'Não foi isso, Fay']) assert.equal(lerConfirmacao(f).r, 'repete', f);
  for (const f of ['Cancela.', 'Não, cancela.', 'Esquece.', 'Não envia.']) assert.equal(lerConfirmacao(f).r, 'cancela', f);
  assert.deepEqual(lerConfirmacao('Não, eu falei pincel mais macio.'), { r: 'troca', texto: 'Pincel mais macio.' });
  for (const f of ['Sim, mas troca a cor.', 'Pode enviar para o Jardim.', 'Isso não.', 'Não pode enviar.']) assert.notEqual(lerConfirmacao(f).r, 'sim', f);
  for (const f of ['', 'Fay.']) assert.equal(lerConfirmacao(f).r, 'nada');
});
test('no computador só espera a resposta que o microfone aberto sozinho pode ter inventado', () => {
  assert.equal(respostaDuvidosa(0.35), true, '"Pode enviar." que veio de barulho'); assert.equal(respostaDuvidosa(0.6), false);
});
test('no celular, só o pedido de apagar espera um sim', () => {
  for (const f of ['Muda a cor.', 'Nones', 'Publica o site.', 'O formato do cartão é inclusivo.']) assert.equal(pedeApagar(f), false, f);
  for (const f of ['Apaga a pasta de rascunhos.', 'Exclui os testes velhos.']) assert.equal(pedeApagar(f), true, f);
});
test('a escuta corta na pausa, para no silêncio e aguenta barulho', () => {
  /** Lista de [segundos, volume]; devolve o que aconteceu e quando. */
  const roda = (partes, silencio = 4000, ruido = 0.002) => { const e = criarEscuta(silencio, 0), saiu = []; let t = 0; for (const [s, v] of partes) for (const fim = t + s * 1000; t < fim;) { t += 80; const r = e.passo(v || ruido * (0.8 + 0.4 * ((t / 80) % 2)), t); if (r !== 'nada') { saiu.push([r, t / 1000]); if (r === 'fim') return saiu; } } return saiu; };
  const [a, b, fim] = roda([[0.5, 0], [3, 0.1], [1.5, 0], [2, 0.1], [9, 0]]);
  assert.equal(a[0], 'cortar'); assert.ok(a[1] > 4.3 && a[1] < 4.7, 'primeira frase aos ' + a[1]); assert.equal(b[0], 'cortar');
  assert.equal(fim[0], 'fim'); assert.ok(fim[1] > 10.9 && fim[1] < 11.3, 'parou aos ' + fim[1]);
  assert.deepEqual(roda([[0.5, 0], [2, 0.1], [0.6, 0], [2, 0.1]]), [], 'pausa de pensar não corta');
  assert.equal(roda([[0.5, 0], [2, 0.1], [30, 0]], 0).filter(([r]) => r === 'fim').length, 0, 'zero: só para quando mandam');
  const calado = roda([[30, 0]]); assert.equal(calado[0][0], 'fim'); assert.ok(Math.abs(calado[0][1] - 12) < 0.2);
  assert.equal(roda([[1, 0], [2, 0.25], [12, 0]], 4000, 0.02).at(-1)[0], 'fim', 'com barulho de fundo ainda percebe o silêncio');
  const e = criarEscuta(4000, 0); let t = 0; const anda = (s, v) => { let r; for (const f = t + s * 1000; t < f;) { t += 80; const x = e.passo(v, t); if (x !== 'nada') { r = x; if (x === 'fim') break; } } return r; };
  anda(0.5, 0.002); assert.equal(anda(2, 0.1) ?? anda(1, 0.002), 'cortar'); e.soube(true); anda(1, 0.002); assert.equal(anda(1.5, 0.1) ?? anda(1, 0.002), 'cortar');
  e.soube(false); assert.equal(anda(0.2, 0.002), 'fim', 'barulho sem palavra não segura a escuta');
  const semPausa = roda([[30, 0.1]]); assert.ok(semPausa.length && semPausa[0][1] <= 25.1, 'fala sem pausa não espera o fim');
});
test('responde a quem falou, sem dizer o nome; o nome e o "aqui" mandam mais', () => {
  const d = { ...c, destino: 's' }, alvo = (f, x = d) => { const r = interpretar(f, x); return [r.t, r.texto]; };
  assert.deepEqual(alvo('Gostei, pode seguir.'), ['s', 'Gostei, pode seguir.']);
  assert.deepEqual(alvo('Aqui, muda o título.'), ['o', 'Muda o título.']); assert.deepEqual(alvo('Pra cá: muda o título.'), ['o', 'Muda o título.']);
  assert.deepEqual(alvo('Aqui tá errado.'), ['s', 'Aqui tá errado.'], 'sem pausa é pedido');
  assert.equal(alvo('Covil, roda os testes.')[0], 'c2'); assert.equal(alvo('Covil, roda os testes.', { ...c, destino: 'c1' })[0], 'c1', 'dois do mesmo projeto: o que falou');
  assert.equal(alvo('Pode seguir.', { ...c, destino: 'fechado' })[0], 'o', 'quem falou já fechou'); assert.equal(alvo('Pode seguir.', { ...c, destino: null })[0], 'o');
});
test('nome curto não se confunde', () => { assert.equal(quase('fay', 'fat'), false); assert.equal(quase('jardim', 'jardin'), true); assert.equal(quase('covil', 'civil'), true); });
test('a resposta vira fala curta', () => {
  assert.equal(paraFalar('## Pronto\n\nOs **testes** passaram. O arquivo é `web/src/App.tsx`. Mais coisa aqui.\n\n| a | b |'), 'Os testes passaram. O arquivo é App.tsx.');
  assert.equal(paraFalar('```js\nx()\n```\nFeito'), 'Feito.');
  assert.equal(paraFalar('A versão 2.1.354 subiu. Está em https://a.b/c.'), 'A versão 2.1.354 subiu. Está em um link.');
  assert.ok(paraFalar('palavra '.repeat(200)).length <= 261); assert.equal(paraFalar(''), '');
  assert.equal(paraFalar('É do Letras: em 16/12 você pediu.'), 'É do Letras: em 16/12 você pediu.');
});

test('a voz própria guarda a fala, reveza a placa e devolve nada quando não dá', async () => {
  let feitas = 0, desligou = 0; const avisos = [];
  const propria = { instalada: true, pedir: async (_op, a) => { feitas++; if (a.texto === 'cheia') throw new Error('Sem espaço'); writeFileSync(a.arquivo, 'som de ' + a.texto); } };
  const voz = { ligada: true, ocupada: false, desligar: () => desligou++ };
  const diz = (texto, x = {}) => dizerPropria({ propria, voz, texto, velocidade: 1, livre: async () => 0, aviso: (...a) => avisos.push(a.join(' ')), ...x });
  assert.equal(String(await diz('oi')), 'som de oi'); assert.equal(String(await diz('oi')), 'som de oi');
  assert.equal(feitas, 1, 'a segunda vem do disco'); assert.equal(desligou, 1);
  await diz('outra', { voz: { ligada: true, ocupada: true, desligar: () => assert.fail('cortou quem transcrevia') } });
  assert.equal(await diz('cheia'), null); assert.match(avisos[0], /Sem espaço/);
  // Placa cheia: a fala seguinte nem tenta, e o ouvido fica. A guardada ainda sai, e com lugar de sobra ela volta.
  const antes = [feitas, desligou]; assert.equal(await diz('nova'), null); assert.deepEqual([feitas, desligou], antes, 'insistiu com a placa cheia');
  assert.equal(String(await diz('oi')), 'som de oi');
  assert.equal(String(await diz('nova', { livre: async () => 4000 })), 'som de nova'); assert.equal(String(await diz('mais', { livre: async () => 0 })), 'som de mais');
  assert.equal(await diz('x', { propria: { instalada: false } }), null);
  assert.equal(readdirSync(path.join(dir, 'falas')).length, 4, 'sem resto pela metade');
});
test('o prazo conta na vez de cada um: o curto atrás do longo espera, e o travado cai sozinho', async () => {
  const servico = path.join(dir, 'devagar.py');
  writeFileSync(servico, 'import sys, json, time\nfor l in sys.stdin:\n    m = json.loads(l); time.sleep({"longo": 0.8, "trava": 30}.get(m["op"], 0)); print(json.dumps({"id": m["id"], "r": "feito"}), flush=True)\n');
  const v = new Voz({ python: '/usr/bin/python3', servico });
  assert.deepEqual(await Promise.all([v.pedir('longo', {}, 5000), v.pedir('curto', {}, 400)]), ['feito', 'feito']);
  const [a, b] = await Promise.allSettled([v.pedir('trava', {}, 400), v.pedir('curto', {}, 2000)]); assert.match(a.reason.message, /demorou demais/); assert.equal(b.value, 'feito'); v.desligar();
});
test('desligar e pedir em seguida cai num processo novo', async () => {
  const servico = path.join(dir, 'servico.mjs');
  writeFileSync(servico, "import r from 'node:readline';r.createInterface({input:process.stdin}).on('line',(l)=>{const m=JSON.parse(l);if(m.op!=='preso')console.log(JSON.stringify({id:m.id,r:{pid:process.pid}}))})");
  const v = new Voz({ python: process.execPath, servico });
  const um = await v.pedir('x'), preso = assert.rejects(v.pedir('preso'), /parou/);
  assert.equal(v.ocupada, true); v.desligar(); await preso;
  const dois = await v.pedir('x'); assert.notEqual(dois.pid, um.pid); v.desligar();
});
test('fala longa sai em frases, sem pedaço curto demais', () => {
  assert.deepEqual(emPedacos('Covil: os testes passaram todos, sem erro. Troquei o botão no arquivo App.tsx e publiquei.'), ['Covil: os testes passaram todos, sem erro.', 'Troquei o botão no arquivo App.tsx e publiquei.']);
  assert.deepEqual(emPedacos('Pronto. Os testes passaram todos, sem erro.'), ['Pronto. Os testes passaram todos, sem erro.']);
});

test('ela fala a própria linha, e a fila mostra a resposta sem ela', () => {
  const r = 'Troquei o botão.\n\nOs testes passaram.\n\n**Fay:** O botão mudou. Contenha a emoção.\n';
  assert.equal(falaDaResposta(r), 'O botão mudou. Contenha a emoção.'); assert.equal(semFala(r), 'Troquei o botão.\n\nOs testes passaram.');
  const n = 'Troquei o botão.\n\nOs testes passaram.\n\n> Olha só, o botão mudou. Publico?\n';
  assert.equal(falaDaResposta(n), 'Olha só, o botão mudou. Publico?'); assert.equal(semFala(n), 'Troquei o botão.\n\nOs testes passaram.');
  assert.equal(semFala('Ele disse:\n> uma citação\n> de duas linhas'), 'Ele disse:\n> uma citação\n> de duas linhas', 'citação comum não é a fala dela');
  assert.equal(dizerDe('projeto Covil', 'Pronto.', true), 'Pronto.');
  assert.equal(dizerDe('projeto Covil', 'Pronto.', false), 'Olha só, lá no projeto Covil. Pronto.');
  usarNome('Ana'); assert.equal(dizerDe('projeto Covil', 'Ana, acabou.', false), 'Isso é lá no projeto Covil. Ana, acabou.', 'não chama duas vezes');
  assert.equal(ondeFica({ projeto: 'Jardim', titulo: 'Revisar: login' }, false), 'projeto Jardim'); assert.equal(ondeFica({ projeto: 'Jardim', titulo: 'Revisar: login' }, true), 'projeto Jardim, no terminal Revisar login');
  assert.equal(ondeFica({ projeto: 'Jardim', titulo: '' }, true), 'projeto Jardim');
  assert.equal(falaDaResposta('Fay: Só isto.'), 'Só isto.'); assert.equal(semFala('Fay: Só isto.'), 'Só isto.');
  assert.equal(falaDaResposta('Fay: uma citação.\n\nOutro fim.'), 'Fay: uma citação. Outro fim.', 'só vale no fim');
  assert.equal(falaDaResposta('Feito.\n\nFay: O disco morreu. Deixe desligado. Há cópia em algum celular?'), 'O disco morreu. Deixe desligado. Há cópia em algum celular?', 'a pergunta do fim não se perde');
  assert.equal(falaDaResposta('Sem linha.'), 'Sem linha.');
});
test('frases dela variam e sempre dizem quem', () => {
  const a = dito('permissao', 'Covil'), b = dito('permissao', 'Covil');
  assert.notEqual(a, b); for (const x of [a, b]) assert.match(x, /Covil.*comando|comando.*Covil/);
});
test('a placa falhou no meio: a frase é refeita no processador, e não perdida', async () => {
  const { execFileSync } = await import('node:child_process'), { fileURLToPath } = await import('node:url');
  assert.match(execFileSync('python3', [fileURLToPath(new URL('./voz_placa.py', import.meta.url))], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), /certo/);
});
test('a voz sete leve fala em tudo: sem preferência salva, para quem estava com a Dora antiga e com a original', async () => {
  const guardado = {}; globalThis.localStorage = { getItem: (k) => guardado[k] ?? null, setItem: (k, v) => { guardado[k] = v; }, removeItem: (k) => { delete guardado[k]; } };
  const { ler } = await import('../web/src/preferencias.ts'), vozes = (s) => { if (s) guardado['fay.preferencias'] = JSON.stringify(s); const p = ler(); return [p.voz, p.vozConversa]; };
  assert.deepEqual(vozes(null), ['fay_leve', 'fay_leve']);
  for (const v of [3, 5]) assert.deepEqual(vozes({ v, voz: 'pf_dora', vozConversa: 'pf_dora', letra: 16 }), ['fay_leve', 'fay_leve']);
  assert.equal(ler().letra, 16, 'o resto do que ele escolheu fica'); assert.deepEqual(vozes({ v: 7, voz: 'fay' }), ['fay_leve', 'fay_leve'], 'a conversa também');
  assert.deepEqual(vozes({ v: 7, voz: 'pf_dora' }), ['pf_dora', 'fay_leve'], 'escolhida depois da troca, fica'); assert.deepEqual(vozes({ v: 8, voz: 'fay' }), ['fay_leve', 'fay_leve'], 'a original não vem nesta cópia');
  const ritmo = (s) => { vozes(s); return ler().velocidade; }; assert.deepEqual([ritmo({ v: 8, velocidade: 1.05 }), ritmo({ v: 8, velocidade: 1.2 }), ritmo({ v: 9, velocidade: 1.05 })], [1, 1.2, 1.05], 'só o 1,05 de fábrica sai'); delete globalThis.localStorage;
});
test('fala que vai para o quadro: pedida no começo, ou no fim; e pedido ao Claude continua pedido', () => {
  assert.equal(pedeDitado('Fay, anota no quadro: comprar cabo.'), 'Comprar cabo.'); assert.equal(pedeDitado('Quero falar no quadro.'), ''); assert.equal(pedeDitado('Anota aí no quadro que o login caiu'), 'Que o login caiu');
  for (const f of ['Anota no quadrado', 'Põe no quadro a imagem nova', 'Anota isso para depois', 'Mostra no quadro as opções']) assert.equal(pedeDitado(f), null, f);
  assert.deepEqual(montarFala(['Trocar o menu de lugar.', 'Joga isso no quadro.']), { texto: 'Trocar o menu de lugar.', fim: 'quadro' });
  assert.equal(montarFala(['Põe no quadro.']).fim, null); assert.equal(montarFala(['Fez a captura?', 'Põe no quadro.']).fim, null); assert.equal(montarFala(['Joga isso no quadro.']).fim, null, 'sozinha, não há o que guardar');
});

test('palavras de poder: seguir, só conversa, explicar melhor e mais ideias', () => {
  const m = (...t) => { const { texto, fim } = montarFala(t); return [texto, fim]; }, dito = (f) => interpretar(f, c).texto;
  for (const f of ['Segue o baile.', 'Manda brasa!', 'Mete marcha.', 'Vai, minha filha.', 'Bora.', 'Toca o barco.', 'Pé na tábua.', 'Fechou.', 'Manda ver, Fay.']) {
    assert.deepEqual(m('Muda a cor.', f), ['Muda a cor.', 'enviar'], f); assert.ok(pedeSeguir(f), f); assert.equal(lerConfirmacao(f).r, 'sim', f);
  }
  // Comando é frase inteira: no meio do assunto, fica no texto.
  for (const f of ['Manda brasa nesse texto aí.', 'O baile segue o baile de ontem.', 'Bora trocar a cor.', 'Fechou a janela sozinho.']) { assert.deepEqual(m(f), [f, null], f); assert.ok(!pedeSeguir(f), f); }
  assert.ok(!pedeSeguir('Pode enviar.'), 'sozinho, "pode enviar" não libera nada');
  const trava = ' ' + SO_CONVERSA;
  assert.equal(comPoder('Só conversa. Como funciona a fila de recados?'), 'Como funciona a fila de recados?' + trava);
  assert.equal(comPoder('Sem mexer em nada, o que você mudaria no menu?'), 'O que você mudaria no menu?' + trava);
  assert.equal(comPoder('O que você mudaria no menu? Só conversa.'), 'O que você mudaria no menu?' + trava);
  assert.equal(comPoder('Me mostra o que mudaria, sem mexer em nada.'), 'Me mostra o que mudaria.' + trava);
  assert.equal(comPoder('Me explica por que o teste falha'), 'Me explica por que o teste falha.' + trava);
  assert.equal(comPoder('Vamos pensar. Vale trocar o banco?'), 'Vale trocar o banco?' + trava);
  for (const f of ['Procure o defeito e conserte.', 'Explique no README como instalar.', 'Arruma o botão sem mexer em nada do resto.', 'Só conversa.', 'A tela só conversa com o núcleo.', 'Planeje a migração.']) assert.equal(comPoder(f), f, f);
  assert.equal(dito('Covil, só conversa. Vale trocar o banco?'), 'Vale trocar o banco?' + trava);
  for (const f of ['Explica melhor.', 'Não entendi, explica de novo.', 'Explique com outras palavras', 'Me explica isso melhor.']) assert.equal(dito(f), EXPLICA_MELHOR, f);
  assert.equal(dito('Explica melhor o erro do login.'), 'Explica melhor o erro do login.');
  for (const f of ['Não entendi.', 'Repete, não entendi.', 'De novo.', 'Fay, repete que eu não entendi.']) assert.equal(interpretar(f, c).acao, 'repetir', f);
  assert.equal(interpretar('Não entendi o erro do login.', c).acao, 'escrever');
  assert.equal(dito('Quero nomes pro botão. E por aí vai.'), 'Quero nomes pro botão. E por aí vai. ' + MAIS_IDEIAS);
  assert.equal(dito('Segue o baile, manda brasa, e por aí vai'), 'Segue o baile, manda brasa, e por aí vai. ' + MAIS_IDEIAS);
  assert.equal(dito('E por aí vai o dinheiro todo.'), 'E por aí vai o dinheiro todo.');
});

test('palavras de poder: resumo, desfazer, entrega, memória, plano, contrário e mais devagar', () => {
  const dito = (f) => interpretar(f, c).texto;
  const casos = [[RESUME, 'Resume aí.', 'Me dá um resumo.', 'Onde a gente parou?'], [MAIS_CURTO, 'Mais curto.', 'Fala mais curto.', 'Diz em uma frase.'], [DESFAZ, 'Desfaz.', 'Desfaz isso.', 'Volta atrás.', 'Desfaz a última mudança.'],
    [FECHA_ENTREGA, 'Fecha a entrega.', 'Fim de entrega.'], [GUARDA, 'Guarda isso.', 'Lembra disso.', 'Anota isso na memória.'], [PLANEJA, 'Planeja isso.', 'Me dá o plano.', 'Faz um plano antes.'], [CONTRARIO, 'E o contrário?', 'Advogado do diabo.', 'Qual é o argumento contra?']];
  for (const [texto, ...frases] of casos) for (const f of frases) assert.equal(dito(f), texto, f);
  // Com assunto junto é pedido comum, e vai como veio.
  for (const f of ['Resume aí o erro do login.', 'Desfaz o commit de ontem.', 'Guarda isso no arquivo de notas.', 'Planeja a migração do banco.', 'Fecha a entrega do Jardim e publica.', 'Mais curto o título, por favor.', 'E o contrário do azul?']) assert.equal(dito(f), f, f);
  assert.equal(montarFala(['Trocar o menu.', 'Guarda isso no quadro.']).fim, 'quadro', 'o quadro continua sendo do quadro');
  assert.equal(dito('Planeja antes. Troca o banco pelo D1.'), 'Troca o banco pelo D1. ' + PLANEJA); assert.equal(dito('Troca o banco pelo D1, plano primeiro.'), 'Troca o banco pelo D1. ' + PLANEJA);
  assert.equal(dito('O plano primeiro falhou.'), 'O plano primeiro falhou.');
  for (const f of ['Mais devagar.', 'Fala mais devagar.', 'Repete bem devagar.', 'De novo, mas mais devagar.']) assert.equal(interpretar(f, c).acao, 'devagar', f);
  assert.equal(interpretar('Roda mais devagar a animação.', c).acao, 'escrever'); assert.equal(interpretar('Para.', c).acao, 'calar');
  assert.equal(maisDevagar('Terminou. Deu certo, por milagre.'), '[devagar] Terminou. [devagar] Deu certo, por milagre.'); assert.equal(maisDevagar(maisDevagar('Oi. Tchau.')), '[devagar] Oi. [devagar] Tchau.');
});

test('a lista de palavras é do dono: muda, tira, cria, recusa a que já é comando e aguenta dado estragado', (t) => {
  t.after(() => usarPoderes({}));
  const dito = (f) => interpretar(f, c).texto, resumo = DE_FABRICA.find((p) => p.id === 'resumo');
  for (const p of DE_FABRICA) for (const f of p.frases) assert.equal(porQueNaoServe(f, p.id, DE_FABRICA), null, f);
  usarPoderes({ resumo: { ...resumo, frases: ['me situa'], texto: 'Conte onde estamos.' }, desfaz: null, conversa: null,
    x: { id: 'x', jeito: 'soma', frases: ['capricha'], texto: 'Revise duas vezes.' }, y: { id: 'y', jeito: 'envia', frases: ['partiu'], texto: 'Pode ir.' } });
  assert.equal(dito('Me situa.'), 'Conte onde estamos.'); assert.equal(dito('Resume aí.'), 'Resume aí.', 'a frase tirada deixa de valer'); assert.equal(dito('Desfaz.'), 'Desfaz.');
  assert.equal(dito('Me explica o erro.'), 'Me explica o erro.', 'sem a palavra, sem a trava');
  assert.equal(dito('Muda a cor, capricha.'), 'Muda a cor. Revise duas vezes.'); assert.equal(dito('Capricha. Planeja antes. Muda a cor.'), 'Muda a cor. Revise duas vezes. ' + PLANEJA);
  assert.deepEqual(montarFala(['Muda a cor.', 'Partiu!']), { texto: 'Muda a cor.', fim: 'enviar' }); assert.equal(pedeSeguir('Partiu.'), 'Pode ir.'); assert.equal(lerConfirmacao('Partiu').r, 'sim');
  for (const f of ['Repete', 'cancela', 'pode enviar', 'é isso', 'sim', 'mais devagar', 'abre o quadro']) assert.match(porQueNaoServe(f, 'x', DE_FABRICA) ?? '', /já é um comando/, f);
  assert.match(porQueNaoServe('Manda brasa!', 'x', DE_FABRICA), /outra palavra/); assert.equal(porQueNaoServe('capricha', 'x', DE_FABRICA), null); assert.ok(porQueNaoServe('...', 'x', DE_FABRICA));
  for (const m of [undefined, 'lixo', { resumo: 3 }, { resumo: { jeito: 'voa', frases: [], texto: '' } }, { z: { jeito: 'troca', frases: [1], texto: 'a' } }]) assert.deepEqual(poderesDe(m), DE_FABRICA);
});
test('as frases prontas seguem a voz: a Dora diz o fato e mais nada', async () => {
  const { dito: d, dizerDe: de, usarVoz } = await import('../web/src/comando.ts'); usarVoz('pf_dora');
  try { assert.equal(d('terminou', 'projeto Covil'), 'Terminou no projeto Covil.'); assert.equal(d('terminou', 'projeto Covil'), 'Terminou no projeto Covil.'); assert.equal(d('vazio'), 'Ninguém esperando.'); assert.equal(de('projeto Covil', 'Pronto.', false), 'No projeto Covil. Pronto.'); } finally { usarVoz('fay_leve'); }
  assert.match(d('vazio'), /Ninguém/); assert.doesNotMatch(de('projeto Covil', 'Pronto.', false), /^No /);
});
