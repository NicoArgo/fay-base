// O computador: o que não se apaga daqui, a leitura do disco e a conta por programa.
// Apagar só com limpador de mentira, dentro da pasta de teste: sem ele o disco recusa a lixeira (22/12/2026).
import './casa.mjs';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { Disco, bibliotecasDe, lerAcf, lerDu, lerFlatpak, mostrar, protegido } from '../nucleo/disco.mjs';
import { Processos, lideres, nomeDe, programa, resumir } from '../nucleo/processos.mjs';

const casa = '/home/eu', regras = { casa, guardados: [[casa + '/.config/fay', 'dados da FAY'], [casa + '/.cache/huggingface', 'voz']], fixas: [casa + '/Documentos'], projetos: [casa + '/github/covil'] };

test('o que não se apaga daqui: fora da pasta pessoal, pasta padrão, configuração, o que é da FAY e projeto inteiro', () => {
  for (const [p, re] of [['/etc/passwd', /Fora/], [casa, /Fora/], [casa + '/../outro/x', /Fora/], ['relativo', /inválido/], [casa + '/a\0b', /inválido/], [casa + '/.config', /configuração/], [casa + '/Documentos', /padrão/],
    [casa + '/.config/fay/quadro.json', /dados da FAY/], [casa + '/.cache/huggingface/hub', /voz/], [casa + '/github', /projeto da FAY dentro/], [casa + '/github/covil', /É um projeto/]]) assert.match(protegido(p, regras), re, p);
  for (const p of [casa + '/winboat', casa + '/Documentos/velho.zip', casa + '/.cache/pip', casa + '/github/covil/node_modules', casa + '/.config/faysca']) assert.equal(protegido(p, regras), '', p);
});
test('a leitura do du aguenta nome com quebra de linha, e o comando mostrado aguenta espaço e aspa', () => {
  assert.deepEqual(lerDu('12\t/a/b\n c\x004\t/a\x00'), [{ kb: 12, caminho: '/a/b\n c' }, { kb: 4, caminho: '/a' }]);
  assert.equal(mostrar(['gio', 'trash', '--', "/home/eu/Área de trabalho/o'que"]), `gio trash -- '/home/eu/Área de trabalho/o'\\''que'`);
});
test('jogo da Steam: nome, tamanho e o que é ferramenta dela; bibliotecas em outros discos', () => {
  const acf = (id, nome, t) => `"AppState"\n{\n\t"appid"\t\t"${id}"\n\t"name"\t\t"${nome}"\n\t"SizeOnDisk"\t\t"${t}"\n}`;
  assert.deepEqual(lerAcf(acf(920210, 'LEGO', 2048 * 1024)), { id: '920210', nome: 'LEGO', kb: 2048, ferramenta: false });
  assert.equal(lerAcf(acf(1, 'Proton Experimental', 9)).ferramenta, true); assert.equal(lerAcf('lixo'), null);
  assert.deepEqual(bibliotecasDe('"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"/home/eu/.steam"\n\t}\n\t"1"\n\t{\n\t\t"path"\t\t"/media/eu/Jogos"\n'), ['/home/eu/.steam', '/media/eu/Jogos']);
});
test('programa do flatpak: o tamanho vem em unidade decimal, com um espaço que o LC_ALL=C troca por "?"', () => {
  assert.deepEqual(lerFlatpak('com.x.Y\tNome Y\t608.3?MB\tuser\ncom.z.W\tW\t2.3\u00a0GB\tsystem\nlinha torta\n'), [{ id: 'com.x.Y', nome: 'Nome Y', kb: Math.round(608.3e6 / 1024), onde: 'user' }, { id: 'com.z.W', nome: 'W', kb: Math.round(2.3e9 / 1024), onde: 'system' }]);
});
test('de verdade: a pasta vem do maior para o menor, diz o que é protegido e não sai da pasta pessoal; sem gio de teste, recusa a lixeira', async () => {
  const c = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'fay-disco-'))), por = (n, kb = 1) => { mkdirSync(path.dirname(path.join(c, n)), { recursive: true }); writeFileSync(path.join(c, n), Buffer.alloc(kb * 1024, 1)); };
  por('grande/a.bin', 900); por('pequeno.txt', 4); por('.config/fay/gosto.json'); por('github/covil/node_modules/x.js', 50); por('Documentos/nota.txt');
  writeFileSync(path.join(c, '.config/user-dirs.dirs'), 'XDG_DOCUMENTS_DIR="$HOME/Documentos"\n');
  try {
    const d = new Disco({ casa: c, projetos: () => [path.join(c, 'github/covil')], guardados: [[path.join(c, '.config/fay'), 'dados da FAY']] }), r = await d.pasta();
    assert.equal(r.itens[0].nome, 'grande'); assert.ok(r.itens[0].pasta && r.itens[0].kb >= 900 && r.kb > r.itens[0].kb); assert.equal(r.itens[0].protegido, '');
    assert.match(r.itens.find((i) => i.nome === 'github').protegido, /projeto da FAY dentro/); assert.match(r.itens.find((i) => i.nome === 'Documentos').protegido, /padrão/);
    assert.equal(r.itens.find((i) => i.nome === 'pequeno.txt').comando, `gio trash -- ${c}/pequeno.txt`);
    await assert.rejects(d.pasta({ pasta: '/etc' }), /pasta pessoal/); await assert.rejects(d.pasta({ pasta: c + '/nao-tem' }), /não existe/);
    // O gio do sistema mexeria na lixeira de verdade do dono: numa pasta pessoal de teste ele nem chega a rodar.
    await assert.rejects(d.apagar({ caminho: c + '/pequeno.txt' }), /gio de teste|Não achei o gio/);
    await assert.rejects(d.apagar({ caminho: c + '/.config/fay/gosto.json' }), /dados da FAY/); await assert.rejects(d.apagar({}), /não existe/);
    assert.deepEqual((await d.pasta({ deNovo: true })).itens.map((i) => i.nome).sort(), ['.config', 'Documentos', 'github', 'grande', 'pequeno.txt']);
  } finally { rmSync(c, { recursive: true, force: true }); }
});

