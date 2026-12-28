// A janela da FAY. Os terminais moram no núcleo (nucleo/nucleo.mjs); aqui só se mostra e se digita.
const { app, BrowserWindow, Notification, ClipboardItem, clipboard, desktopCapturer, dialog, globalShortcut, ipcMain, Menu, protocol, screen, shell, systemPreferences } = require('electron');
const { spawn } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { Readable } = require('node:stream');
const { fileURLToPath } = require('node:url');

const PROVA = !!process.env.FAY_PROVA;
const MAC = process.platform === 'darwin', COMO_MAC = (process.env.FAY_SISTEMA || process.platform) === 'darwin'; // o segundo só muda a tela, para se provar no Linux
/** Mesmo pelo XWayland, quem manda em atalho, teclado e captura é o Wayland. */
const WAYLAND = !!process.env.WAYLAND_DISPLAY;
/** O que `fay --acao=voz` pede: no COSMIC, que não deixa programa registrar atalho, um atalho do sistema chama isto. */
const acaoDe = (args) => ['voz', 'gravar', 'treino'].find((q) => args.includes('--acao=' + q)) ?? null;
app.setName('FAY');
app.setDesktopName?.('fay.desktop');
if (process.env.FAY_DIR) app.setPath('userData', path.join(process.env.FAY_DIR, 'janela'));
if (!app.requestSingleInstanceLock()) app.exit(0);

const ARQ = path.join(app.getPath('userData'), 'janela.json');
let limites = { width: 1440, height: 900 };
try { limites = { ...limites, ...JSON.parse(fs.readFileSync(ARQ, 'utf8')) }; } catch { /* primeira vez */ }

/** O código com que esta janela foi construída, lido ao abrir: depois, a pasta pode ganhar outra construção. Sem o arquivo, ela é de antes do aviso. */
const MARCA = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'web', 'dist', 'versao.json'), 'utf8')); } catch { return undefined; } })();
let atualizando = null;
let janela = null, nucleo = null, celular = null, ligandoCelular = null, ligando = null, saindo = false, fonte = null, tecla = null;
const mandar = (m) => { if (janela && !janela.isDestroyed()) janela.webContents.send('fay:evento', m); };
const mostrar = () => { if (!janela) return; if (janela.isMinimized()) janela.restore(); janela.show(); janela.focus(); };

function ligar() {
  if (nucleo) return Promise.resolve(nucleo);
  return (ligando ??= import('../nucleo/cliente.mjs')
    .then(({ conectar }) => conectar({ aoEvento: mandar, aoCair: () => { nucleo = null; if (!saindo) mandar({ ev: 'caiu' }); } }))
    // Núcleo de antes desta versão não conhece o pedido, e não faz falta.
    .then((n) => { n.pedir('souJanela', { pid: process.pid }).catch(() => {}); return (nucleo = n); }).finally(() => { ligando = null; }));
}

/** O celular fala com um processo à parte (nucleo/celular.mjs), que segue vivo com a janela fechada, como o núcleo. */
function ligarCelular() {
  if (celular) return Promise.resolve(celular);
  return (ligandoCelular ??= (async () => {
    const [{ conectar }, { SOQUETE_CELULAR }, { impressaoDoNucleo }] = await Promise.all([import('../nucleo/cliente.mjs'), import('../nucleo/caminhos.mjs'), import('../nucleo/versao.mjs')]);
    const entrar = () => { const c = conectar({ soquete: SOQUETE_CELULAR, programa: './celular.mjs', aoEvento: mandar, aoCair: () => { celular = null; } }); return c; };
    let c = await entrar();
    // Processo de antes de uma atualização: este não segura terminal nenhum, então troca sem perguntar.
    if ((await c.pedir('situacao')).versao !== impressaoDoNucleo(path.join(__dirname, '..'))) { await c.pedir('encerrar').catch(() => {}); c.fechar(); await new Promise((ok) => setTimeout(ok, 600)); c = await entrar(); }
    return (celular = c);
  })().finally(() => { ligandoCelular = null; }));
}

