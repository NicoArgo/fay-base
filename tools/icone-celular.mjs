// Os ícones do aplicativo do celular, tirados de app/icone.png (tools/icone.mjs) e da espada de web/src/icones.tsx.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const raiz = fileURLToPath(new URL('..', import.meta.url)), pub = path.join(raiz, 'celular/public'), espada = readFileSync(path.join(raiz, 'web/src/icones.tsx'), 'utf8').match(/ESPADA = '([^']+)'/)[1];
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
for (const n of [192, 512]) ff('-i', path.join(raiz, 'app/icone.png'), '-vf', `scale=${n}:${n}`, path.join(pub, `icone-${n}.png`));
// O Android corta as bordas deste: o desenho fica no miolo, e o fundo vai até o fim.
ff('-f', 'lavfi', '-i', 'color=0x08040f:s=512x512', '-i', path.join(raiz, 'app/icone.png'), '-filter_complex', '[1]scale=384:384[i];[0][i]overlay=64:64', '-frames:v', '1', path.join(pub, 'icone-cheio-512.png'));
// O selo da barra de status é só a forma: o Android a pinta de uma cor.
const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-selo-')); writeFileSync(path.join(dir, 's.html'), `<body style="margin:0"><svg width="96" height="96" viewBox="0 0 64 64"><path d="${espada}" fill="#fff"/></svg>`);
execFileSync('google-chrome', ['--headless=new', '--mute-audio', '--hide-scrollbars', '--default-background-color=00000000', '--window-size=96,96', '--user-data-dir=' + path.join(dir, 'p'), '--screenshot=' + path.join(pub, 'selo.png'), 'file://' + path.join(dir, 's.html')], { stdio: 'ignore' });
rmSync(dir, { recursive: true, force: true });
