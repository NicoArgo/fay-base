// As próximas falas do dono, com o som, para comparar modelos de ouvir com a voz dele e não com voz sintética. Ele autorizou
// em 22/12/2026: 50 frases, só neste computador. Fora da cópia diária e do git; `tools/medir-ouvido.py --apagar` limpa.
// Só junta enquanto existir o arquivo `juntando`, que some na última: sem isso a coleta não teria fim.
import { copyFileSync, chmodSync, existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PASTA_CONFIG } from './caminhos.mjs';

export const PASTA_OUVIDAS = path.join(PASTA_CONFIG, 'ouvidas');
const JUNTANDO = path.join(PASTA_OUVIDAS, 'juntando'), QUANTAS = 50;

/** Nunca atrapalha quem está falando: qualquer falha vira linha no registro. */
export function guardarOuvida(som, r, { nomes = [], antes = '', aviso = () => {} } = {}) {
  try {
    // Uma ou duas palavras não separam um modelo do outro.
    if (!existsSync(JUNTANDO) || String(r?.texto ?? '').trim().split(/\s+/).length < 3) return false;
    const n = readdirSync(PASTA_OUVIDAS).filter((x) => x.endsWith('.webm')).length;
    if (n < QUANTAS) {
      const base = path.join(PASTA_OUVIDAS, new Date().toISOString().replace(/[:.]/g, '-'));
      copyFileSync(som, base + '.webm'); chmodSync(base + '.webm', 0o600);
      writeFileSync(base + '.json', JSON.stringify({ texto: r.texto, certeza: r.certeza, nomes, antes }), { mode: 0o600 });
    }
    if (n + 1 >= QUANTAS) { rmSync(JUNTANDO); aviso('ouvidas: as', QUANTAS, 'frases estão juntas'); }
    return n < QUANTAS;
  } catch (e) { aviso('ouvidas:', e.message); return false; }
}
