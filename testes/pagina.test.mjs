// A página viva num arquivo só: o que entra, o que fica de fora e o que é recusado.
import './casa.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { empacotar } from '../nucleo/pagina.mjs';
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-pagina-')), raiz = path.join(dir, 'p'); mkdirSync(path.join(raiz, 'sub'), { recursive: true });
after(() => rmSync(dir, { recursive: true, force: true }));
const por = (nome, t) => { writeFileSync(path.join(raiz, nome), t); return path.join(raiz, nome); };
const feita = (t) => { const r = empacotar(por('a.html', t)); return { html: r.html.toString(), faltou: r.faltou }; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'); por('fundo.png', PNG); por('sub/letra.woff2', 'LETRA'); por('sub/e.css', '@font-face{src:url(letra.woff2)} b{background:url("../fundo.png")}'); por('p.js', 'const s = "</script>"; window.ok = 1');
writeFileSync(path.join(dir, 'fora.png'), 'FORA'); symlinkSync(path.join(dir, 'fora.png'), path.join(raiz, 'atalho.png')); por('.env', 'x');
const b64 = (t) => Buffer.from(t).toString('base64');

test('estilo, programa, imagem e fonte da pasta entram no arquivo', () => {
  const { html, faltou } = feita('<link rel="stylesheet" href="sub/e.css"><img alt="a>b" src="fundo.png"><script src="p.js" defer></script><i style="background:url(fundo.png)"></i><style>a{background:url(fundo.png)}</style>');
  assert.deepEqual(faltou, []); assert.ok(!/href=|src="(?!data:)/.test(html)); assert.equal(html.split(b64(PNG)).length, 5); assert.ok(html.includes(b64('LETRA')));
  assert.ok(html.includes('window.ok = 1')); assert.equal(html.match(/<\/script>/g).length, 1, 'o fecha-script de dentro não fecha a página');
});
test('o programa da página não é mexido, nem endereço montado por ele', () => {
  const t = '<script>const h = `<img src="${x}">` + \'<img src="fundo.png">\'; if (a<b) go()</script><img src="data:image/png;base64,AA"><a href="#x">x</a>'; assert.deepEqual(feita(t), { html: t, faltou: [] });
});
test('nada de fora da pasta, oculto ou da internet entra, e o dono fica sabendo', () => {
  const { html, faltou } = feita('<img src="../fora.png"><img src="atalho.png"><img src=".env"><img src="nada.png"><script src="https://cdn.x/y.js"></script><script type="module">import a from "./outro.js"</script>');
  assert.ok(!html.includes(b64('FORA'))); assert.deepEqual(faltou.sort(), ['../fora.png', './outro.js', '.env', 'atalho.png', 'https://cdn.x/y.js', 'nada.png']);
});
test('senha escrita na página é recusada; imagem embutida não conta', () => {
  assert.throws(() => feita(`<script>const token = "abc123def456"</script>`), /senha ou chave/); assert.throws(() => empacotar(path.join(raiz, 'sumiu.html')), /não está neste computador/);
  assert.equal(feita(`<img src="data:image/png;base64,/AKIA${'A'.repeat(16)}/">`).faltou.length, 0);
});
test('o que se embute é conferido antes de virar base64, e o que já veio embutido em texto se abre', () => {
  const chave = 'gh' + 'p_' + 'a1'.repeat(18); por('chave.json', JSON.stringify({ x: chave }));
  assert.throws(() => feita('<img src="chave.json">'), /chave\.json.*senha ou chave/); assert.throws(() => feita(`<script src="data:text/javascript;base64,${b64('const k = "' + chave + '"')}"></script>`), /senha ou chave/);
});
test('anotação de marcação e de estilo sai, a do programa se avisa, e o caminho daqui vira til', () => {
  const r = empacotar(por('a.html', '<!-- cliente tal --><style>/* nota */ a{content:"/* fica */"}</style><script>\n// lembrar\nconst p = "/home/alguem/x"</script>')), html = r.html.toString();
  assert.ok(!/cliente tal|nota \*|alguem/.test(html)); assert.ok(html.includes('"/* fica */"') && html.includes('"~/x"')); assert.equal(r.comentarios, true);
  assert.equal(empacotar(por('a.html', '<script>const u = "https://x.y"</script>')).comentarios, false);
});
test('atalho no lugar da própria página é recusado', () => {
  writeFileSync(path.join(dir, 'fora.html'), 'de fora'); symlinkSync(path.join(dir, 'fora.html'), path.join(raiz, 'atalho.html')); assert.throws(() => empacotar(path.join(raiz, 'atalho.html')), /atalho para outra pasta/);
});