const p = (pai, exe, mb, total = 0, nasceu = 1, args = [exe]) => ({ pai, exe, mb, total, nasceu, args });
test('um programa é a família de mesmo executável: as abas do navegador somam, e o que ele abriu fica à parte', () => {
  const procs = new Map([[10, p(1, 'chrome', 100)], [11, p(10, 'chrome', 50)], [12, p(11, 'chrome', 25)], [20, p(10, 'jogo', 500)], [30, p(1, 'chrome', 7)]]);
  assert.deepEqual([...lideres(procs)], [[10, 10], [11, 10], [12, 10], [20, 20], [30, 30]]);
  assert.equal(nomeDe(p(1, 'node', 0, 0, 1, ['node', '--no-warnings', '/x/provar.mjs'])), 'node: provar.mjs'); assert.equal(nomeDe(p(1, 'electron', 0, 0, 1, ['electron', '.'])), 'electron');
  assert.equal(programa('2.1.355', 'claude'), 'claude'); assert.equal(programa('', 'kworker'), 'kworker'); assert.equal(programa('steam', 'x'), 'steam');
});
test('a conta por programa: memória somada, processador entre duas fotos, a FAY numa linha só e a sessão sem botão', () => {
  const antes = { quando: 0, procs: new Map([[10, p(1, 'chrome', 100, 1000)], [11, p(10, 'chrome', 50, 0)], [40, p(1, 'node', 30, 0)], [41, p(40, 'claude', 200, 50)], [50, p(1, 'cosmic-comp', 90, 0)], [60, p(1, 'velho', 1, 999, 5)]]) };
  const agora = { quando: 10000, procs: new Map([[10, p(1, 'chrome', 100, 1500)], [11, p(10, 'chrome', 60, 500)], [40, p(1, 'node', 30, 100)], [41, p(40, 'claude', 200, 50)], [50, p(1, 'cosmic-comp', 90, 0)], [60, p(1, 'novo', 1, 200, 77)]]) };
  // Número de processo reaproveitado: o "novo" tem o 60 do "velho", e o que o velho gastou não é dele.
  const r = resumir(antes, agora, { fay: new Set([40]), naPlaca: new Map([[11, 300]]) });
  assert.deepEqual(r.map((g) => [g.nome, g.tipo, g.processos, g.memoria, g.processador, g.placa]), [['FAY e os terminais dela', 'fay', 2, 230, 10, 0], ['chrome', 'seu', 2, 160, 100, 300], ['cosmic-comp', 'sistema', 1, 90, 0, 0], ['novo', 'seu', 1, 1, 20, 0]]);
  assert.equal(resumir(null, agora)[0].processador, null);
});
test('de verdade: mede sem entregar os números dos processos', async () => {
  const m = await new Processos().medir();
  assert.ok(m.grupos.some((x) => x.tipo === 'fay' && x.memoria > 0) && m.nucleos > 0); assert.ok(m.grupos.every((x) => !('pids' in x)));
});

