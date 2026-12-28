// A página do quadro sobrevive ao arquivo de origem.
import './casa.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-paginas-')); process.env.FAY_DIR = dir; after(() => rmSync(dir, { recursive: true, force: true }));
const { PaginasGuardadas, arquivoDaPagina, usados } = await import('../nucleo/paginas_guardadas.mjs');
const raiz = path.join(dir, 'origem'), por = (n, t) => { const p = path.join(raiz, n); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, t); return p; };
const guardada = path.join(dir, 'quadro/paginas');

test('leva o que a página usa, inclusive o nome montado, e nada mais', async () => {
  por('e.css', '@font-face{src:url(letras/a.woff2)}'); por('letras/a.woff2', 'w'); por('m.js', 'const f = "fotos/"; img.src = f + n + ".png"; import "./outro.mjs"'); por('outro.mjs', ''); por('fotos/1.png', '1'); por('fotos/2.png', '2');
  por('clipes/x.mp4', 'v'); por('nao-usa.png', 'n'); por('.oculto.json', 's'); writeFileSync(path.join(dir, 'segredo.json'), 's'); symlinkSync(path.join(dir, 'segredo.json'), path.join(raiz, 'atalho.json'));
  const p = por('a.html', '<link rel="stylesheet" href="e.css?v=2"><script src="m.js"></script><script>v.src = `clipes/${x}.mp4`; fetch("atalho.json"); fetch(".oculto.json"); fetch("../segredo.json"); y("https://a.b/c.png")</script><img src="data:image/png;base64,AAAA">');
  assert.deepEqual([...(await usados(p)).arquivos.keys()].sort(), ['a.html', 'clipes/x.mp4', 'e.css', 'fotos/1.png', 'fotos/2.png', 'letras/a.woff2', 'm.js', 'outro.mjs']);
});
test('sumiu o original, vale a cópia; mudou, ela se renova; vazio não passa por cima; versão nova troca', async () => {
  const g = new PaginasGuardadas(), p = por('b.html', '<p>um</p>'), c = { id: 'c1', tipo: 'pagina', pagina: p, versao: 1 };
  g.tocou(c); await g.passar([c]); assert.equal(await arquivoDaPagina(c), p, 'com o original no lugar, é ele');
  writeFileSync(p, '<p>dois, mudou</p>'); await g.passar([c]); writeFileSync(p, ''); await g.passar([c]); rmSync(p); await g.passar([c]);
  const copia = await arquivoDaPagina(c); assert.equal(copia, path.join(guardada, 'c1/b.html')); assert.equal(readFileSync(copia, 'utf8'), '<p>dois, mudou</p>'); assert.equal(new PaginasGuardadas().pesos.get('c1'), 18);
  assert.equal(await arquivoDaPagina({ ...c, pagina: path.join(raiz, 'outra.html') }), null, 'a cópia é daquela página, e não do cartão');
  const nova = { ...c, pagina: por('n.html', 'nova'), versao: 2 }; g.tocou(nova); await g.passar([nova]); assert.ok(existsSync(path.join(guardada, 'c1/n.html')) && !existsSync(path.join(guardada, 'c1/b.html')));
});
test('cartão que saiu: a cópia espera 30 dias, e lista vazia não apaga nada', async () => {
  const g = new PaginasGuardadas(), a = { id: 'a1', tipo: 'pagina', pagina: por('a1.html', 'a'), versao: 1 }, b = { id: 'b1', tipo: 'texto' }, agora = Date.now, tem = () => existsSync(path.join(guardada, 'a1/a1.html'));
  await g.passar([a]); await g.passar([b]); assert.ok(tem());
  try { Date.now = () => agora() + 31 * 864e5; await g.passar([]); assert.ok(tem()); await g.passar([a]); await g.passar([b]); assert.ok(tem(), 'voltou no meio: conta de novo'); Date.now = () => agora() + 63 * 864e5; await g.passar([b]); assert.ok(!tem()); } finally { Date.now = agora; }
});
