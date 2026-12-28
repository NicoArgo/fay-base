// Desenha app/icone.png: o anel da voz (web/src/anel-tela.ts) sem os raios, só o círculo e a espada, como o dono pediu em 22/12/2026.
// A espada vem de web/src/icones.tsx e as cores do tema Taverna, as fontes únicas de cada um.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const raiz = fileURLToPath(new URL('..', import.meta.url)), ler = (a) => readFileSync(path.join(raiz, a), 'utf8');
const espada = ler('web/src/icones.tsx').match(/ESPADA = '([^']+)'/)[1];
const tema = ler('web/src/tema-fay.css'), cor = (n) => tema.match(new RegExp(`--${n}:\\s*(#[0-9a-f]+)`, 'i'))[1];
const rosa = ler('web/src/preferencias.ts').match(/destaque: '(#[0-9a-f]+)'/)[1], fundo = cor('ground'), claro = cor('ink');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="-106 -106 212 212">
<defs><filter id="brilho" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="9"/></filter><filter id="fio" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4"/></filter></defs>
<circle r="96" fill="${fundo}"/>
<g filter="url(#fio)" opacity=".8"><circle r="88" fill="none" stroke="${rosa}" stroke-width="8"/></g>
<circle r="88" fill="none" stroke="${rosa}" stroke-width="7"/>
<g transform="scale(2.15) translate(-32 -29)"><path d="${espada}" fill="${rosa}" filter="url(#brilho)"/><path d="${espada}" fill="${rosa}" filter="url(#fio)"/><path d="${espada}" fill="${claro}"/></g></svg>`;
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-icone-'));
writeFileSync(path.join(dir, 'i.html'), `<body style="margin:0">${svg}`);
execFileSync('google-chrome', ['--headless=new', '--mute-audio', '--hide-scrollbars', '--default-background-color=00000000', '--window-size=512,512', '--user-data-dir=' + path.join(dir, 'p'), '--screenshot=' + path.join(raiz, 'app/icone.png'), 'file://' + path.join(dir, 'i.html')], { stdio: 'ignore' });
rmSync(dir, { recursive: true, force: true });