// ---------- o que apaga de verdade, com limpadores de mentira dentro da pasta de teste ----------
// O `gio` de mentira move para a lixeira da própria pasta. Sem ele o disco recusa (teste acima), e é isso que protege a lixeira do dono.
const comLimpadores = async (f) => {
  const c = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'fay-disco-'))), por = (n, t = 'x') => { mkdirSync(path.dirname(path.join(c, n)), { recursive: true }); writeFileSync(path.join(c, n), t); };
  const T = c + '/.local/share/Trash/files', diario = c + '/diario.txt', programa = (n, corpo) => { por('bin/' + n, `#!/bin/sh\nprintf '%s\\n' "${n} $*" >> '${diario}'\n${corpo}\n`); chmodSync(path.join(c, 'bin', n), 0o755); };
  mkdirSync(T, { recursive: true });
  programa('gio', `[ -e '${c}/quebra' ] && { echo 'gio: sem espaço na lixeira' >&2; exit 1; }\nsleep 0.1\ncase "$2" in --) mv -- "$3" '${T}/' ;; --empty) rm -rf '${T}' ; mkdir '${T}' ;; esac`);
  programa('pip', `rm -rf '${c}/.cache/pip'`);
  const d = new Disco({ casa: c, env: () => ({ PATH: c + '/bin:/usr/bin:/bin' }), projetos: () => [c + '/github/covil'], guardados: [[c + '/.config/fay', 'dados da FAY']] });
  try { await f({ c, d, por, T, tem: (n) => existsSync(path.join(c, n)), feito: () => (existsSync(diario) ? readFileSync(diario, 'utf8').trim().split('\n') : []) }); } finally { rmSync(c, { recursive: true, force: true }); }
};
test('apagar manda para a lixeira só o que se pediu, com qualquer nome, e a lista se refaz', () => comLimpadores(async ({ c, d, por, T, tem, feito }) => {
  por("velho/o'que é $(isto) \n.zip"); por('velho/fica.txt'); por('-rf'); por('alvo/dentro.txt'); symlinkSync(c + '/alvo', c + '/atalho');
  assert.ok((await d.pasta()).itens.some((i) => i.nome === '-rf'));
  const r = await d.apagar({ caminho: c + "/velho/o'que é $(isto) \n.zip" }); assert.ok(r.liberou === null || r.liberou >= 0);
  assert.ok(!tem("velho/o'que é $(isto) \n.zip") && tem('velho/fica.txt')); assert.ok(existsSync(T + "/o'que é $(isto) \n.zip"), 'de lá ele volta');
  await d.apagar({ caminho: c + '/-rf' }); assert.ok(existsSync(T + '/-rf')); assert.ok(!(await d.pasta()).itens.some((i) => i.nome === '-rf'), 'a medida guardada não vale mais');
  await d.apagar({ caminho: c + '/atalho' }); assert.ok(!tem('atalho') && tem('alvo/dentro.txt'), 'atalho apagado não leva o que ele aponta');
  assert.equal(feito().filter((l) => l.startsWith('gio trash --')).length, 3);
}));
test('o que é protegido não chega ao gio, nem por atalho nem com ".." no caminho', () => comLimpadores(async ({ c, d, por, tem, feito }) => {
  por('.config/fay/gosto.json'); por('github/covil/x.js'); por('livre/a'); symlinkSync(c + '/.config/fay', c + '/livre/volta');
  for (const x of ['.config/fay/gosto.json', 'github/covil', 'github', 'livre/volta/gosto.json', 'livre/../.config/fay/gosto.json', '.config', '../' + path.basename(c), 'nao-tem']) await assert.rejects(d.apagar({ caminho: c + '/' + x }), undefined, x);
  await assert.rejects(d.apagar({ caminho: '/etc/hostname' }), /Fora/); assert.deepEqual(feito(), []); assert.ok(tem('.config/fay/gosto.json') && tem('github/covil/x.js'));
}));
test('esvaziar e limpar cache rodam só o comando à vista, um por vez; falhou, diz por quê e libera a vez', () => comLimpadores(async ({ c, d, por, T, tem, feito }) => {
  por('.local/share/Trash/files/velho.zip'); por('.cache/pip/roda.whl'); por('.cache/uv/fica'); por('a.txt');
  const um = d.esvaziar(); await assert.rejects(d.limpar({ id: 'pip' }), /em curso/); await um; assert.ok(!existsSync(T + '/velho.zip'));
  await d.limpar({ id: 'pip' }); assert.ok(!tem('.cache/pip') && tem('.cache/uv/fica')); assert.deepEqual(feito(), ['gio trash --empty', 'pip cache purge']);
  await assert.rejects(d.limpar({ id: '../x' }), /Não conheço/);
  por('quebra'); await assert.rejects(d.apagar({ caminho: c + '/a.txt' }), /sem espaço na lixeira/); assert.ok(tem('a.txt'));
  rmSync(c + '/quebra'); await d.apagar({ caminho: c + '/a.txt' }); assert.ok(!tem('a.txt'));
}));
test('o limpador do sistema nunca roda numa pasta de teste', () => comLimpadores(async ({ c, d, feito }) => {
  rmSync(c + '/bin/gio'); rmSync(c + '/bin/pip'); symlinkSync('/bin/true', c + '/bin/gio'); symlinkSync('/bin/true', c + '/bin/pip'); // o atalho está na pasta, o programa não
  await assert.rejects(d.esvaziar(), /gio de teste/); await assert.rejects(d.limpar({ id: 'pip' }), /limpador de teste/); assert.deepEqual(feito(), []);
}));
