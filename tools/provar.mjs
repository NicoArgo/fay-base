// Usa a FAY como o dono usaria: abre, digita, responde, fecha a janela, volta. Claude de mentira, pasta descartável.
//   Duas metades que rodam ao mesmo tempo, cada uma na sua pasta: node tools/provar.mjs voz  e  node tools/provar.mjs resto
//   npm run provar      as capturas ficam em .provas/
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirJanela, esperar, telaVirtual } from './janela-de-prova.mjs';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-prova-'));
for (const p of ['covil', 'jardim', 'orbita', 'forja']) mkdirSync(path.join(dir, 'raiz', p), { recursive: true });
const env = { FAY_RAIZES: path.join(dir, 'raiz'), CLAUDE_CONFIG_DIR: path.join(dir, 'claude'), FAY_CLAUDE: path.join(raiz, 'testes/claude-falso.sh'), FAY_OPENCODE: path.join(raiz, 'testes/opencode-falso.sh'), FAY_PYTHON_PROPRIA: '/nao-existe', /* a voz própria ocupa a placa do dono; aqui fala a reserva */ FAY_CENTRAL: path.join(dir, 'raiz/central'), FAY_AGY: path.join(raiz, 'testes/agy-falso.sh'), FAY_AGY_RESTA: '0.31' /* com 75% gastos ela avisa em voz alta, e a prova que conta falas às vezes ouvia duas */ };
mkdirSync(path.join(dir, 'raiz/central/contexto'), { recursive: true }); writeFileSync(path.join(dir, 'raiz/central/contexto/som.md'), '# Som\n\nO som do Covil é gótico, e o clique é grave.\n');
writeFileSync(path.join(dir, 'agentes.json'), JSON.stringify([{ sessionId: 'x', name: 'Vídeo em outro terminal', cwd: '/tmp', status: 'busy' }]));
// Uma conversa antiga de verdade no formato do Claude, para retomar.
writeFileSync(path.join(dir, 'raiz/jardim/.oculto.png'), 'x'); writeFileSync(path.join(dir, 'raiz/jardim/nada.sh'), 'x');
mkdirSync(path.join(dir, 'claude/projects/-x'), { recursive: true });
const cwd = path.join(dir, 'raiz', 'forja');
writeFileSync(path.join(dir, 'claude/projects/-x/consumo.jsonl'), [['claude-opus-5-6', 160000], ['claude-haiku-5-5', 42000]].map(([model, output_tokens], i) => JSON.stringify({ type: 'assistant', cwd, timestamp: new Date().toISOString(), message: { id: 'm' + i, model, usage: { input_tokens: 900, output_tokens } } })).join('\n') + '\n');
process.once('SIGTERM', () => process.exit(2));
let falhas = 0;
const parte = process.argv[2], BASE = /^(abre pela primeira|abre vazia|abre um projeto|terminou aparece|outro projeto|permissão entra|mosaico|volta ao foco|fechei a janela|nada redondo|nenhum erro|encerrado)/, VOZ = /^(falo "Jardim|com texto no campo|gravo a tela|um clique só|o Ctrl da direita)/;
const passo = async (nome, f) => { if (parte && !BASE.test(nome) && VOZ.test(nome) !== (parte === 'voz')) return; try { await f(); console.log('ok     ' + nome); } catch (e) { falhas++; await foto('falha-' + (parte ? parte + '-' : '') + falhas).catch(() => {}); console.log('FALHA  ' + nome + '\n       ' + e.message.split('\n')[0]); } };
/** Em cada tela fotografada: nada redondo, e todo botão com desenho (ou miniatura, ou o ponto do projeto). */
const tortos = new Set();
const foto = async (n) => {
  for (const x of await j.js(`(() => { const r = [], nome = e => e.tagName.toLowerCase() + '.' + (e.getAttribute('class') || '') + ' ' + (e.getAttribute('aria-label') || e.textContent).slice(0, 30);
    for (const e of document.querySelectorAll('body *')) if (!e.closest('.xterm') && getComputedStyle(e).borderRadius !== '0px') r.push('redondo: ' + nome(e));
    for (const e of document.querySelectorAll('button')) if (!e.querySelector('svg.icone, img, .ponto, .anel-vivo') && !e.matches('.cor, .endereco, .abre-fay')) r.push('sem ícone: ' + nome(e));
    return r })()`)) tortos.add(n + ' ' + x);
  await j.foto(path.join(raiz, '.provas', n + '.png'));
};
/** Fala com a janela do anel pela porta de depuração. */
const oAnel = async () => {
  let q; for (let i = 0; i < 60 && !q; i++) { q = (await (await fetch(`http://127.0.0.1:${j.porta}/json/list`)).json()).find((a) => a.url.includes('anel.html')); if (!q) await esperar(50); }
  if (!q) throw new Error('o anel não abriu');
  const s = new WebSocket(q.webSocketDebuggerUrl); await new Promise((ok) => { s.onopen = ok; });
  let n = 0; const pend = new Map(); s.onmessage = (m) => { const d = JSON.parse(m.data); pend.get(d.id)?.(d.result); };
  const cdp = (method, params = {}) => new Promise((ok) => { pend.set(++n, ok); s.send(JSON.stringify({ id: n, method, params })); });
  const js = async (expression) => (await cdp('Runtime.evaluate', { expression, returnByValue: true })).result?.value;
  await js(`window.maior ??= (window.maior = 0, setInterval(() => { if (document.querySelector('#anel.visivel')) window.maior = Math.max(window.maior, +document.documentElement.dataset.nivel || 0) }, 30), 0)`);
  return { js, ate: async (e, oque, prazo = 20000) => { for (const fim = Date.now() + prazo; Date.now() < fim;) { if (await js(e)) return; await esperar(50); } throw new Error('anel: ' + oque); },
    foto: async (nome) => writeFileSync(path.join(raiz, '.provas', nome + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')), fechar: () => s.close() };
};
const TELA = `[...document.querySelectorAll('.painel.atual .xterm-rows > div')].map(d => d.textContent).join('\\n')`;
const naTela = (s) => j.ate(`(${TELA}).includes(${JSON.stringify(s)})`, 'na tela: ' + s);
const estado = (s) => j.ate(`document.querySelector('.painel.atual .estado')?.textContent === ${JSON.stringify(s)}`, 'estado ' + s);
const novo = async (nome) => { await j.tecla('T', { ctrl: true, shift: true, code: 'KeyT', cod: 84 }); await j.ate(`document.activeElement?.type === 'search'`, 'busca em foco'); await j.texto(nome); await j.ate(`document.querySelectorAll('.lista .linha').length === 1`, 'um resultado'); await j.enter(); await j.ate(`!document.querySelector('dialog')`, 'janela fechou'); };

const tela = await telaVirtual();
let j = await abrirJanela({ dir, tela, env, som: path.join(raiz, 'testes/som/jardim.wav') });
try {
  await passo('abre pela primeira vez e pergunta o nome, uma vez só', async () => {
    const jan = `document.querySelector('dialog[aria-label^="Oi"]')`; await j.ate(`!!${jan} && document.activeElement?.matches('dialog input')`, 'a pergunta, com o foco no nome'); await foto('0-boas-vindas');
    await j.texto('Ana'); await j.clicar('dialog button', 'Começar'); await j.ate(`!${jan}`, 'fechou');
    const d = JSON.parse(readFileSync(path.join(dir, 'dono.json'), 'utf8')); if (d.nome !== 'Ana' || !d.respondeu) throw new Error(JSON.stringify(d));
    await j.recarregar(); await j.ate(`document.body.textContent.includes('Começar num projeto')`, 'início'); await esperar(400); if (await j.js(`!!${jan}`)) throw new Error('perguntou de novo'); });
  await passo('abre vazia, com os dois caminhos', async () => { await j.ate(`document.body.textContent.includes('Começar num projeto')`, 'início');
    // Aqui se conta cada som, e de fábrica todo terminal que termina fala: fica no "só o que pedi por voz". O de fábrica está em provar-fala.
    await j.js(`localStorage.setItem('fay.preferencias', JSON.stringify({ v: 4, fala: 'resposta' }))`); await j.recarregar(); await j.ate(`document.body.textContent.includes('Começar num projeto')`, 'início'); await esperar(300); await foto('1-vazia'); });
  await passo('abre um projeto só pelo teclado e o texto vai para o terminal', async () => {
    await novo('covil'); await naTela('Claude de teste'); await estado('Pronto');
    await j.texto('publicar ação'); await j.enter(); await naTela('ação: publicar ação');
  });
  await passo('terminou aparece e some depois de visto', async () => { await estado('Pronto'); await j.ate(`!document.querySelector('.cartao')`, 'fila vazia'); });
  await passo('outro projeto sai com outra cor', async () => {
    await novo('jardim'); await estado('Pronto');
    const cores = await j.js(`[...document.querySelectorAll('.lateral section[style]')].map(s => s.style.getPropertyValue('--cor'))`);
    if (new Set(cores).size !== 2) throw new Error('cores: ' + cores);
  });
  await passo('permissão entra na fila com o comando, e olhar não a tira', async () => {
    await j.texto('permissao'); await j.enter(); await estado('Espera você');
    await j.ate(`document.querySelector('.cartao.espera .motivo')?.textContent === 'Bash: npm run deploy'`, 'motivo');
    await esperar(1600); if (!(await j.js(`!!document.querySelector('.cartao.espera')`))) throw new Error('sumiu sem resposta');
  });
  await passo('mosaico mostra todos, e Ctrl+Shift+J leva a quem espera', async () => {
    await novo('orbita'); await estado('Pronto');
    await j.tecla('M', { ctrl: true, shift: true, code: 'KeyM', cod: 77 });
    await j.ate(`document.querySelectorAll('.painel .xterm').length === 3`, 'três painéis'); await esperar(500); await foto('2-mosaico');
    await j.tecla('J', { ctrl: true, shift: true, code: 'KeyJ', cod: 74 }); await estado('Espera você'); await naTela('Posso rodar');
    await j.texto('sim'); await j.enter(); await j.ate(`!document.querySelector('.cartao.espera')`, 'respondida');
  });
  await passo('volta ao foco com a tela inteira de antes', async () => { await j.tecla('M', { ctrl: true, shift: true, code: 'KeyM', cod: 77 }); await naTela('Posso rodar'); await esperar(300); await foto('3-foco'); });
  await passo('nome e cor do projeto mudam em todo lugar', async () => {
    await j.clicar('.projeto button', 'jardim'); await j.clicar('.cor', 'Cor #e9639a'); await foto('4-projeto');
    await j.clicar('dialog .botao-icone', 'Fechar'); await j.ate(`document.querySelector('.painel.atual').style.getPropertyValue('--cor') === '#e9639a'`, 'cor nova');
  });
  await passo('terminal publica página, imagem, comparação e paleta no quadro', async () => {
    const p = path.join(dir, 'raiz', 'jardim');
    writeFileSync(path.join(p, 'estilo.css'), 'body{margin:0;font:32px sans-serif;background:#120a24;color:#fff}main{padding:80px}h1{color:#ffb000}');
    writeFileSync(path.join(p, 'pagina.html'), '<!doctype html><meta charset=utf-8><link rel=stylesheet href=estilo.css><main><h1>Pincéis do Jardim</h1><p id=a>Sem script</p><button onclick="this.textContent=\'Clicado\'">Testar</button></main><script>a.textContent="Prévia viva";try{parent.fay.pedir("estado");a.textContent="FUROU"}catch{}</script>');
    for (const [n, f] of [['antes', '#7a2850'], ['depois', '#1e6e64']]) writeFileSync(path.join(p, n + '.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="${f}"/><circle cx="400" cy="300" r="170" fill="#ffd9a0"/></svg>`);
    for (const a of [{ titulo: 'Tela dos pincéis', tipo: 'pagina', caminho: 'pagina.html', nota: 'Olhe o tamanho do título.' }, { titulo: 'Capa nova', tipo: 'imagem', caminho: 'depois.svg' }, { titulo: 'Fundo: antes e depois', tipo: 'comparacao', caminho: 'antes.svg', caminho_depois: 'depois.svg' }, { titulo: 'Paleta da noite', tipo: 'paleta', cores: ['#120a24', '#7a2850', '#ffb000', '#1e6e64'] }]) {
      const n = await j.js(`window.fay.pedir('estado').then(e => e.r.cartoes.length)`);
      await j.texto('cartao ' + JSON.stringify(a)); await j.enter(); await j.ate(`window.fay.pedir('estado').then(e => e.r.cartoes.length === ${n + 1})`, a.titulo); await j.ate(`/Terminou|Pronto/.test(document.querySelector('.painel.atual .estado').textContent)`, 'fim');
    }
    await j.tecla('B', { ctrl: true, shift: true, code: 'KeyB', cod: 66 }); await j.ate(`document.querySelectorAll('.folha').length === 4`, 'quatro cartões');
    await j.clicar('.quadro-barra .botao-icone', 'Ver tudo'); await esperar(900); await foto('7-dividido');
    // Os botões moram dentro do quadro, que começa na linha do terminal; "Ver tudo" não deixa cartão atrás deles, nem com o quadro estreito.
    const flutuam = async (onde) => { const m = await j.js(`(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), a = r('.quadro-area'), b = [...document.querySelectorAll('.quadro-barra button')].map((x) => x.getBoundingClientRect()); return { quadro: a.top, terminal: r('.painel.atual').top, fora: b.filter((x) => x.left < a.left || x.right > a.right || x.top < a.top).length, fim: Math.max(...b.map((x) => x.bottom)), cartao: Math.min(...[...document.querySelectorAll('.folha')].map((x) => x.getBoundingClientRect().top)) } })()`); console.log('       ' + onde + ' ' + JSON.stringify(m)); if (Math.abs(m.quadro - m.terminal) > 1 || m.fora || m.cartao < m.fim) throw new Error('botões do quadro, ' + onde); };
    await flutuam('dividido');
    // A divisória também anda pelas setas.
    const larga = () => j.js(`Number(document.querySelector('.divisa').getAttribute('aria-valuenow'))`), era = await larga(); await j.js(`document.querySelector('.divisa').focus()`);
    await j.tecla('ArrowRight', { cod: 39 }); await j.ate(`document.querySelector('.divisa').getAttribute('aria-valuenow') === '${era + 2}'`, 'a seta alarga'); await j.tecla('ArrowLeft', { cod: 37 }); await j.ate(`document.querySelector('.divisa').getAttribute('aria-valuenow') === '${era}'`, 'e volta');
    const meio = await j.js(`(() => { const r = document.querySelector('.divisa').getBoundingClientRect(); return [r.x + 3, r.y + 400] })()`); await j.arrastar(meio, [1420, meio[1]]); await esperar(300);
    await j.clicar('.quadro-barra .botao-icone', 'Ver tudo'); await esperar(400); await foto('7-estreito'); await flutuam('estreito');
    const la = await j.js(`(() => { const r = document.querySelector('.divisa').getBoundingClientRect(); return [r.x + 3, r.y + 400] })()`); await j.arrastar(la, meio); await esperar(300); await j.clicar('.quadro-barra .botao-icone', 'Ver tudo'); await esperar(400);
    await j.ate(`[...document.querySelectorAll('.folha img')].every(i => i.complete && i.naturalWidth > 0)`, 'imagens carregadas');
  });
  await passo('cartão que já se resolveu troca os botões pelo carimbo, com o motivo', async () => {
    const f = '.folha[aria-label="Fundo: antes e depois"]'; await j.js(`window.fay.pedir('estado').then(e => window.fay.pedir('encerrarCartao', { id: e.r.cartoes.find(c => c.titulo === 'Fundo: antes e depois').id, situacao: 'implementado', motivo: 'Já está no Jardim.' }))`);
    await j.ate(`(() => { const c = document.querySelector('${f} .carimbo'); return c?.textContent === 'Aprovado, já feito' && c.title.includes('Já está no Jardim.') && !document.querySelector('${f} footer .botao') && c.getBoundingClientRect().height < 30 })()`, 'o carimbo, numa linha só'); await foto('7-ja-feito');
  });
  await passo('a página do quadro não alcança a FAY', async () => {
    // Parada é foto, sem processo nenhum; o mouse em cima acorda, e sair devolve a foto.
    const folha = '.folha[aria-label="Tela dos pincéis"]', molduras = `document.querySelectorAll('.folha iframe').length`;
    await j.passar([400, 880]); await j.ate(`document.querySelector('${folha} .previa > img')?.naturalWidth === 1280 && !${molduras}`, 'a foto, e nenhuma viva', 20000); await foto('7-pagina-parada');
    await j.passar(folha + ' .previa'); await j.ate(`!!document.querySelector('${folha} iframe.chegou')`, 'viva com o mouse'); await j.passar([400, 880]); await j.ate(`!${molduras}`, 'parou ao sair'); await j.passar(folha + ' .previa'); await j.ate(`!!document.querySelector('${folha} iframe.chegou')`, 'viva de novo');
    // A moldura roda em outro processo: fala-se com ela pela porta de depuração, no mundo da própria página.
    const q = (await (await fetch(`http://127.0.0.1:${j.porta}/json/list`)).json()).find((a) => a.url.startsWith('fay-pagina:'));
    if (!q) throw new Error('não achei a moldura');
    const s = new WebSocket(q.webSocketDebuggerUrl); await new Promise((ok) => { s.onopen = ok; });
    const ler = (expression) => new Promise((ok) => { s.onmessage = (m) => ok(JSON.parse(m.data).result?.result?.value); s.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } })); });
    let texto; for (let i = 0; i < 40 && !(texto = await ler(`document.readyState === 'complete' && document.getElementById('a')?.textContent`)); i++) await esperar(100); // com a máquina cheia a moldura existe antes da página
    if (texto !== 'Prévia viva') throw new Error('a página disse: ' + texto);
    const cor = await ler(`getComputedStyle(document.body).backgroundColor`); if (cor !== 'rgb(18, 10, 36)') throw new Error('sem o css ao lado: ' + cor);
    if (await ler(`typeof window.fay`) !== 'undefined') throw new Error('a ponte vazou para a moldura');
    const fora = await ler(`Promise.all(['estilo.css','..%2f..%2fagentes.json','.oculto.png','nada.sh','../../../agentes.json'].map(p => fetch('/' + p).then(r => r.status, () => 0)))`);
    if (fora?.[0] !== 200) throw new Error('nem o vizinho veio: ' + fora);
    // O que ela lê não sai: nem por pedido, nem disfarçado de imagem.
    let bateu = 0; const la = createServer((_q, r) => { bateu++; r.setHeader('access-control-allow-origin', '*'); r.end('x'); }); await new Promise((ok) => la.listen(0, '127.0.0.1', ok));
    const saiu = await ler(`(async () => { const u = 'http://127.0.0.1:${la.address().port}/?d='; const f = await fetch(u + 1).then(() => 'saiu', () => 'barrado'); const i = await new Promise(ok => { const x = new Image(); x.onload = x.onerror = () => ok('fim'); x.src = u + 2 }); return f + ' ' + i })()`); la.close();
    if (saiu !== 'barrado fim' || bateu) throw new Error('a página falou com a rede: ' + saiu + ', ' + bateu);
    if (fora.slice(1).some((s) => s === 200)) throw new Error('serviu arquivo de fora: ' + fora);
    s.close();
  });
  await passo('rejeitar com um clique leva a resposta ao terminal', async () => {
    await j.clicar('.folha[aria-label="Paleta da noite"] .botao', 'Rejeitar'); await j.ate(`document.querySelector('.folha.rejeitado .carimbo')?.textContent === 'Rejeitado'`, 'carimbo');
    await naTela('"Paleta da noite"');
  });
  await passo('ampliar, riscar e comentar leva o risco junto', async () => {
    await j.ate(`!document.querySelector('.painel .faixa')`, 'recado anterior entregue');
    await j.clicar('.folha[aria-label="Capa nova"] .botao-icone', 'Ampliar e comentar'); await j.ate(`document.querySelector('.risco img')?.naturalWidth > 0`, 'imagem'); await esperar(200);
    const b = await j.js(`(() => { const r = document.querySelector('.risco canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`);
    if (b.w < 200 || b.y + b.h > 900) throw new Error('imagem fora da janela: ' + JSON.stringify(b));
    await j.arrastar([b.x + b.w * 0.3, b.y + b.h * 0.3], [b.x + b.w * 0.7, b.y + b.h * 0.7]);
    await j.clicar('dialog textarea'); await j.texto('o círculo está grande'); await foto('8-risco');
    // Fechar sem querer não apaga: Esc, abre de novo, e o texto e o risco estão lá.
    await j.js(`document.querySelector('dialog .botao-icone[aria-label="Fechar"]').click()`); await j.ate(`!document.querySelector('dialog')`, 'fechou'); await j.clicar('.folha[aria-label="Capa nova"] .botao-icone', 'Ampliar e comentar');
    await j.ate(`document.querySelector('dialog textarea')?.value === 'o círculo está grande' && (() => { const t = document.querySelector('.risco canvas'), d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false })()`, 'o que não foi enviado voltou'); await esperar(200); await j.clicar('dialog footer .botao', 'Enviar o risco');
    await j.ate(`!document.querySelector('dialog')`, 'fechou'); await naTela('Risquei por cima');
    const arq = await j.js(`window.fay.pedir('estado').then(e => e.r.cartoes.find(c => c.titulo === 'Capa nova').respostas[0].risco)`);
    if (readFileSync(path.join(dir, 'quadro/arquivos', arq)).length < 2000) throw new Error('risco vazio');
  });
  await passo('arrastar um cartão muda o lugar e fica guardado', async () => {
    const onde = `window.fay.pedir('estado').then(e => e.r.cartoes.find(c => c.titulo === 'Capa nova').x)`; const antes = await j.js(onde);
    const b = await j.js(`(() => { const r = document.querySelector('.folha[aria-label="Capa nova"] header b').getBoundingClientRect(); return [r.x + 5, r.y + 5] })()`);
    await j.arrastar(b, [b[0] + 60, b[1] + 30]); await j.ate(`${onde}.then(x => x > ${antes} + 20)`, 'lugar novo');
    await j.tecla('B', { ctrl: true, shift: true, code: 'KeyB', cod: 66 }); await j.clicar('.quadro-barra .botao-icone', 'Ver tudo'); await esperar(400); await foto('9-quadro');
    if ((await j.js(`document.querySelector('.quadro-area').clientHeight`)) < 600) throw new Error('a área do quadro encolheu'); await j.tecla('B', { ctrl: true, shift: true, code: 'KeyB', cod: 66 });
  });
  const vozAqui = (await j.js(`window.fay.pedir('vozEstado')`)).r.instalada;
  if (!vozAqui) console.log('PULADO a voz não está instalada (tools/instalar-voz.sh)');
  else await passo('falo "Jardim, ..." com o Covil na frente: vai ao Jardim, e ela responde em voz', async () => {
    await j.js(`(() => { window.tocou = 0; const p = HTMLAudioElement.prototype.play; HTMLAudioElement.prototype.play = function () { window.tocou++; return p.call(this) } })()`);
    await j.clicar('.item', 'publicar ação'); await estado('Pronto');
    const espaco = { ctrl: true, shift: true, code: 'Space', cod: 32 };
    await j.baixar(' ', espaco); await j.ate(`!!document.querySelector('.falar.ouvindo')`, 'ouvindo'); 
    const a = await oAnel(); await a.ate(`document.querySelector('#anel.visivel b')?.textContent.startsWith('Ouvindo, para ')`, 'ouvindo'); await esperar(3000); await a.foto('17-anel-ouvindo'); await foto('10-ouvindo'); await j.subir(' ', espaco);
    if (!((await a.js('window.maior')) > 0.08)) throw new Error('o anel não seguiu o microfone: ' + (await a.js('window.maior')));
    await j.ate(`document.querySelector('.trilha')?.textContent.includes('Enviado')`, 'trilha', 40000); await j.ate(`document.querySelector('.trilha .foi + .foi')?.textContent === 'Chegou'`, 'chegou'); await foto('35-trilha');
    // Soltou, enviou: sem cartão nem contagem. O que foi se lê no terminal, e a FAY não repete (dono, 23/12/2026).
    const ouvi = await j.ate(`window.fay.pedir('estado').then(({ r }) => r.terminais.find((t) => t.id === document.querySelector('.painel.atual')?.dataset.t && /pincel/i.test(t.pedido) && t.projeto.nome === 'jardim')?.pedido)`, 'enviado sem clique', 40000); await foto('11-enviado');
    // Com a placa ocupada por um jogo entra o modelo leve, que escreve "Deixopincel" (22/12/2026): aqui se prova a entrega, não a grafia.
    if (!/^Deix\S* ?.*pincel,? mais macio/i.test(ouvi)) throw new Error('ouvi: ' + ouvi);
    await j.ate(`!document.querySelector('.ouvido') && document.querySelector('.painel.atual b').textContent === 'jardim'`, 'enviado ao Jardim'); await naTela('ação: ' + ouvi.slice(0, 24)); await naTela('[Falado: vale');
    await a.js('window.maior = 0'); await a.ate(`document.querySelector('#anel.visivel b')?.textContent.startsWith('Fay, por ')`, 'fala dela'); await j.ate('window.tocou === 1', 'resposta falada', 20000).catch(async (e) => { throw new Error(e.message + ', tocou ' + await j.js('window.tocou')) });
    await esperar(700); await a.foto('18-anel-falando'); await a.ate(`!document.querySelector('#anel.visivel')`, 'sumir no fim da fala');
    if (!((await a.js('window.maior')) > 0.08)) throw new Error('o anel não seguiu a voz: ' + (await a.js('window.maior')));
    a.fechar();
  });
  if (vozAqui) await passo('com texto no campo, ela pergunta se manda junto, e o clique entrega de verdade', async () => {
    await estado('Pronto'); await j.ate(`!document.querySelector('.painel .faixa')`, 'fila vazia'); await j.clicar('.painel.atual .xterm'); await j.texto('escrito antes ');
    const espaco = { ctrl: true, shift: true, code: 'Space', cod: 32 };
    await j.baixar(' ', espaco); await j.ate(`!!document.querySelector('.falar.ouvindo')`, 'ouvindo'); await esperar(3600); await j.subir(' ', espaco);
    await j.ate(`[...document.querySelectorAll('.ouvido .botao')].some(b => b.textContent.includes('Enviar tudo junto'))`, 'a pergunta', 40000); if (await j.js(`document.querySelector('.painel.atual .xterm-rows').textContent.includes('ação: escrito antes')`)) throw new Error('enviou sem perguntar');
    await j.clicar('.ouvido .botao', 'Enviar tudo junto'); await naTela('ação: escrito antes'); await j.ate(`!document.querySelector('.painel .faixa')`, 'fila vazia');
  });
  if (!tela) console.log('PULADO gravação de tela: falta o Xvfb (ver tools/janela-de-prova.mjs)');
  else await passo('gravo a tela falando, tiro uma imagem, e o terminal recebe o roteiro', async () => {
    await j.clicar('.item', 'publicar ação'); await j.clicar('.gravar'); await j.clicar('.fonte', 'Tela inteira');
    await j.ate(`!!document.querySelector('.gravando')`, 'gravando'); await esperar(2500);
    await j.clicar('.item', 'Conversa nova'); await esperar(2500); await j.tecla('B', { ctrl: true, shift: true, code: 'KeyB', cod: 66 }); await esperar(2500); await foto('12-gravando');
    await j.clicar('.gravando .botao', 'Terminar'); await j.ate(`!!document.querySelector('.quadro-chave')`, 'revisão', 60000);
    await j.ate(`[...document.querySelectorAll('.quadro-chave img')].every(i => i.naturalWidth > 0)`, 'imagens'); await esperar(200); await foto('13-revisao');
    const n = await j.js(`document.querySelectorAll('.quadro-chave').length`); if (n < 2) throw new Error('só ' + n + ' imagem');
    await j.clicar('.quadro-chave'); await j.js(`(() => { const s = document.querySelector('.destino'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, [...s.options].find(o => o.textContent.startsWith('covil')).value); s.dispatchEvent(new Event('change', { bubbles: true })) })()`);
    await j.clicar('.observacao'); await j.texto('ajeita isso'); await j.clicar('dialog footer .botao', 'Enviar'); await j.ate(`!document.querySelector('dialog')`, 'fechou');
    const [g] = readdirSync(path.join(dir, 'gravacoes')), fica = readdirSync(path.join(dir, 'gravacoes', g)), r = readFileSync(path.join(dir, 'gravacoes', g, 'roteiro.md'), 'utf8');
    if (fica.includes('video.webm') || fica.length !== n) throw new Error('ficou: ' + fica);
    if (!/ajeita isso/.test(r) || (vozAqui && !/fala: .*pincel/i.test(r))) throw new Error('roteiro: ' + r.slice(0, 400));
    await j.verModo('Terminais'); /* o pedido novo já trocou o nome dele */ await j.clicar('.lateral button.item'); await naTela('[Gravação de tela da FAY]');
  });
  if (tela) await passo('descartar a gravação não deixa nada no disco', async () => {
    const antes = readdirSync(path.join(dir, 'gravacoes')).length;
    await j.clicar('.gravar'); await j.clicar('.fonte', 'Tela inteira'); await j.ate(`!!document.querySelector('.gravando')`, 'gravando'); await esperar(2600); await j.segurar('.gravando .botao-icone', 'Descartar a gravação');
    await j.ate(`!document.querySelector('.gravando')`, 'parou'); await esperar(500); if (readdirSync(path.join(dir, 'gravacoes')).length !== antes) throw new Error('sobrou pasta');
  });
  await passo('busca no passado, gosto e entrevista', async () => {
    writeFileSync(path.join(dir, 'momentos.json'), JSON.stringify([{ id: 'a', quando: Date.now(), projeto: 'covil', tirada: 'Três recados mofaram na fila.', reacao: 'funcionou', palavras: 'boa', assunto: '' }]));
    const abrir = () => j.tecla('F', { ctrl: true, shift: true, code: 'KeyF', cod: 70 });
    await abrir(); await j.ate(`window.fay.pedir('memoria').then(m => m.r.trechos > 0)`, 'índice', 10000);
    await j.texto('gotico'); await j.ate(`document.querySelector('.achado mark')?.textContent === 'gótico'`, 'achado sem acento'); await foto('14-memoria');
    await j.clicar('[role=tab]', 'Por dentro'); await j.clicar('.orgao', 'Seu gosto'); await j.ate(`(document.querySelector('.detalhe .achados') ?? document.body).textContent.includes('Paleta da noite')`, 'gosto');
    await j.clicar('.orgao', 'Personalidade'); await j.ate(`(document.querySelector('.detalhe .achados') ?? document.body).textContent.includes('mofaram')`, 'humor'); await foto('14-humor'); await j.clicar('.achado .botao', 'Esquecer'); await j.ate(`document.querySelector('.detalhe .vazio') && window.fay.pedir('memoria').then(m => m.r.humor.length === 0)`, 'esquecida', 14000);
    await j.clicar('[role=tab]', 'Objetivos'); await foto('15-objetivos'); await j.clicar('dialog .botao', 'Fazer a entrevista'); await naTela('pedido inicial: Me entreviste');
    await estado('Pronto'); /* trabalhando, o X pede segurar */ await j.clicar('.painel.atual .botao-icone', 'Fechar terminal'); await j.ate(`document.querySelectorAll('.lateral button.item').length === 3`, 'fechou');
  });
  await passo('a cota do Claude chega pela linha de estado, com barra na lateral, no painel e na janela de uso', async () => {
    const barra = (n) => `document.querySelector('.resumo-uso [aria-label="${n}"]')?.getAttribute('aria-valuenow')`;
    await j.ate(`${barra('Gemini, semana')} === '69' && ${barra('Gemini, 5 horas')} === '40'`, 'cota do Antigravity'); if (await j.js(barra('Claude'))) throw new Error('inventou cota do Claude');
    const antes = await j.js(`(${TELA})`); await j.clicar('.painel.atual .xterm'); await j.texto('cota 72'); await j.enter();
    await j.ate(`${barra('Claude, 5 horas')} === '72' && ${barra('Claude, semana')} === '12'`, 'cota do Claude'); await j.ate(`document.querySelector('.painel.atual .cheio')?.textContent === 'Opus 5.6, 42% cheia'`, 'conversa cheia');
    await j.ate(`[...document.querySelectorAll('.aviso')].some(a => a.textContent.includes('Claude: 72%'))`, 'aviso de 70'); if (!antes) throw new Error('tela vazia');
    await j.tecla('U', { ctrl: true, shift: true, code: 'KeyU', cod: 85 }); await j.ate(`document.querySelectorAll('.uso section').length === 4 && !document.querySelector('.uso .esqueleto')`, 'janela completa', 10000); await foto('22-uso'); if (!(await j.js(`(() => { const t = [...document.querySelectorAll('.uso .cota')].map(x => x.textContent); return t.length === 6 && t.some(x => /Passou (2 h|1 h 59 min) de 5 h/.test(x) && x.includes('Renova em')) && document.querySelectorAll('.resumo-uso .tempo').length === 4 })()`))) throw new Error('relógio de cada cota'); if (!(await j.js(`document.querySelector('.uso section').textContent.includes('Opus 5.6') && document.querySelector('.uso').textContent.includes('Não consegui contar')`))) throw new Error('consumo por modelo');
    await j.js(`document.querySelector('dialog').scrollTo(0, 1e5)`); await esperar(200); await foto('23-uso-fim'); await j.clicar('dialog .botao-icone', 'Fechar');
  });
  await passo('barras do computador: cada uma com medida, recolhem sozinhas, lembram, e as Preferências escolhem quais', async () => {
    const nomes = `[...document.querySelectorAll('.maquina .medidor-nome')].map(x => x.textContent)`;
    await j.ate(`${nomes}.includes('Memória') && ${nomes}.includes('Sistema')`, 'memória e disco', 10000);
    const faltou = await j.js(`[...document.querySelectorAll('.maquina .medidor')].filter(x => !/livres$/.test(x.querySelector('.medidor-valor').textContent)).map(x => x.textContent)`); if (faltou.length) throw new Error('sem medida: ' + faltou);
    if (!(await j.js(`[...document.querySelectorAll('.maquina .medidor-valor')].every(x => x.scrollWidth <= x.clientWidth + 1)`))) throw new Error('número cortado');
    await foto('24-computador');
    await j.clicar('.dobra', 'Recolher as barras do computador'); await j.ate(`!document.querySelector('.maquina .medidor') && document.querySelectorAll('.resumo-uso:not(.maquina) .medidor').length > 0 && localStorage.getItem('fay.pcDobrado') === '1'`, 'só ele recolheu'); await foto('24-computador-recolhido');
    await j.clicar('.dobra', 'Mostrar as barras do computador'); await j.ate(`${nomes}.length > 1`, 'voltou');
    await j.js(`document.querySelector('.maquina').click()`); await j.ate(`!!document.querySelector('dialog[aria-label="Computador"] [aria-label="Medidas"] .medidor')`, 'janela do computador, nas medidas'); await esperar(300); await foto('24-computador-janela'); await j.clicar('dialog .botao-icone', 'Fechar');
    // Preferências: tirar os discos some com eles, e só com eles. Devolvidos no fim.
    const escolher = async () => { await j.clicar('.topo .botao-icone', 'Preferências'); await j.clicar('dialog .chave', 'Espaço dos discos'); await j.clicar('dialog .botao-icone', 'Fechar'); };
    await escolher(); await j.ate(`!${nomes}.includes('Sistema') && ${nomes}.includes('Memória') && !JSON.parse(localStorage.getItem('fay.preferencias')).monitores.includes('discos')`, 'sem os discos'); await escolher(); await j.ate(`${nomes}.includes('Sistema')`, 'discos de volta');
    // Janela baixa: o pé rola, e a lista de terminais continua com pelo menos um terço da altura.
    await j.cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 730, deviceScaleFactor: 1, mobile: false }); await esperar(400); await foto('24-computador-baixa');
    const baixa = await j.js(`(() => { const p = document.querySelector('.pes'), l = document.querySelector('.rolagem'); return { lista: l.clientHeight, pe: p.clientHeight, dentro: p.getBoundingClientRect().bottom <= innerHeight } })()`);
    await j.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); if (baixa.lista < 200 || !baixa.dentro) throw new Error('janela baixa ' + JSON.stringify(baixa)); console.log('       janela baixa', JSON.stringify(baixa));
  });
  await passo('Claude puro, opencode e Antigravity abrem pelo diálogo', async () => {
    for (const [especie, diz, nome] of [['Claude puro', 'Claude de teste', 'Claude puro'], ['opencode', 'opencode de teste', 'opencode'], ['Antigravity', 'agy de teste', 'Antigravity']]) {
      await j.tecla('T', { ctrl: true, shift: true, code: 'KeyT', cod: 84 }); await j.clicar('dialog footer [role=radio]', especie); await esperar(150); if (nome === 'opencode') await foto('16-novo');
      await j.clicar('.linha', 'forja'); await naTela(diz); await j.ate(`document.querySelector('.painel.atual header .nome').textContent === '${nome}'`, 'nome');
      await j.clicar('.painel.atual .botao-icone', 'Fechar terminal');
      await j.ate(`document.querySelectorAll('.lateral button.item').length === 3`, 'fechou');
    }
  });
  await passo('segunda opinião: escolho o agente, leio o texto, e o parecer volta a quem fez', async () => {
    await j.clicar('.lateral button.item', 'cota'); await j.clicar('.painel.atual .botao-icone', 'Chamar outro agente'); await j.ate(`document.querySelector('dialog textarea')?.value.startsWith('Dê uma segunda opinião')`, 'texto');
    await j.clicar('dialog [role=radio]', 'opencode'); await esperar(200); await foto('28-parceria'); await j.clicar('dialog footer .botao', 'Pedir a segunda opinião');
    await naTela('opencode de teste'); await estado('Pronto'); if (await j.js(`!!document.querySelector('.parecer')`)) throw new Error('ofereceu parecer que não existe');
    await j.clicar('.painel.atual .xterm'); await j.texto('vai'); await j.enter(); await j.ate(`!!document.querySelector('.parecer')`, 'faixa do parecer'); await foto('29-parecer');
    await j.clicar('.parecer .botao', 'Mandar o parecer'); await naTela('Falta tratar a pasta vazia'); if ((await j.js(`document.querySelector('.painel.atual b').textContent`)) !== 'orbita') throw new Error('foi para o terminal errado');
    await j.clicar('.lateral button.item', 'Segunda opinião'); await j.clicar('.painel.atual .botao-icone', 'Fechar terminal'); await j.ate(`document.querySelectorAll('.lateral button.item').length === 3`, 'fechou');
  });
  await passo('conversa antiga se retoma pela busca', async () => {
    writeFileSync(path.join(dir, 'claude/projects/-x/antiga-1.jsonl'), JSON.stringify({ type: 'user', cwd }) + '\n' + JSON.stringify({ type: 'ai-title', aiTitle: 'Letra gótica nova' }) + '\n');
    // A prova roda em /tmp, de onde as conversas são escondidas: aqui basta ver o vazio dito com palavras.
    await j.tecla('T', { ctrl: true, shift: true, code: 'KeyT', cod: 84 }); await j.clicar('[role=tab]', 'Retomar conversa');
    await j.ate(`document.querySelector('.lista').textContent.includes('Nenhuma conversa')`, 'vazio'); await j.clicar('dialog .botao-icone', 'Fechar');
  });
  await passo('fechar some na hora, e Desfazer devolve o mesmo terminal vivo', async () => {
    const lista = `[...document.querySelectorAll('.lateral button.item .nome')].map(e => e.textContent).join('|')`, antes = await j.js(lista), nome = await j.js(`document.querySelector('.painel.atual header b').textContent`), tinha = await j.js(TELA);
    await j.ate(`!document.querySelector('.aviso.feito')`, 'avisos de antes saírem', 9000);
    await j.clicar('.painel.atual .botao-icone', 'Fechar terminal'); if ((await j.js(`document.querySelectorAll('.lateral button.item').length`)) !== 2) throw new Error('não sumiu na hora');
    await foto('19-desfazer');
    // Com uma janela aberta por cima, o aviso segue à frente do véu, e o Desfazer dele se clica com o mouse de verdade.
    await j.clicar('.topo .botao-icone', 'Preferências'); await j.ate(`!!document.querySelector('dialog[open] .aviso.feito')`, 'o aviso na janela aberta'); await esperar(300); await foto('19-desfazer-por-cima');
    if (!(await j.js(`(() => { const r = [...document.querySelectorAll('.aviso .botao')].find((b) => b.textContent.includes('Desfazer')).getBoundingClientRect(); return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.aviso') })()`))) throw new Error('o aviso ficou atrás da janela');
    await j.clicar('.aviso .botao', 'Desfazer'); await j.clicar('dialog .botao-icone', 'Fechar'); await j.ate(`!document.querySelector('dialog')`, 'fechou');
    await j.ate(`${lista} === ${JSON.stringify(antes)} && document.querySelector('.painel.atual header b').textContent === ${JSON.stringify(nome)}`, 'voltou'); await naTela(tinha.trim().split('\n')[0].trim());
  });
  await passo('movimento reduzido: nada se mexe, e o diálogo fecha', async () => {
    await j.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await esperar(350); // o que já corria do passo anterior acaba
    await j.clicar('.topo .botao-icone', 'Preferências'); const q = await j.js(`document.getAnimations().map(a => (a.animationName || 'por código') + ' em ' + a.effect.target.className).join()`); if (q) throw new Error('há animação: ' + q);
    await j.clicar('dialog .botao-icone', 'Fechar'); await j.ate(`!document.querySelector('dialog')`, 'fechou'); await j.cdp('Emulation.setEmulatedMedia', { features: [] });
  });
  await passo('fechei a janela e abri de novo: os três seguem vivos', async () => {
    const antes = j.erros; await j.fechar(); j = await abrirJanela({ dir, tela, env, som: path.join(raiz, 'testes/som/e-isso.wav') }); j.erros.push(...antes);
    await j.ate(`document.querySelectorAll('.lateral button.item:not(.dormindo)').length === 3`, 'três vivos');
    await j.clicar('.lateral button.item'); await naTela('ação: publicar ação');
  });
  if (vozAqui) await passo('um clique só: ela transcreve enquanto falo e para sozinha no "é isso"', async () => {
    await estado('Pronto'); await j.clicar('.falar'); const t0 = Date.now();
    await j.ate(`document.querySelector('.ao-vivo')?.textContent.includes('pincel')`, 'texto enquanto falo', 20000); await foto('21-ao-vivo'); const vi = Date.now() - t0;
    if (!(await j.js(`!!document.querySelector('.falar.ouvindo')`))) throw new Error('só mostrou depois de parar');
    const ouvi = await j.ate(`window.fay.pedir('estado').then(({ r }) => r.terminais.find((t) => t.id === document.querySelector('.painel.atual')?.dataset.t && /pincel/i.test(t.pedido) && t.projeto.nome)?.pedido)`, 'parou e enviou sozinha', 25000);
    if (!/pincel.*contorno da tela/i.test(ouvi) || /isso/i.test(ouvi)) throw new Error('ouvi: ' + ouvi);
    if (await j.js(`[...document.querySelectorAll('.aviso')].some(a => /pincel/i.test(a.textContent))`)) throw new Error('repetiu a frase num aviso');
    console.log(`       texto aos ${vi / 1000} s, parou aos ${(Date.now() - t0) / 1000} s (o "é isso" termina aos 8,8 s): ${ouvi}`);
    // A fila só esvazia 1,7 s depois da entrega; matar o núcleo antes disso, dois passos adiante, devolvia o recado.
    await naTela('ação: ' + ouvi.slice(0, 20)); await j.ate(`!document.querySelector('.painel .faixa')`, 'fila vazia'); await estado('Pronto');
  });
  if (vozAqui && tela) await passo('o Ctrl da direita me chama: toque liga e desliga, e Ctrl+C não', async () => {
    const aperta = (...a) => execFileSync('python3', [path.join(raiz, 'testes/tecla_teste.py'), 'apertar', ...a], { env: { ...process.env, DISPLAY: tela } }), ouvindo = `!!document.querySelector('.falar.ouvindo')`;
    aperta('+ctrl', '0.05', '+c', '-c', '-ctrl'); await esperar(400); if (await j.js(ouvindo)) throw new Error('Ctrl+C chamou');
    aperta('+ctrl', '0.08', '-ctrl'); await j.ate(ouvindo, 'toque ligou', 3000); aperta('+ctrl', '0.08', '-ctrl'); await j.ate(`!${ouvindo}`, 'toque desligou', 3000);
    await j.ate(`!document.querySelector('.situacao.trabalhando')`, 'fim', 20000); await j.tecla('Escape', { cod: 27 }); await j.ate(`!document.querySelector('.ouvido')`, 'limpo');
    aperta('+ctrl', '0.6', '+c', '-c', '-ctrl'); await esperar(500); if (await j.js(`!!document.querySelector('.falar.ouvindo, .ouvido')`)) throw new Error('atalho lento deixou resto');
  });
  await passo('Claude que sai dorme e retoma no botão', async () => {
    await j.texto('sair'); await j.enter(); await j.clicar('.painel .botao', 'Retomar'); await estado('Pronto'); await naTela('Claude de teste');
  });
  await passo('núcleo morto de repente: aviso, e as conversas voltam dormindo', async () => {
    // Congelado, o núcleo não responde: o nome novo já tem de estar na tela. Morto, tem de voltar o antigo, com o motivo.
    const { pid } = (await j.js(`window.fay.pedir('estado')`)).r, nome = `document.querySelector('.painel.atual header .nome').textContent`, antes = await j.js(nome);
    process.once('exit', () => { try { process.kill(pid, 'SIGKILL'); } catch { /* já morreu */ } }); // falhou aqui, não fica núcleo congelado para trás
    process.kill(pid, 'SIGSTOP'); await j.clicar('.painel.atual .botao-icone', 'Renomear'); await j.texto('Nome otimista'); await j.enter();
    await j.ate(`${nome} === 'Nome otimista'`, 'nome novo na hora', 1500);
    process.kill(pid, 'SIGKILL'); await j.ate(`${nome} === ${JSON.stringify(antes)} && !!document.querySelector('.aviso.falha')`, 'nome antigo e motivo'); await foto('20-voltou');
    await j.ate(`document.querySelector('.faixa')?.textContent.includes('núcleo parou')`, 'aviso'); await j.clicar('.faixa .botao', 'Ligar');
    await j.ate(`document.querySelectorAll('.item.dormindo').length === 3 && !document.querySelector('.faixa')`, 'três dormindo'); await foto('5-dormindo');
  });
  await passo('letra pequena legível (4,5:1) em todos os temas', async () => {
    await j.clicar('.topo .botao-icone', 'Preferências'); await esperar(200); await foto('6-preferencias');
    const ruins = await j.js(`(() => { const l = c => { const [r,g,b] = c.match(/[\\d.]+/g).map(Number).map(x => { x/=255; return x<=.04045?x/12.92:((x+.055)/1.055)**2.4 }); return .2126*r+.7152*g+.0722*b };
      const c = document.createElement('i'); document.body.append(c); const v = t => { c.style.color = 'var('+t+')'; return l(getComputedStyle(c).color) }; const r = [];
      for (const o of document.querySelectorAll('dialog select option')) { document.documentElement.dataset.tema = o.value; for (const f of ['--ground','--surface','--raised']) for (const t of ['--ink','--muted','--faint','--bad']) { const [a,b] = [v(t), v(f)].sort((x,y)=>y-x); const k = (a+.05)/(b+.05); if (k < 4.5) r.push(o.value+' '+t+' em '+f+' '+k.toFixed(2)) } }
      document.documentElement.dataset.tema = 'taverna'; c.remove(); return r })()`);
    if (ruins.length) throw new Error(ruins.join('; '));
  });
  await passo('nada redondo, e todo botão com ícone', async () => { if (tortos.size) throw new Error([...tortos].join('; ')); });
  await passo('nenhum erro na página', async () => { if (j.erros.length) throw new Error(j.erros.join(' | ')); });
} finally {
  await j.js(`window.fay.pedir('encerrar')`).catch(() => {}); await esperar(700); await j.fechar(); await esperar(300);
  await passo('encerrado, não sobra núcleo nem terminal', async () => {
    // O processo do celular, sem ninguém pareado, sai meio segundo depois da janela.
    const olhar = () => readdirSync('/proc').filter((p) => /^\d+$/.test(p) && (() => { try { return readFileSync(`/proc/${p}/environ`, 'utf8').includes('FAY_DIR=' + dir); } catch { return false; } })()); let vivos = olhar(); for (let i = 0; i < 10 && vivos.length; i++) { await esperar(200); vivos = olhar(); }
    if (vivos.length) throw new Error('vivos: ' + vivos.map((p) => p + ' ' + readFileSync(`/proc/${p}/cmdline`, 'utf8').replaceAll('\0', ' ').slice(0, 80)).join('; '));
  });
  rmSync(dir, { recursive: true, force: true });
}
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo ok'); process.exit(falhas ? 1 : 0);