/** No Electron 44 a área de transferência só tem a forma assíncrona: `readImage` não existe mais, e colar imagem falhava (22/12/2026). */
async function lerArea() {
  let imagem = null, lista = '';
  for (const i of await clipboard.read()) {
    const ler = async (t) => Buffer.from(await (await i.getType(t)).arrayBuffer());
    if (!imagem && i.types.includes('image/png')) imagem = (await ler('image/png')).toString('base64') || null;
    // Arquivo copiado no gerenciador chega como lista de endereços; o texto junto é só o caminho.
    if (i.types.includes('text/uri-list')) lista += '\n' + (await ler('text/uri-list')).toString('utf8');
  }
  const texto = await clipboard.readText(), arquivos = lista.split(/\r?\n/).flatMap((u) => { try { return u.startsWith('file://') ? [fileURLToPath(u.trim())] : []; } catch { return []; } });
  return { imagem, texto, arquivos, marca: createHash('sha1').update(JSON.stringify([imagem, texto, arquivos])).digest('hex') };
}
// ---------- foto das páginas do quadro ----------
const FOTOS = path.join(app.getPath('userData'), 'fotos-de-paginas'); let filaDeFotos = Promise.resolve(), gastoDeAntes = null;
const enderecoDa = (c) => c.endereco ?? `fay-pagina://${c.id}/${encodeURIComponent(path.basename(c.pagina))}`;
async function cartaoDaPagina(id) {
  if (!/^[\w-]{1,64}$/.test(id)) throw new Error('Cartão desconhecido.');
  const c = (await (await ligar()).pedir('estado')).cartoes.find((x) => x.id === id); if (c?.tipo !== 'pagina') throw new Error('Este cartão não é uma página.');
  return c;
}
/** Numa janela que ninguém vê, muda e sem origem própria, como na moldura do quadro: o cartão pode estar fora da vista, reduzido ou coberto. */
async function fotografar(url, altura) {
  const w = new BrowserWindow({ show: false, width: 1280, height: altura, useContentSize: true, frame: false, webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false } });
  try {
    const wc = w.webContents; let quadro = null; wc.on('paint', (_e, _parte, imagem) => { quadro = imagem; }); wc.setAudioMuted(true); wc.setWindowOpenHandler(() => ({ action: 'deny' })); wc.on('will-navigate', (e) => e.preventDefault());
    const moldura = `<body style="margin:0;background:#fff"><iframe sandbox="allow-scripts allow-forms" src="${url.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" style="border:0;width:1280px;height:${altura}px;display:block"></iframe>`;
    await Promise.race([wc.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(moldura)), new Promise((ok) => setTimeout(ok, 12000))]);
    await new Promise((ok) => setTimeout(ok, 1500)); // o que entra com animação já assentou
    // O capturePage às vezes fotografava antes do desenho: 1280 x 1280, tudo branco (25/12/2026). O quadro pintado é o que se vê.
    const lisa = (b) => { for (let i = 4; i < b.length; i += 4) if (b[i] !== b[0] || b[i + 1] !== b[1] || b[i + 2] !== b[2]) return false; return true; };
    let foto = null;
    for (let i = 0; i < 5; i++) {
      // Com outra janela sem cabeça já desenhada, esta às vezes nasce com 1 x 1 (medido em 25/12/2026).
      if (w.getContentSize().join() !== '1280,' + altura) { w.setContentSize(1280, altura); await new Promise((ok) => setTimeout(ok, 400)); }
      quadro = null; wc.invalidate(); for (let k = 0; k < 20 && !quadro; k++) await new Promise((ok) => setTimeout(ok, 50));
      const m = quadro?.getSize(); if (!m?.width || Math.abs(m.width / m.height / (1280 / altura) - 1) > 0.02) { await new Promise((ok) => setTimeout(ok, 300)); continue; }
      foto = quadro; if (!lisa(quadro.toBitmap())) break;
      await new Promise((ok) => setTimeout(ok, 500)); // lisa: ou a página é assim, ou ainda não desenhou
    }
    if (!foto) throw new Error('Não consegui fotografar a página. Tente de novo.');
    return foto.resize({ width: 1280, height: altura });
  } finally { w.destroy(); }
}
async function fotoParada({ id, altura }) {
  const c = await cartaoDaPagina(id), h = Math.round(Math.max(200, Math.min(4000, Number(altura) || 800)) / 20) * 20;
  const daqui = c.pagina ? await (await import('../nucleo/paginas_guardadas.mjs')).arquivoDaPagina(c) : null;
  if (c.pagina && !daqui) throw new Error('O arquivo desta página não está mais neste computador.'); // fotografar o "não achei" o guardaria como se fosse ela (27/12/2026)
  const mudou = daqui ? await fs.promises.stat(daqui).then((s) => Math.round(s.mtimeMs), () => 0) : 0, nome = `${id}_${c.versao}_${h}_${mudou}.jpg`, arquivo = path.join(FOTOS, nome);
  const guardada = await fs.promises.readFile(arquivo).catch(() => null);
  // Endereço de servidor muda sem ninguém dizer: tira outra, e a guardada vale se ele não responder.
  if (guardada && !c.endereco) return guardada.toString('base64');
  let foto; try { foto = (await fotografar(enderecoDa(c), h)).toJPEG(85); } catch (e) { if (guardada) return guardada.toString('base64'); throw e; }
  await fs.promises.mkdir(FOTOS, { recursive: true, mode: 0o700 });
  // Fica uma por cartão, e as de cartão que saiu do quadro vão embora junto.
  const ha = new Set((await (await ligar()).pedir('estado')).cartoes.map((x) => x.id));
  for (const f of await fs.promises.readdir(FOTOS)) { const dono = f.split('_')[0]; if (dono === id || !ha.has(dono)) await fs.promises.rm(path.join(FOTOS, f), { force: true }); }
  await fs.promises.writeFile(arquivo, foto, { mode: 0o600 });
  return foto.toString('base64');
}
// O que é da janela, e não do núcleo.
const locais = {
  escolherPasta: async () => (await dialog.showOpenDialog(janela, { title: 'Escolher a pasta do projeto', properties: ['openDirectory', 'createDirectory'] })).filePaths[0] || null,
  copiar: async (t) => { if (typeof t === 'string') await clipboard.writeText(t); },
  colar: () => clipboard.readText(),
  /** O que está na área de transferência. `marca` diz se ainda é o que o quadro copiou ou se outro programa pôs coisa nova. */
  lerAreaDeTransferencia: () => lerArea(),
  /** Os cartões copiados saem também para os outros programas: a imagem, ou o texto. Devolve a marca. */
  copiarDoQuadro: async ({ texto, imagem }) => {
    if (imagem) await clipboard.write([new ClipboardItem({ 'image/png': new Blob([Buffer.from(String(imagem), 'base64')], { type: 'image/png' }) })]); else await clipboard.writeText(String(texto));
    return (await lerArea()).marca;
  },
  /** A página do cartão, para ser a capa dela no Covil. */
  fotografarPagina: async (id) => { const c = await cartaoDaPagina(id); if (!c.pagina) throw new Error('Este cartão não é uma página.'); return (await fotografar(enderecoDa(c), 800)).toPNG().toString('base64'); },
  /** A página parada, na proporção do cartão: é o que o quadro mostra enquanto o mouse não está em cima. Uma foto por vez; guardada, vale até a página mudar. */
  fotoParada: (a) => (filaDeFotos = filaDeFotos.catch(() => {}).then(() => fotoParada(a))),
  /** Processador e memória desta janela, e de cada página viva do quadro. O processador é o gasto desde a pergunta anterior: a primeira não sabe. */
  gastoDaJanela: async () => {
    const { lerMB } = await import('../nucleo/partes.mjs'), agora = Date.now(), antes = gastoDeAntes, usou = new Map(app.getAppMetrics().map((p) => [p.pid, p.cpu.cumulativeCPUUsage ?? null]));
    gastoDeAntes = { agora, usou };
    const cpu = (pid) => (antes && agora - antes.agora < 30000 && antes.usou.get(pid) != null && usou.get(pid) != null ? Math.max(0, (usou.get(pid) - antes.usou.get(pid)) / (agora - antes.agora) * 1e5) : null);
    const vivas = new Map(); for (const f of janela.webContents.mainFrame.framesInSubtree) if (f.parent && /^(fay-pagina|https?):/.test(f.url)) vivas.set(f.osProcessId, f.url);
    const nomes = await fs.promises.readdir(FOTOS).catch(() => []), fotos = await Promise.all(nomes.map((n) => fs.promises.stat(path.join(FOTOS, n)).then((s) => s.size, () => 0)));
    const todos = [...usou.keys()], cpus = todos.map(cpu), doMac = COMO_MAC && new Map(app.getAppMetrics().map((p) => [p.pid, (p.memory?.workingSetSize ?? 0) / 1024])), mbs = doMac ? todos.map((p) => doMac.get(p) ?? 0) : await Promise.all(todos.map(lerMB)), soma = (l) => l.reduce((a, b) => a + (b ?? 0), 0);
    return { cpu: cpus.some((n) => n !== null) ? soma(cpus) : null, mb: soma(mbs), fotos: soma(fotos), vivas: [...vivas].map(([pid, url]) => ({ url, cpu: cpu(pid), mb: mbs[todos.indexOf(pid)] ?? 0 })) };
  },
  abrirLink: (u) => { if (typeof u === 'string' && /^https?:\/\//i.test(u)) shell.openExternal(u); },
  guardarSom: async (bytes) => {
    if (!(bytes instanceof Uint8Array) || bytes.length > 30e6) throw new Error('Som inválido.');
    const { PASTA_VIVA } = await import('../nucleo/caminhos.mjs');
    const arquivo = path.join(PASTA_VIVA, 'som-' + randomUUID() + '.webm');
    await fs.promises.writeFile(arquivo, bytes, { mode: 0o600 });
    return arquivo;
  },
  mostrar,
  /** Há código mais novo que o desta janela ou o do núcleo? Na prova só vale com um repositório de mentira. */
  versao: async () => {
    if (PROVA && !process.env.FAY_CODIGO) return null;
    const { situacao } = await import('../nucleo/versao.mjs');
    return { ...(await situacao({ janela: MARCA, nucleo: nucleo ? (await nucleo.pedir('estado')).codigo : null })), indo: !!atualizando };
  },
  /** Quem fecha e reabre é um processo solto: esta janela e, se for o caso, o núcleo caem no meio. */
  atualizar: async () => {
    if (atualizando) return;
    const v = await locais.versao(); if (!v?.nova) throw new Error('A FAY já está em dia.');
    if (v.instalar) throw new Error('Feche a FAY e rode: bash tools/instalar.sh');
    if (PROVA && !process.env.FAY_REINICIAR) throw new Error('A prova não reinicia a FAY.');
    const p = (atualizando = spawn(process.execPath, [process.env.FAY_REINICIAR || path.join(__dirname, '..', 'tools', 'reiniciar.mjs'), '--janela=' + process.pid, ...(v.nucleo ? [] : ['--so-janela'])], { detached: true, stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }));
    p.unref(); const fim = (erro) => { if (atualizando !== p) return; atualizando = null; mandar({ ev: 'atualizacao', erro }); };
    p.on('error', (e) => fim(e.message));
    // Chegar vivo até aqui é não ter atualizado: o motivo é a última linha do registro dele.
    p.on('exit', async () => { let l = ''; try { l = (await fs.promises.readFile(path.join(app.getPath('home'), '.local/state/fay/reinicio.log'), 'utf8')).trim().split('\n').pop().replace(/^[\d/]+, [\d:]+ /, ''); } catch { /* sem registro */ } fim(process.env.FAY_REINICIAR ? 'prova' : l || 'parou sem dizer por quê'); });
  },
  cancelarAtualizacao: () => { const p = atualizando; atualizando = null; p?.kill(); },
  celular: async ({ op, a }) => (await ligarCelular()).pedir(op, a),
  wayland: () => WAYLAND,
  /** O que dá para gravar, com miniatura. Telas e janelas em pedidos separados: juntas, uma janela que não responde
      segura 3 s e some com as telas da lista (medido 22/12/2026: sozinhas, 8 de 8 em 18 ms). */
  fontes: async (tipo) => {
    // No Wayland cada pedido abre a janela de escolha do sistema: vai um só, sem prazo, e volta o que ele escolheu lá.
    if (tipo === 'sistema') return (await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } })).slice(0, 1).map((f) => ({ id: f.id, nome: f.name, miniatura: null }));
    if (!['screen', 'window'].includes(tipo) || (PROVA && !process.env.FAY_PROVA_TELA)) return [];
    const minha = janela.getMediaSourceId();
    const l = await Promise.race([desktopCapturer.getSources({ types: [tipo], thumbnailSize: { width: 320, height: 200 } }), new Promise((ok) => setTimeout(ok, 5000, []))]);
    return l.map((f) => ({ id: f.id, nome: tipo === 'screen' ? 'Tela inteira' + (l.length > 1 ? ': ' + f.name : '') : f.id === minha ? 'Só a janela da FAY' : f.name, miniatura: f.thumbnail.isEmpty() ? null : f.thumbnail.toDataURL() }));
  },
  /** Vale para um pedido só: sem escolha feita agora, a captura é recusada. */
  escolherFonte: (id) => { if (!/^(screen|window):[\d:]+$/.test(id)) throw new Error('Tela desconhecida.'); fonte = id; },
  gravarPedaco: async ({ id, bytes }) => {
    if (!(bytes instanceof Uint8Array)) throw new Error('Pedaço inválido.');
    const { pastaDe } = await import('../nucleo/gravacao.mjs');
    await fs.promises.appendFile(path.join(pastaDe(id), 'video.webm'), bytes, { mode: 0o600 });
  },
  abrirDocumento: async (a) => {
    if (typeof a !== 'string' || !path.isAbsolute(a) || !a.endsWith('.md') || !fs.existsSync(a)) throw new Error('Não achei esse documento.');
    const e = await shell.openPath(a); if (e) throw new Error(e);
  },
  abrirPasta: async (a) => {
    // Só pasta: por openPath, um arquivo abriria no programa dele, e um executável rodaria.
    if (typeof a !== 'string' || !path.isAbsolute(a) || !fs.statSync(a, { throwIfNoEntry: false })?.isDirectory()) throw new Error('Não achei essa pasta neste computador.');
    const e = await shell.openPath(a); if (e) throw new Error(e);
  },
  /** Liga ou desliga os atalhos que valem com a FAY atrás; devolve os que o sistema recusou. */
  atalhosGlobais: (ligados) => {
    globalShortcut.unregisterAll();
    if (!ligados || PROVA || WAYLAND) return []; // no Wayland o registro "dá certo" e só funciona com a FAY na frente
    return [['Control+Alt+Space', 'voz'], ['Control+Alt+G', 'gravar']].filter(([tecla, qual]) => !globalShortcut.register(tecla, () => mandar({ ev: 'atalho', qual }))).map(([tecla]) => tecla);
  },
  anel: (m) => mostrarAnel(m && typeof m === 'object' ? m : null),
  anelNivel: (n) => { if (estadoDoAnel && telaDoAnel && !telaDoAnel.isDestroyed()) telaDoAnel.webContents.send('anel:nivel', n); },
  /** O Ctrl da direita como botão dela (app/tecla.py). Devolve false quando este computador não deixa observar. */
  teclaDaFay: (ligada) => {
    tecla?.kill(); tecla = null;
    if (COMO_MAC) return true; // no Mac o Ctrl da direita não é botão dela, e a opção nem aparece
    if (!ligada || (PROVA && !process.env.FAY_PROVA_TELA)) return true;
    const p = (tecla = spawn('python3', [path.join(__dirname, 'tecla.py')], { stdio: ['pipe', 'pipe', 'ignore'] }));
    p.stdin.on('error', () => {});
    return new Promise((ok) => {
      p.on('error', () => ok(false)); p.on('exit', () => { ok(p !== tecla); if (p === tecla) tecla = null; });
      createInterface({ input: p.stdout }).on('line', (l) => { if (l === 'pronto') ok(true); else if (p === tecla) mandar({ ev: 'tecla', qual: l }); });
    });
  },
  avisar: ({ titulo, corpo, t }) => {
    if (PROVA || janela.isFocused() || !Notification.isSupported()) return;
    const n = new Notification({ title: String(titulo), body: String(corpo), silent: true });
    n.on('click', () => { mostrar(); if (t) mandar({ ev: 'ir', t }); });
    n.show();
  },
};
const daFay = (e) => e.sender === janela?.webContents && e.senderFrame === e.sender.mainFrame;
ipcMain.handle('fay:pedir', async (e, op, a) => {
  if (!daFay(e)) return { erro: 'Recusado.' };
  try {
    if (Object.hasOwn(locais, op)) return { r: await locais[op](a) };
    // Só o "estado" liga o núcleo. Antes qualquer pedido ligava, e o "desligar" dos terminais que sumiam da tela,
    // logo depois de uma queda, subia um núcleo esquecido (três vivos, 22/12/2026).
    if (!nucleo && op !== 'estado') return { erro: 'O núcleo está parado.' };
    return { r: await (await ligar()).pedir(op, a) };
  } catch (erro) { return { erro: erro.message }; }
});

