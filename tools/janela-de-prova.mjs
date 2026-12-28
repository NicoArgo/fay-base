// Abre a FAY de verdade sem aparecer na tela do dono: sem cabeça, muda, sem D-Bus, com pasta e porta próprias.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encerrarNoFim } from './limpeza.mjs';
const raiz = fileURLToPath(new URL('..', import.meta.url));
export const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Um X só da prova, para gravar tela de verdade sem ver a do dono. Sem ele, a prova segue sem cabeça e pula a gravação.
    Para ter (não pede senha): apt-get download xvfb && dpkg -x xvfb_*.deb .provas/xvfb */
export async function telaVirtual() {
  const bin = [path.join(raiz, '.provas/xvfb/usr/bin/Xvfb'), '/usr/bin/Xvfb'].find(existsSync);
  if (!bin) return null;
  const p = spawn(bin, ['-displayfd', '3', '-screen', '0', '1440x900x24', '-nolisten', 'tcp'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] });
  encerrarNoFim(p);
  return new Promise((ok) => { p.once('exit', () => ok(null)); p.stdio[3].once('data', (b) => { p.unref(); p.stdio[3].destroy(); /* não segura quem o abriu */ ok(':' + String(b).trim()); }); });
}
export async function abrirJanela({ tela = null, dir, porta = 20000 + Math.floor(Math.random() * 20000), env = {}, som = null, largura = 1440, altura = 900, lancador = null, aoAbrir = 'antes' }) {
  const e = { ...process.env, FAY_DIR: dir, FAY_PROVA: '1', PULSE_SERVER: 'unix:/nao-existe', PIPEWIRE_REMOTE: 'nao-existe', DBUS_SESSION_BUS_ADDRESS: 'unix:path=/nao-existe', ...env };
  if (tela) Object.assign(e, { DISPLAY: tela, FAY_PROVA_TELA: '1' });
  delete e.ELECTRON_RUN_AS_NODE; if (!env.WAYLAND_DISPLAY) delete e.WAYLAND_DISPLAY;
  const app = spawn(lancador ?? path.join(raiz, 'node_modules/electron/dist/electron'), [...(lancador ? [] : [raiz, '--ozone-platform=' + (tela ? 'x11' : 'headless')]), '--no-sandbox', '--mute-audio', '--disable-gpu', '--use-fake-device-for-media-stream', ...(som ? [`--use-file-for-fake-audio-capture=${som}`] : []), `--remote-debugging-port=${porta}`], { env: e, stdio: ['ignore', 'pipe', 'pipe'] });
  // Interrompido no meio, não deixa janela órfã (22/12/2026: uma segurou a porta e a rodada seguinte falou com ela).
  encerrarNoFim(app);
  let saida = ''; for (const f of [app.stdout, app.stderr]) f.on('data', (d) => { saida += d; });
  let alvo;
  for (let i = 0; i < 80 && !alvo; i++) { await esperar(150); try { alvo = (await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json()).find((a) => a.type === 'page' && a.url.startsWith('file:') && a.url.includes('index.html')); } catch { /* subindo */ } }
  if (!alvo) { app.kill(); throw new Error('a janela não abriu:\n' + saida.slice(-1500)); }
  const s = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok) => { s.onopen = ok; });
  let n = 0; const pend = new Map(); const erros = [];
  s.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.method === 'Runtime.exceptionThrown') erros.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') erros.push(d.params.entry.text + ' ' + (d.params.entry.url ?? ''));
    pend.get(d.id)?.(d); pend.delete(d.id);
  };
  const cdp = (method, params = {}) => new Promise((ok, nao) => {
    const id = ++n; const r = setTimeout(() => { pend.delete(id); nao(new Error('sem resposta: ' + method + ' ' + (params.expression || '').slice(0, 90))); }, 8000);
    pend.set(id, (d) => { clearTimeout(r); ok(d); }); s.send(JSON.stringify({ id, method, params }));
  });
  await cdp('Runtime.enable'); await cdp('Log.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 1, mobile: false });
  await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  const js = async (expression) => { const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result?.result?.value; };
  const ate = async (expr, oque, prazo = 8000) => { for (const fim = Date.now() + prazo; Date.now() < fim;) { const r = await js(expr); if (r) return r; await esperar(60); } throw new Error('não chegou: ' + oque); };
  /** `location.reload()` não serve: a janela recusa navegação pedida pela página, e a prova seguia na mesma sem saber (23/12/2026). */
  const recarregar = async () => { await js(`window.velha = true`); await cdp('Page.enable'); await cdp('Page.reload'); await ate(`!window.velha && document.readyState === 'complete' && !!document.querySelector('.app')`, 'janela recarregada'); };
  // A tela inicial é a conversa, e quase toda prova quer os terminais. Vale também depois de a prova gravar as preferências dela e recarregar.
  if (aoAbrir) {
    const por = (forca) => `(() => { try { const p = JSON.parse(localStorage.getItem('fay.preferencias') || '{}'); if (${forca} || !p.aoAbrir) localStorage.setItem('fay.preferencias', JSON.stringify({ ...p, aoAbrir: ${JSON.stringify(aoAbrir)} })) } catch { /* página sem armazenamento */ } })()`;
    await cdp('Page.enable'); await cdp('Page.addScriptToEvaluateOnNewDocument', { source: por(false) });
    await ate(`document.readyState === 'complete' && !!localStorage.getItem('fay.preferencias')`, 'preferências de fábrica'); await js(por(true)); await recarregar();
  }
  const texto = (t) => cdp('Input.insertText', { text: t });
  const tecla = async (key, { ctrl, shift, alt, code = key, cod = 0, text } = {}) => {
    const p = { key, code, windowsVirtualKeyCode: cod, modifiers: (alt ? 1 : 0) | (ctrl ? 2 : 0) | (shift ? 8 : 0) };
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...p, ...(text ? { text } : {}) }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...p });
  };
  const so = (type) => (key, { ctrl, shift, code = key, cod = 0 } = {}) => cdp('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: cod, modifiers: (ctrl ? 2 : 0) | (shift ? 8 : 0) });
  const baixar = so('rawKeyDown'), subir = so('keyUp');
  const enter = (o = {}) => tecla('Enter', { cod: 13, text: '\r', ...o });
  /** Clique de mouse de verdade no meio do elemento que tem esse seletor e esse texto. */
  const clicar = async (seletor, contem = '', segura = 0) => {
    const r = await ate(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(seletor)})].find(e => (e.getAttribute('aria-label') || '' ) === ${JSON.stringify(contem)} || e.textContent.includes(${JSON.stringify(contem)})); if (!e || e.disabled) return null; e.scrollIntoView({block:'nearest'}); const b = e.getBoundingClientRect(); return { x: b.x + b.width/2, y: b.y + b.height/2 } })()`, seletor + ' ' + contem);
    for (const type of ['mousePressed', 'mouseReleased']) { await cdp('Input.dispatchMouseEvent', { type, ...r, button: 'left', clickCount: 1 }); if (segura && type === 'mousePressed') await esperar(segura); }
    await esperar(80);
  };
  /** Botão que só age segurado: o tempo de fábrica é 0,8 s. */
  const segurar = (seletor, contem = '', ms = 1000) => clicar(seletor, contem, ms);
  /** Só passa o ponteiro por cima; com números, vai ao ponto. */
  const passar = async (seletor) => {
    const p = Array.isArray(seletor) ? { x: seletor[0], y: seletor[1] } : await ate(`(() => { const b = document.querySelector(${JSON.stringify(seletor)})?.getBoundingClientRect(); return b && { x: b.x + b.width / 2, y: b.y + b.height / 2 } })()`, seletor);
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p });
  };
  /** Troca o que se vê pelo seletor, como quem usa: clica no ícone e sai de cima. */
  const verModo = async (nome) => { await clicar('.seletor [role=radio]', nome); await ate(`document.querySelector('.seletor [aria-checked="true"]').textContent.includes(${JSON.stringify(nome)})`, 'modo ' + nome); await passar([720, 880]); await esperar(300); };
  const foto = async (arquivo) => { mkdirSync(path.dirname(arquivo), { recursive: true }); writeFileSync(arquivo, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); };
  const arrastar = async (de, ate_) => {
    const m = (type, [x, y]) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1 });
    await m('mousePressed', de); for (let i = 1; i <= 8; i++) await m('mouseMoved', [de[0] + (ate_[0] - de[0]) * i / 8, de[1] + (ate_[1] - de[1]) * i / 8]); await m('mouseReleased', ate_); await esperar(80);
  };
  const fechar = async () => { s.close(); app.kill(); await new Promise((ok) => { if (app.exitCode !== null || app.signalCode) ok(); else app.once('exit', ok); }); };
  return { cdp, recarregar, js, ate, texto, tecla, baixar, subir, enter, clicar, segurar, passar, verModo, arrastar, foto, fechar, erros, porta };
}
