import './casa.mjs';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

test('shell e agente marcado só para o computador não abrem pelo celular', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'fay-longe-')); process.env.FAY_DIR = dir;
  try {
    const { PASTA_CONFIG } = await import('../nucleo/caminhos.mjs'), { abreDeLonge, ficha } = await import('../nucleo/agentes.mjs');
    assert.ok(PASTA_CONFIG.startsWith(dir));
    writeFileSync(path.join(PASTA_CONFIG, 'meus-agentes.json'), JSON.stringify([{ id: 'termux', nome: 'Celular', comando: 'ssh', soNoComputador: true }, { id: 'eco', comando: 'cat' }]));
    assert.equal(ficha('termux').nome, 'Celular');
    assert.deepEqual(['claude', 'eco', 'termux', 'shell', 'nenhum'].map(abreDeLonge), [true, true, false, false, false]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
