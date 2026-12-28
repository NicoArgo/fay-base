// Fala com o núcleo; sobe um se não houver. Usado pela janela e pelos testes.
import { spawn } from 'node:child_process';
import { openSync } from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { REGISTRO, SOQUETE, criarPastas } from './caminhos.mjs';
import { enviarLinha, lerLinhas } from './linhas.mjs';

const tentar = (soquete) => new Promise((ok) => { const s = net.connect(soquete); s.once('connect', () => ok(s)); s.once('error', () => ok(null)); });

/** `subir: false`: só entra se já houver um. `programa` e `soquete`: o processo do celular atende do mesmo jeito. */
export async function conectar({ aoEvento = () => {}, aoCair = () => {}, soquete = SOQUETE, programa = './nucleo.mjs', subir = true } = {}) {
  let s = await tentar(soquete);
  if (!s && !subir) throw new Error('A FAY está fechada neste computador.');
  if (!s) {
    criarPastas();
    const log = openSync(REGISTRO, 'a', 0o600);
    spawn(process.execPath, [fileURLToPath(new URL(programa, import.meta.url))], {
      detached: true, stdio: ['ignore', log, log], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    }).unref();
    for (let i = 0; i < 60 && !s; i++) { await new Promise((ok) => setTimeout(ok, 100)); s = await tentar(soquete); }
    if (!s) throw new Error('O núcleo não subiu. O registro está em ' + REGISTRO);
  }
  const pendentes = new Map();
  let n = 0;
  lerLinhas(s, (m) => {
    if (m.ev) return aoEvento(m);
    const p = pendentes.get(m.id); pendentes.delete(m.id);
    if (m.erro) p?.nao(new Error(m.erro)); else p?.ok(m.r);
  });
  s.on('error', () => {});
  s.on('close', () => { for (const p of pendentes.values()) p.nao(new Error('O núcleo caiu.')); pendentes.clear(); aoCair(); });
  return {
    pedir: (op, a) => new Promise((ok, nao) => { if (s.destroyed) return nao(new Error('O núcleo caiu.')); pendentes.set(++n, { ok, nao }); enviarLinha(s, { id: n, op, a }); }),
    fechar: () => s.destroy(),
  };
}
