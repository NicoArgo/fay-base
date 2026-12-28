// O gosto e o humor entre dois computadores: um processo para cada, que a pasta da FAY se decide ao carregar. Sem rede.
import './casa.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-par-')), la = path.join(dir, 'la.git'), nucleo = path.dirname(fileURLToPath(new URL('../nucleo/uso.mjs', import.meta.url)));
after(() => rmSync(dir, { recursive: true, force: true }));
const env = { ...process.env, GIT_CONFIG_GLOBAL: path.join(dir, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\nname = Teste\nemail = teste@exemplo.invalid\n[init]\ndefaultBranch = main\n');
const git = (...a) => execFileSync('git', a, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
git('init', '-q', '--bare', la);
/** Roda no computador `nome` e sincroniza; devolve o que a FAY de lá mostra. */
const em = (nome, codigo = '') => {
  const d = path.join(dir, nome); mkdirSync(d, { recursive: true });
  const r = JSON.parse(execFileSync('node', ['--input-type=module', '-e', `process.chdir(${JSON.stringify(nucleo)}); const de = (f) => import(${JSON.stringify('file://')} + encodeURI(${JSON.stringify(nucleo)}) + '/' + f);
    const { Memorias, PASTA_MEMORIAS } = await de('sincronia.mjs'), { Pareamento } = await de('pareamento.mjs'), { momentos, guardarMomento, apagarMomento } = await de('momentos.mjs'), { Quadro, lerGosto, PASTA_QUADRO } = await de('quadro.mjs'), { ParDoQuadro } = await de('par_do_quadro.mjs'), fs = await import('node:fs'), cp = await import('node:child_process');
    if (!fs.existsSync(PASTA_MEMORIAS)) cp.execFileSync('git', ['clone', '-q', ${JSON.stringify(la)}, PASTA_MEMORIAS], { stdio: 'ignore' });
    const gosto = (quando, comentario) => fs.appendFileSync(${JSON.stringify(path.join(d, 'gosto.jsonl'))}, JSON.stringify({ quando, projeto: 'x', titulo: 'Tela de senha', veredito: 'aprovado', comentario }) + '\\n');
    const projetos = [{ nome: 'Horta', pasta: ${JSON.stringify(path.join(d, 'projetos/horta'))}, cor: '#123456' }], q = new Quadro((c) => par.tocou(c.id), (id) => par.tocou(id)), par = new ParDoQuadro(PASTA_MEMORIAS, q, () => projetos), agente = { terminal: 't1', conversa: 'c1', projeto: projetos[0], cwd: '/' };
    const achar = (titulo) => q.cartoes.find((c) => c.titulo === titulo);
    ${codigo}
    const disse = await new Memorias(PASTA_MEMORIAS, new Pareamento(PASTA_MEMORIAS, par)).sincronizar();
    const quadro = q.cartoes.map((c) => ({ t: c.titulo, x: c.x, y: c.y, id: c.id, pasta: c.projeto?.pasta ?? null, pagina: c.pagina, preso: c.preso ? q.cartoes.find((o) => o.id === c.preso).titulo : null, liga: (c.liga ?? []).length, resp: c.respostas.length, img: c.arquivo ? fs.existsSync(PASTA_QUADRO + '/arquivos/' + c.arquivo) : null })).sort((a, b) => a.id < b.id ? -1 : 1);
    console.log(JSON.stringify({ disse, gosto: lerGosto().map((g) => g.comentario), humor: momentos().map((m) => m.tirada + ':' + m.reacao), quadro }));`], { env: { ...env, FAY_DIR: d, FAY_COMPUTADOR: nome }, encoding: 'utf8' }));
  assert.doesNotMatch(r.disse ?? '', /não consegui juntar|memórias não foram/); return r;
};
const m = (tirada, reacao = 'funcionou') => `guardarMomento({ tirada: '${tirada}', reacao: '${reacao}', palavras: 'rs' });`;

test('gosto e humor somam os dois lados, na ordem do tempo, sem repetir', () => {
  assert.deepEqual(em('zorin', `gosto(1, 'rosa'); gosto(3, 'sombra dura'); ${m('A')}`), { disse: null, gosto: ['sombra dura', 'rosa'], humor: ['A:funcionou'], quadro: [] });
  assert.deepEqual(em('pop', `gosto(2, 'versao2a1'); ${m('B')}`), { disse: null, gosto: ['sombra dura', 'versao2a1', 'rosa'], humor: ['A:funcionou', 'B:funcionou'], quadro: [] });
  const z = em('zorin'); assert.deepEqual(z, em('pop')); assert.equal(z.gosto.length, 3); assert.deepEqual(em('zorin'), z, 'de novo não repete');
});
test('os dois mexem sem se ver: nada se perde, a reação nova vale e o apagado não volta', () => {
  em('zorin', `gosto(10, 'z'); ${m('C')}`); em('pop', `gosto(11, 'p'); ${m('A', 'não colou')} apagarMomento(momentos().find((x) => x.tirada === 'B').id);`);
  const z = em('zorin'), p = em('pop'); assert.deepEqual(z, p); assert.deepEqual(z.gosto.slice(0, 2), ['p', 'z']); assert.deepEqual(z.humor.toSorted(), ['A:não colou', 'C:funcionou']);
});
test('lista ilegível não apaga nada no outro, e senha não sai', () => {
  writeFileSync(path.join(dir, 'pop/momentos.json'), '{estragado'); assert.equal(em('pop').humor.length, 2, 'e volta inteira'); assert.equal(em('zorin').humor.length, 2);
  assert.match(em('pop', `gosto(20, 'a senha é "abacaxi42"');`).disse, /1 registro de gosto, humor ou quadro com cara de senha não foi/); assert.ok(!em('zorin').gosto.some((g) => /abacaxi/.test(g)));
  assert.ok(!git('-C', la, 'show', 'main:comum-fay/gosto.jsonl').includes('abacaxi')); assert.ok(readFileSync(path.join(dir, 'pop/gosto.jsonl'), 'utf8').includes('abacaxi'), 'aqui ela fica');
});
test('o que ela aprendeu soma os dias dos dois, e a lição apagada num sai do outro', () => {
  const por = (d, itens) => writeFileSync(path.join(dir, d, 'perfil.json'), JSON.stringify({ itens })), ler = (d) => JSON.parse(readFileSync(path.join(dir, d, 'perfil.json'), 'utf8'));
  const i = (x) => ({ id: 'l1', tipo: 'jeito', licao: 'Quer resposta curta', dias: ['2026-12-20'], provas: [{ quando: 1, onde: null, trecho: 'mais curto' }], fixo: false, mudou: 1, ...x });
  por('zorin', [i(), i({ id: 'l3', licao: 'Outra', provas: [{ quando: 1, onde: null, trecho: 'a senha é "abacaxi42"' }] })]); por('pop', [i({ id: 'l2', dias: ['2026-12-21'], mudou: 2 })]);
  assert.match(em('zorin').disse, /1 registro/); em('pop'); em('zorin'); em('pop');
  for (const d of ['zorin', 'pop']) { const l = ler(d).itens.find((x) => x.licao === 'Quer resposta curta'); assert.equal(l.id, 'l1'); assert.deepEqual(l.dias, ['2026-12-20', '2026-12-21']); }
  assert.ok(!git('-C', la, 'show', 'main:comum-fay/perfil.jsonl').includes('abacaxi')); em('zorin'); em('pop'); const antes = git('-C', la, 'rev-parse', 'main'); em('zorin'); em('pop'); assert.equal(git('-C', la, 'rev-parse', 'main'), antes, 'parado, não fica indo e vindo');
  em('pop', `(await de('aprendiz.mjs')).corrigirLicao('l1', 'Quer resposta de uma linha');`); em('zorin'); assert.deepEqual(ler('zorin').itens.map((x) => x.licao).sort(), ['Outra', 'Quer resposta de uma linha'], 'a redação antiga, que lá tinha outro código, não volta');
  em('pop', `(await de('aprendiz.mjs')).apagarLicao('l1');`); em('zorin'); assert.deepEqual(ler('zorin').itens.map((x) => x.id), ['l3']); em('pop'); assert.deepEqual(ler('pop').itens, []);
  rmSync(path.join(dir, 'zorin/perfil.json')); em('zorin'); // a de senha fica só neste teste
});

const PONTO = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const nomes = (r) => r.quadro.map((c) => c.t).sort(), sem = (r) => r.quadro.map(({ pasta, pagina, ...c }) => c);
test('o quadro atravessa: imagem, nota, balão, ligação, página no projeto de lá; e a resposta volta', () => {
  mkdirSync(path.join(dir, 'zorin/projetos/horta'), { recursive: true }); writeFileSync(path.join(dir, 'zorin/projetos/horta/a.html'), 'x');
  em('zorin', `q.publicar({ tipo: 'imagem', titulo: 'Tela', bytes: '${PONTO}' }, { terminal: null, conversa: null, projeto: projetos[0], cwd: '/' }); q.publicar({ tipo: 'pagina', titulo: 'Página', caminho: projetos[0].pasta + '/a.html' }, agente);
    const n = q.anotar({ texto: 'balão', preso: achar('Tela').id }, null); q.ligar(n.id, achar('Página').id, 'vai'); par.tocou(n.id);`);
  const p = em('pop'); assert.deepEqual(nomes(p), ['Página', 'Tela', 'balão']);
  const de = (t) => p.quadro.find((c) => c.t === t); assert.equal(de('Tela').img, true); assert.equal(de('balão').preso, 'Tela'); assert.equal(de('balão').liga, 1);
  assert.equal(de('Página').pagina, path.join(dir, 'pop/projetos/horta/a.html'), 'a pasta do projeto daqui');
  em('pop', `q.responder(achar('Tela').id, { veredito: 'aprovado', comentario: 'boa' }); q.mover(achar('Página').id, { x: 900, y: 40 });`);
  const z = em('zorin'); assert.equal(z.quadro.find((c) => c.t === 'Tela').resp, 1); assert.equal(z.quadro.find((c) => c.t === 'Página').x, 900); assert.deepEqual(sem(z), sem(em('pop')));
  const antes = git('-C', la, 'rev-parse', 'main'); em('pop'); em('zorin'); em('pop'); assert.equal(git('-C', la, 'rev-parse', 'main'), antes, 'parado, não fica indo e vindo');
});
test('os dois mexem sem se ver: cartões diferentes ficam, no mesmo vale o mais novo, e tirar também atravessa', () => {
  // O mais novo mexeu depois, mas sincronizou antes: vale a hora da mudança, e não a do envio.
  em('zorin', `q.publicar({ tipo: 'texto', titulo: 'De Z', texto: 'z' }, agente); q.mover(achar('Página').id, { x: 111 });`);
  const f = path.join(dir, 'pop/quadro/cartoes.json'), l = JSON.parse(readFileSync(f, 'utf8')); l.find((c) => c.titulo === 'Página').x = 222; writeFileSync(f, JSON.stringify(l)); execFileSync('touch', ['-d', '1 hour ago', f]);
  let p = em('pop'); assert.equal(p.quadro.find((c) => c.t === 'Página').x, 111); assert.ok(nomes(p).includes('De Z'));
  em('pop', `q.tirar(achar('Tela').id);`); const z = em('zorin'); assert.ok(!nomes(z).includes('Tela')); assert.equal(z.quadro.find((c) => c.t === 'balão').preso, null, 'o balão é texto dele e fica, solto');
  em('zorin'); em('pop'); em('zorin'); assert.ok(!git('-C', la, 'ls-tree', '-r', '--name-only', 'main').includes('.png'), 'imagem sem cartão sai da pasta');
});
test('dois cartões novos no mesmo vão não ficam um em cima do outro', () => {
  const novo = (t) => `q.publicar({ tipo: 'texto', titulo: '${t}', texto: 'x' }, agente);`; em('zorin', novo('Z2')); em('pop', novo('P2')); em('zorin'); const p = em('pop'), z = em('zorin');
  assert.deepEqual(sem(p), sem(z)); const [a, b] = ['Z2', 'P2'].map((t) => p.quadro.find((c) => c.t === t)); assert.ok(a.x !== b.x || a.y !== b.y);
});
test('lista perdida num computador não esvazia o outro; cartão com senha fica; vídeo vai só como cartão', () => {
  const cheio = nomes(em('zorin')); writeFileSync(path.join(dir, 'pop/quadro/cartoes.json'), '[{estragado'); assert.deepEqual(nomes(em('pop')), cheio, 'e volta inteira'); assert.deepEqual(nomes(em('zorin')), cheio);
  rmSync(path.join(dir, 'pop/quadro'), { recursive: true }); assert.deepEqual(nomes(em('pop')), cheio); assert.deepEqual(nomes(em('zorin')), cheio);
  assert.match(em('pop', `q.anotar({ texto: 'a senha é "abacaxi42"' }, null);`).disse, /quadro com cara de senha/);
  const v = path.join(dir, 'v.mp4'); writeFileSync(v, Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(500)]));
  em('pop', `const g = await q.guardarMidia({ caminho: ${JSON.stringify(v)} }); q.publicar({ ...g, titulo: 'Filme' }, { terminal: null, conversa: null, projeto: null, cwd: '/' });`);
  const z = em('zorin'); assert.equal(z.quadro.find((c) => c.t === 'Filme').img, false); assert.ok(!git('-C', la, 'ls-tree', '-r', '--name-only', 'main').includes('.mp4')); assert.ok(!git('-C', la, 'log', '-p', '--all').includes('abacaxi42'));
});
test('cartão de convidado não vai ao GitHub do dono, nem a imagem dele, nem o juízo sobre ele; o que já foi sai', () => {
  const cartao = (t, extra) => `q.publicar({ titulo: '${t}', tipo: 'imagem', bytes: '${PONTO}'${extra} }, agente);`;
  em('zorin', cartao('Da Ana', '') + ` achar('Da Ana').convidado = 'ana-jogo';` + cartao('Meu de hoje', ''));
  const p = em('pop'); assert.ok(p.quadro.some((c) => c.t === 'Meu de hoje')); assert.ok(!p.quadro.some((c) => c.t === 'Da Ana')); assert.doesNotMatch(git('-C', la, 'grep', '-h', 'titulo', 'main', '--', 'comum-fay'), /Da Ana/);
  em('zorin', cartao('Já tinha ido', '')); assert.ok(em('pop').quadro.some((c) => c.t === 'Já tinha ido')); em('zorin', `achar('Já tinha ido').convidado = 'ana-jogo';` + cartao('Outro meu', ''));
  assert.ok(!em('pop').quadro.some((c) => c.t === 'Já tinha ido')); assert.ok(em('zorin').quadro.some((c) => c.t === 'Já tinha ido'), 'aqui ele fica');
  // Pilha só com cartões dele não vai: chegava vazia. Com um meu dentro, vai.
  em('zorin', cartao('Dele 1', '') + cartao('Dele 2', '') + cartao('Meu guardado', '') + ` for (const t of ['Dele 1', 'Dele 2']) achar(t).convidado = 'ana-jogo'; q.colapsar([achar('Dele 1').id, achar('Dele 2').id]);`);
  assert.equal(em('pop').quadro.filter((c) => c.t === 'Cartões colapsados').length, 0); em('zorin', `q.colapsar([achar('Cartões colapsados').id, achar('Meu guardado').id]);`);
  assert.equal(em('pop').quadro.filter((c) => c.t === 'Cartões colapsados').length, 1); em('zorin', `q.tirar(achar('Cartões colapsados').id);`); em('pop');
  // O juízo do dono sobre ele também leva título e nota, e o gosto viaja.
  em('zorin', cartao('Titulo-da-Ana', '') + ` { const c = achar('Titulo-da-Ana'); c.convidado = 'ana-jogo'; q.responder(c.id, { veredito: 'aprovado' }); }` + cartao('Titulo-meu', '') + ` q.responder(achar('Titulo-meu').id, { veredito: 'aprovado' });`);
  const g = git('-C', la, 'show', 'main:comum-fay/gosto.jsonl'); assert.match(g, /Titulo-meu/); assert.doesNotMatch(g, /Titulo-da-Ana/); em('zorin', `q.tirar(achar('Titulo-da-Ana').id); q.tirar(achar('Titulo-meu').id);`); em('pop');
});
test('voltar uma cópia com a sincronia ligada: o mais novo fica nos dois, e o que se tirou depois dela volta (vistoria de 25/12/2026, A2)', () => {
  const nota = (t) => `q.anotar({ texto: 'volta ${t}', x: 0, y: 0 }, null);`, minhas = (r) => nomes(r).filter((t) => t.startsWith('volta ')).map((t) => t.slice(6));
  em('zorin', nota('velha') + nota('mudada') + nota('tirada')); assert.deepEqual(minhas(em('pop')), ['mudada', 'tirada', 'velha']);
  em('zorin', `(await de('copia.mjs')).copiar('2026-12-01');`);
  em('zorin', nota('nova do zorin') + `q.editar(achar('volta mudada').id, { texto: 'volta mudada depois' }); q.tirar(achar('volta tirada').id);`); em('pop', nota('nova do pop')); em('zorin');
  // Fora do núcleo, como o comando: volta, e só então ele abre e sincroniza.
  execFileSync('node', [path.join(nucleo, 'copia.mjs'), 'restaurar', '2026-12-01'], { env: { ...env, FAY_DIR: path.join(dir, 'zorin') } });
  const todas = ['mudada depois', 'nova do pop', 'nova do zorin', 'tirada', 'velha'];
  assert.deepEqual(minhas(em('zorin')), todas); assert.deepEqual(minhas(em('pop')), todas);
  em('zorin', `q.tirar(achar('volta velha').id);`); assert.deepEqual(minhas(em('pop')), todas.slice(0, 4), 'depois disso, tirar volta a valer');
});