// ---------- arquivos do quadro ----------
// fay-quadro://a/<arquivo> são as cópias do quadro; fay-pagina://<cartão>/<caminho> é a prévia viva, presa à pasta do
// .html. A página roda numa moldura sem origem própria: não alcança a FAY nem os terminais.
protocol.registerSchemesAsPrivileged(['fay-quadro', 'fay-pagina'].map((scheme) => ({ scheme, privileges: { standard: true, supportFetchAPI: true, corsEnabled: true, stream: true } })));
const TIPO = { html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav', wasm: 'application/wasm' };
const SUMIU = '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0d0716;color:#d9c9ee;font:28px system-ui,sans-serif;text-align:center"><p>O arquivo desta página saiu do lugar<br>e não havia cópia guardada.</p>';
const nada = () => new Response('Não achei.', { status: 404 });
/** A página do quadro lê a pasta do projeto dela; com a internet aberta, também poderia mandar embora o que leu. De fora vêm só código, estilo e
    letra das bibliotecas públicas, e nada sai. Medido em 27/12/2026: nenhuma das 20 páginas do quadro usava endereço de fora. */
const DE_FORA = 'https://fonts.googleapis.com https://fonts.gstatic.com https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com https://cdn.tailwindcss.com https://esm.sh';
const SO_DE_CASA = { 'content-security-policy': `default-src fay-pagina: data: blob:; script-src fay-pagina: data: blob: 'unsafe-inline' 'unsafe-eval' ${DE_FORA}; style-src fay-pagina: data: blob: 'unsafe-inline' ${DE_FORA}; font-src fay-pagina: data: ${DE_FORA}; form-action 'none'` };
/** O arquivo dentro da pasta, ou nada: sem "..", sem atalho para fora, sem arquivo oculto, só tipo de página. */
async function servir(pasta, relativo, aberto = true, pedaco = null, mais = {}) {
  const tipo = TIPO[path.extname(relativo).slice(1).toLowerCase()];
  if (!tipo || relativo.split(/[\\/]/).some((p) => p.startsWith('.'))) return nada();
  try {
    const raiz = await fs.promises.realpath(pasta), real = await fs.promises.realpath(path.join(raiz, relativo));
    if (!real.startsWith(raiz + path.sep)) return nada();
    const headers = { 'content-type': tipo, 'cache-control': 'no-store', ...mais, ...(aberto && { 'access-control-allow-origin': '*' }) };
    if (!/^(video|audio)\//.test(tipo)) return new Response(await fs.promises.readFile(real), { headers });
    // Vídeo e som saem aos pedaços: inteiros, 200 MB iriam para a memória e não daria para avançar.
    const { size } = await fs.promises.stat(real), m = /^bytes=(\d*)-(\d*)$/.exec(pedaco ?? ''), parte = !!m && !!(m[1] || m[2]);
    const de = !parte ? 0 : m[1] ? +m[1] : Math.max(0, size - +m[2]), ate = parte && m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    if (de > ate) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    return new Response(Readable.toWeb(fs.createReadStream(real, { start: de, end: ate })), { status: parte ? 206 : 200, headers: { ...headers, 'accept-ranges': 'bytes', 'content-length': String(ate - de + 1), ...(parte && { 'content-range': `bytes ${de}-${ate}/${size}` }) } });
  } catch { return nada(); }
}
const caminhoDaUrl = (u) => { try { return decodeURIComponent(new URL(u).pathname).slice(1); } catch { return ''; } };
async function abrirArquivos() {
  const { PASTA_QUADRO } = await import('../nucleo/quadro.mjs');
  const { PASTA_GRAVACOES } = await import('../nucleo/gravacao.mjs');
  const { PASTA_IMAGENS } = await import('../nucleo/imagens.mjs');
  const { PASTA_VOZES } = await import('../nucleo/vozes.mjs');
  const { pastaDaPagina } = await import('../nucleo/paginas_guardadas.mjs');
  // Os quadros da gravação saem sem permissão de leitura cruzada: uma prévia do quadro não os lê.
  protocol.handle('fay-quadro', (r) => new URL(r.url).hostname === 'v' ? servir(PASTA_VOZES, caminhoDaUrl(r.url), false, r.headers.get('range')) : ({ g: 1, i: 1 })[new URL(r.url).hostname] ? servir(new URL(r.url).hostname === 'g' ? PASTA_GRAVACOES : PASTA_IMAGENS, caminhoDaUrl(r.url), false) : servir(path.join(PASTA_QUADRO, 'arquivos'), caminhoDaUrl(r.url), true, r.headers.get('range')));
  protocol.handle('fay-pagina', async (r) => {
    const id = new URL(r.url).hostname;
    const c = nucleo && (await nucleo.pedir('estado')).cartoes.find((x) => x.id === id);
    if (!c?.pagina) return nada();
    const pasta = await pastaDaPagina(c); if (!pasta) return new Response(SUMIU, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
    return servir(pasta, caminhoDaUrl(r.url), true, r.headers.get('range'), SO_DE_CASA);
  });
}

// ---------- o anel da voz ----------
// Janela à parte, transparente, por cima de tudo e que não recebe clique nem teclado: o jogo ou o programa da frente segue
// com o foco. Nasce na primeira fala e se esconde quando ela acaba, para não gastar placa de vídeo à toa.
let telaDoAnel = null, estadoDoAnel = null, sumir = null;
function mostrarAnel(m) {
  estadoDoAnel = m; clearTimeout(sumir);
  if (!m) {
    if (!telaDoAnel || telaDoAnel.isDestroyed()) return;
    telaDoAnel.webContents.send('anel:estado', null);
    sumir = setTimeout(() => { if (!estadoDoAnel && !telaDoAnel?.isDestroyed()) telaDoAnel.hide(); }, 350);
    return;
  }
  const a = screen.getPrimaryDisplay().workArea, l = { width: 500, height: 200 };
  const lugar = { ...l, x: a.x + a.width - l.width, y: a.y + a.height - l.height };
  if (!telaDoAnel || telaDoAnel.isDestroyed()) {
    telaDoAnel = new BrowserWindow({
      ...lugar, show: false, frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, resizable: false, movable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, title: 'Anel da FAY',
      webPreferences: { preload: path.join(__dirname, 'preload-anel.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
    });
    telaDoAnel.setAlwaysOnTop(true, 'screen-saver'); telaDoAnel.setIgnoreMouseEvents(true); telaDoAnel.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    telaDoAnel.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); telaDoAnel.webContents.on('will-navigate', (e) => e.preventDefault());
    telaDoAnel.webContents.once('did-finish-load', () => { if (estadoDoAnel) { telaDoAnel.showInactive(); telaDoAnel.webContents.send('anel:estado', estadoDoAnel); } });
    telaDoAnel.loadFile(path.join(__dirname, '..', 'web', 'dist', 'anel.html'));
    return;
  }
  if (telaDoAnel.webContents.isLoading()) return;
  telaDoAnel.setBounds(lugar);
  if (!telaDoAnel.isVisible()) telaDoAnel.showInactive();
  telaDoAnel.webContents.send('anel:estado', m);
}

app.on('second-instance', (_e, args) => { const qual = acaoDe(args); const hora = Number(args.find((a) => a.startsWith('--hora='))?.slice(7)) || undefined; if (qual) mandar({ ev: 'atalho', qual, hora }); else mostrar(); });
app.whenReady().then(async () => {
  await abrirArquivos();
  // Sem menu, Command+C, V, X e Z não chegam a campo nenhum. O de fábrica do Electron traz recarregar, que perderia o que está na tela.
  if (MAC) Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu', label: 'Editar' }, { label: 'Janela', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'togglefullscreen' }] }]));
  // Só com celular pareado: quem nunca usou não ganha processo nem ligação de rede.
  import('../nucleo/caminhos.mjs').then(({ PASTA_CONFIG, lerJson }) => { if (lerJson(path.join(PASTA_CONFIG, 'celular.json'), {})?.aparelhos?.length) return ligarCelular(); }).catch(() => {});
  janela = new BrowserWindow({
    ...limites, minWidth: 760, minHeight: 480, title: 'FAY', backgroundColor: '#000000', autoHideMenuBar: true,
    icon: path.join(__dirname, 'icone.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), additionalArguments: COMO_MAC ? ['--fay-mac'] : [], contextIsolation: true, sandbox: true, spellcheck: false, backgroundThrottling: false },
  });
  if (!MAC) janela.removeMenu();
  const wc = janela.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => e.preventDefault());
  // Microfone, só para a própria janela e só som; todo o resto é não. As molduras do quadro não herdam.
  const daJanela = (u) => typeof u === 'string' && u.startsWith('file:');
  wc.session.setPermissionRequestHandler(async (w, p, ok, d) => ok(w === wc && d.isMainFrame && daJanela(d.requestingUrl) && ((p === 'media' && !(d.mediaTypes || []).includes('video') && (!MAC || await systemPreferences.askForMediaAccess('microphone'))) || (p === 'display-capture' && !!fonte))));
  wc.session.setDisplayMediaRequestHandler(async (r, cb) => {
    const f = fonte; fonte = null;
    try {
      if (!f || r.frame !== wc.mainFrame) return cb({});
      cb({ video: { id: f, name: '' } });
    } catch { /* recusada: a página recebe o erro */ }
  });
  wc.session.setPermissionCheckHandler((w, p, _o, d) => w === wc && p === 'media' && d.isMainFrame !== false && d.mediaType !== 'video');
  const guardar = () => { if (!janela.isMaximized() && !janela.isMinimized()) try { fs.writeFileSync(ARQ, JSON.stringify(janela.getBounds())); } catch { /* só a posição */ } };
  // A janela do anel é só um enfeite desta: sem isto ela seguraria o programa aberto.
  janela.on('closed', () => { if (telaDoAnel && !telaDoAnel.isDestroyed()) telaDoAnel.destroy(); });
  janela.on('resized', guardar); janela.on('moved', guardar);
  janela.loadFile(path.join(__dirname, '..', 'web', 'dist', 'index.html'));
});
app.on('before-quit', () => { saindo = true; });
app.on('will-quit', () => { globalShortcut.unregisterAll(); tecla?.kill(); });
app.on('window-all-closed', () => app.quit());
