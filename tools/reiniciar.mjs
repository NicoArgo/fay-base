// Reinicia o núcleo e a janela da FAY sem perder as conversas: espera quem está no meio de algo, reabre os terminais que estavam abertos e
// deixa um recado no que pediu, para a sessão de lá seguir. Roda solto, porque quem pede mora no núcleo que vai cair:
//   setsid node tools/reiniciar.mjs <terminal> ["recado"] </dev/null >/dev/null 2>&1 &       O que fez fica em ~/.local/state/fay/reinicio.log
// Terminal comum não volta: havendo um aberto, para e diz qual. Com o ok do dono, --encerra-comuns.
// --so-fechar: só fecha a FAY inteira, para o instalador trocar as peças. Rode num terminal fora dela.
// O botão Atualizar da janela chama com --janela=<pid> e, quando só ela mudou, --so-janela: aí o núcleo e os terminais seguem.
// O treino da voz é um serviço à parte e segue.
import { execFile, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as d } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { SOQUETE_CELULAR } from '../nucleo/caminhos.mjs';
import { conectar } from '../nucleo/cliente.mjs';
import { emUso } from '../nucleo/em_uso.mjs';
import { MAC } from '../nucleo/sistema.mjs';
import { marcar } from '../nucleo/versao.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''), ARGS = process.argv.slice(2), SO_JANELA = ARGS.includes('--so-janela'), SO_FECHAR = ARGS.includes('--so-fechar'), COMUNS = ARGS.includes('--encerra-comuns');
const DELA = Number(ARGS.find((a) => a.startsWith('--janela='))?.slice(9)) || null, [MEU, RECADO] = ARGS.filter((a) => !a.startsWith('--')), LOG = path.join(os.homedir(), '.local/state/fay/reinicio.log');
const ESPERA_MAXIMA = 30 * 60000, PRAZO_DA_JANELA = Number(process.env.FAY_PRAZO_JANELA) || 25000;
fs.mkdirSync(path.dirname(LOG), { recursive: true });
const diga = (...a) => { fs.appendFileSync(LOG, new Date().toLocaleString('pt-BR') + ' ' + a.join(' ') + '\n'); if (SO_FECHAR) console.log(a.join(' ')); }, vivo = (p) => { try { process.kill(p, 0); return true; } catch { return false; } };
const parar = (...a) => { diga(...a); process.exit(1); };
/** A FAY está fechada: quem pode dizer algo ao dono é o sistema. Em teste, ninguém. */
const avisar = (texto) => new Promise((ok) => { if (process.env.FAY_DIR) return ok(); execFile(...(MAC ? ['/usr/bin/osascript', ['-e', 'on run a', '-e', 'display notification (item 1 of a) with title "FAY"', '-e', 'end run', texto]] : ['notify-send', ['-a', 'FAY', '-u', 'critical', 'FAY', texto]]), { timeout: 5000 }, () => ok()); });
/** Um atalho dura um instante. O que passa de 10 s é a janela: com a FAY fechada, a tecla Nitro a abre e ela fica com --acao na linha (23/12/2026). */
const idade = (p) => { try { return parseFloat(fs.readFileSync('/proc/uptime', 'utf8')) - Number(fs.readFileSync(`/proc/${p}/stat`, 'utf8').split(') ').pop().split(' ')[19]) / 100; } catch { return 0; } };
/** A janela do dono: a de prova tem porta de depuração ou --no-sandbox. */
const APP_DO_MAC = path.join(os.homedir(), 'Applications/FAY.app');
const janelasDoMac = () => spawnSync('/bin/ps', ['-axww', '-o', 'pid=,command='], { encoding: 'utf8', maxBuffer: 16e6 }).stdout.split('\n').flatMap((l) => { const m = l.trim().match(/^(\d+) (.*)$/); return m && m[2].startsWith(APP_DO_MAC + '/Contents/MacOS/') && !/--type=|\/(nucleo|tools)\/[\w-]+\.mjs|--remote-debugging/.test(m[2]) ? [Number(m[1])] : []; });
const janelas = () => MAC ? janelasDoMac() : fs.readdirSync('/proc').filter((p) => /^\d+$/.test(p)).flatMap((p) => { let l; try { l = fs.readFileSync(`/proc/${p}/cmdline`, 'utf8').replace(/\0/g, ' '); } catch { return []; } return l.startsWith(RAIZ + '/node_modules/electron/dist/electron') && !/--type=|\/(nucleo|tools)\/[\w-]+\.mjs|--no-sandbox|--remote-debugging/.test(l) && (!/--acao=/.test(l) || idade(p) > 10) ? [Number(p)] : []; });
const ambiente = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'CLAUDECODE' && !/^(CLAUDE_|ELECTRON_|FAY_)/.test(k)));
const abrirJanela = () => spawn(...(MAC ? ['/usr/bin/open', [APP_DO_MAC]] : [RAIZ + '/app/fay', []]), { cwd: os.homedir(), env: ambiente(), detached: true, stdio: 'ignore' }).unref();
let fechou = false;
try {
  let c = await conectar(SO_FECHAR ? { subir: false } : {}).catch((e) => { if (SO_FECHAR) return null; throw e; });
  /** Núcleo de antes deste pedido: vale o que o `estado` conta. */
  const uso = (segurar = false) => c.pedir('emUso', { soJanela: SO_JANELA, segurar }).catch(async (e) => { if (e.message !== 'Pedido desconhecido.') throw e; return emUso({ terminais: (await c.pedir('estado')).terminais, soJanela: SO_JANELA }); });
  const inicio = Date.now(); let dito = '';
  const calma = async (vezes, passo) => {
    for (let calmo = 0; ;) {
      const { espera } = await uso(!SO_JANELA); calmo = espera.length ? 0 : calmo + 1; if (calmo >= vezes) return;
      if (Date.now() - inicio > ESPERA_MAXIMA) parar('desisti depois de meia hora, esperando:', espera.join('; ') || 'tudo parar');
      if (espera.length && espera.join() !== dito) { dito = espera.join(); if (SO_FECHAR) console.log('Espero ' + espera.join('; ') + '.'); }
      await d(passo);
    }
  };
  // Construir antes de fechar: se falhar, a FAY aberta continua como está.
  const pronta = async () => { try { const m = JSON.parse(fs.readFileSync(RAIZ + '/web/dist/versao.json', 'utf8')), a = await marcar('janela', RAIZ); return !!a && m.feito === a.feito; } catch { return false; } };
  const construir = async () => { if (SO_FECHAR || (await pronta())) return; const r = spawnSync(process.execPath, [RAIZ + '/node_modules/vite/bin/vite.js', 'build', 'web'], { cwd: RAIZ, encoding: 'utf8', timeout: 180000 }); if (r.status !== 0) parar('A construção falhou, e nada foi fechado:', (r.stderr || String(r.error ?? '')).trim().split('\n')[0]); };
  let abertos = [];
  if (c) {
    const { perde } = await uso(); if (perde.length && !DELA && !COMUNS) parar('nada foi fechado: estes não voltam sozinhos:', perde.join('; ') + '. Feche-os, ou repita com --encerra-comuns.');
    // Livre, e ainda livre 25 s depois: é o tempo de a voz ler a última linha. Pela janela, quem segurou o botão já decidiu.
    for (let vezes = SO_JANELA || SO_FECHAR ? 1 : DELA ? 2 : 9; ; vezes = 1) { await calma(vezes, 3000); await construir(); if (!(await uso(!SO_JANELA)).espera.length) break; } // enquanto construía, alguém pode ter começado
    abertos = (await c.pedir('estado')).terminais.filter((t) => t.conversa && !['dormindo', 'encerrado'].includes(t.estado)).map((t) => t.id);
  }
  const j = DELA ? [DELA] : janelas(); if (j.length > 1) parar('desisti: achei mais de uma janela:', j.join(' '));
  const velhas = new Set([...j, ...(c ? await c.pedir('janelas').catch(() => []) : [])]);
  // A janela sai antes: aberta, ela subiria um núcleo assim que o dela caísse.
  for (const p of j) { process.kill(p, 'SIGTERM'); for (let i = 0; i < 20 && vivo(p); i++) await d(500); if (vivo(p)) parar('a janela não fechou'); }
  fechou = true;
  if (c && !SO_JANELA) {
    const { pid } = await c.pedir('estado'); await c.pedir('encerrar').catch(() => {});
    // Ele dá 3 s a quem não quer sair. Outro no lugar antes disso acharia as conversas ainda abertas.
    for (let i = 0; i < 100 && vivo(pid); i++) await d(100);
    if (vivo(pid)) throw new Error('o núcleo ' + pid + ' não saiu');
  }
  if (SO_FECHAR) {
    const cel = await conectar({ soquete: SOQUETE_CELULAR, subir: false }).catch(() => null); if (cel) { await cel.pedir('encerrar').catch(() => {}); await d(800); }
    diga('A FAY está fechada.'); process.exit();
  }
  // Quem abre se apresenta ao núcleo. Sem isto, "janela nova" era registrado mesmo com ela no chão (vistoria de 25/12/2026).
  abrirJanela(); let nova = null;
  for (let i = 0, outra = false; i < PRAZO_DA_JANELA / 250 && !nova; i++) {
    await d(250); const n = await conectar({ subir: false }).catch(() => null); if (!n) continue;
    try { nova = (await n.pedir('janelas')).find((p) => !velhas.has(p)) ?? null; } catch (e) { if (e.message === 'Pedido desconhecido.') nova = janelas().find((p) => !velhas.has(p)) ?? null; } finally { n.fechar(); }
    if (!nova && !outra && i > PRAZO_DA_JANELA / 500) { outra = true; abrirJanela(); } // mais uma vez: com ela já aberta, isto só a traz para a frente
  }
  const semJanela = () => avisar('Atualizei, mas a janela não abriu. Abra a FAY pelo menu.');
  if (SO_JANELA) { if (!nova) { await semJanela(); parar('a janela fechou e não abriu de novo; o núcleo seguiu'); } diga('janela nova', nova + '; o núcleo seguiu'); process.exit(); }
  c = await conectar(); const falhou = [];
  for (const t of abertos) await c.pedir('acordar', { t, cols: 130, rows: 40 }).catch((e) => falhou.push(t + ': ' + e.message));
  const e = await c.pedir('estado'); diga('núcleo novo', e.pid, '| janela', nova ?? 'não abriu', '| reabertos', abertos.length - falhou.length, 'de', abertos.length, falhou.join('; '));
  if (MEU && RECADO) await c.pedir('recado', { t: MEU, texto: RECADO }).catch((x) => diga('o recado não entrou:', x.message));
  if (!nova) { await semJanela(); process.exit(1); }
  if (falhou.length) await avisar(`${falhou.length === 1 ? 'Um terminal não reabriu' : falhou.length + ' terminais não reabriram'}. A conversa está guardada: clique nele para retomar.`);
} catch (e) { diga('FALHA', e.stack.replace(/\s*\n\s*/g, ' ')); if (fechou) await avisar('A atualização parou no meio. Abra a FAY pelo menu; as conversas estão guardadas.'); process.exit(1); }
process.exit();
