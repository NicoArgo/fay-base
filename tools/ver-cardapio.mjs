// Fotografa as demonstrações do cardápio, quadro a quadro, sem abrir a FAY: é como se confere uma animação sem estar olhando.
//   node tools/ver-cardapio.mjs botoes                 a prateleira inteira, 6 instantes de cada, em .provas/cardapio-botoes-N.png
//   node tools/ver-cardapio.mjs botoes botao-curtir 14 uma só, em 14 instantes, maior
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './limpeza.mjs';
import { BASE, vestir } from '../web/src/cardapio/kit.ts';

const raiz = fileURLToPath(new URL('..', import.meta.url)), [prateleira, so, quantos] = process.argv.slice(2);
const mod = await import(`../web/src/cardapio/${prateleira}.ts`), todos = Object.values(mod).find(Array.isArray).filter((r) => !so || r.id === so), Q = Number(quantos) || (so ? 12 : 6), L = so ? 330 : 270, A = Math.round((L * 2) / 3);
const POR = so ? 1 : 8, folhas = Array.from({ length: Math.ceil(todos.length / POR) }, (_, i) => todos.slice(i * POR, i * POR + POR));
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-cardapio-')); mkdirSync(path.join(raiz, '.provas'), { recursive: true });
const seguro = (x) => JSON.stringify(x).replaceAll('</', '<\\/');
const pagina = (l) => `<!doctype html><meta charset=utf-8><style>body{margin:12px;background:#222;color:#fff;font:13px sans-serif}section{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px}h2{flex:0 0 100%;font-size:14px;margin:0}figure{margin:0}figcaption{font-size:11px;color:#aaa}.v{width:${L}px;height:${A}px}</style><body><script>
const base=${seguro(BASE)};for(const r of ${seguro(l.map((r) => ({ id: r.id, nome: r.nome, volta: r.volta, css: r.css, html: vestir(r) })))}){const s=document.createElement('section');s.innerHTML='<h2></h2>';s.firstChild.textContent=r.id+'  '+r.nome+'  '+r.volta+' s';
for(let i=0;i<${Q};i++){const t=r.volta*(i+.5)/${Q},f=document.createElement('figure'),v=document.createElement('div');v.className='v';v.style.setProperty('--q','0s');v.style.setProperty('--cabe',${L / 300});const h=v.attachShadow({mode:'open'}),c=new CSSStyleSheet();c.replaceSync(base+r.css);h.adoptedStyleSheets=[c];h.innerHTML=r.html;f.append(v);f.insertAdjacentHTML('beforeend','<figcaption>'+t.toFixed(2)+' s</figcaption>');s.append(f);v.dataset.t=t}
document.body.append(s)}
for(const v of document.querySelectorAll('.v'))for(const a of v.shadowRoot.getAnimations())a.currentTime=v.dataset.t*1000;
</script>`;
for (const [i, l] of folhas.entries()) {
  const html = path.join(dir, i + '.html'), png = path.join(raiz, '.provas', `cardapio-${so || prateleira}-${i + 1}.png`), col = so ? 4 : Q; writeFileSync(html, pagina(l));
  const alto = Math.ceil(Q / col) * (A + 22) * l.length + 30 * l.length + 30;
  await new Promise((ok) => spawn('google-chrome', ['--headless=new', '--mute-audio', '--no-first-run', '--hide-scrollbars', '--user-data-dir=' + path.join(dir, 'chrome'), `--window-size=${col * (L + 4) + 30},${alto}`, '--virtual-time-budget=1500', '--screenshot=' + png, 'file://' + html], { stdio: 'ignore' }).on('exit', ok));
  console.log(png);
}
rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
