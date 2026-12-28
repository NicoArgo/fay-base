// Os atalhos no arquivo do COSMIC: entram sem tomar tecla de ninguém, e rodar de novo não repete.
import './casa.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
const casa = mkdtempSync(path.join(os.tmpdir(), 'fay-cosmic-')); after(() => rmSync(casa, { recursive: true, force: true }));
const pasta = path.join(casa, 'cosmic/com.system76.CosmicSettings.Shortcuts/v1'), custom = path.join(pasta, 'custom'), estado = path.join(casa, 'estado/fay');
const modelo = path.join(casa, 'modelo'); writeFileSync(modelo, 'Outro\n')
const por = (programa = '/casa/Área de trabalho/fay/app/fay') => execFileSync('python3', [fileURLToPath(new URL('../tools/atalhos-cosmic.py', import.meta.url)), programa], { encoding: 'utf8', env: { ...process.env, XDG_CONFIG_HOME: casa, XDG_STATE_HOME: path.join(casa, 'estado'), FAY_MODELO: modelo } });
const vezes = (t, s) => t.split(s).length - 1;

test('arquivo que não existe nasce com os dois, e rodar de novo não muda nada', () => {
  por(); const um = readFileSync(custom, 'utf8');
  assert.match(um, /Ctrl,\s+Alt,\s+\],\s+key: "space",\s+description: Some\("FAY: falar"\),\s+\): Spawn\("'\/casa\/Área de trabalho\/fay\/app\/fay' --acao=voz"\),/); assert.equal(vezes(um, '--acao='), 2);
  por(); assert.equal(readFileSync(custom, 'utf8'), um);
  por('/outro/fay'); const outro = readFileSync(custom, 'utf8'); assert.equal(vezes(outro, '--acao='), 2); assert.equal(vezes(outro, '/casa/'), 0, 'a pasta mudou de lugar e o atalho foi junto');
});
test('o que já existe fica, com cópia, e tecla ocupada não é tomada', () => {
  mkdirSync(pasta, { recursive: true });
  const dele = '{\n    (modifiers: [Super], key: "d"): Spawn("mostrar (a) mesa"),\n    (\n        modifiers: [\n            Alt,\n            Ctrl,\n        ],\n        key: "g",\n        description: Some("Meu (jogo)"),\n    ): Spawn("jogo"),\n    (modifiers: [Super], key: "g"): Disable\n}';
  writeFileSync(custom, dele); const disse = por(), novo = readFileSync(custom, 'utf8');
  assert.ok(novo.startsWith(dele.slice(0, -2) + ',')); assert.equal(vezes(novo, '--acao=voz'), 1); assert.equal(vezes(novo, '--acao=gravar'), 0); assert.match(disse, /Ctrl\+Alt\+G já tem dono \(Spawn\("jogo"\)\)/);
  assert.ok(readdirSync(estado).some((n) => readFileSync(path.join(estado, n), 'utf8') === dele), 'a cópia é igual ao que havia'); assert.deepEqual(readdirSync(pasta), ['custom']);
});
test('no Acer Nitro a tecla Nitro também fala, uma vez só, e não é tomada de outro', () => {
  writeFileSync(modelo, 'Nitro ANV15-51\n'); rmSync(custom, { force: true });
  por(); const um = readFileSync(custom, 'utf8');
  assert.match(um, /modifiers: \[\],\s+key: "XF86Presentation",\s+description: Some\("FAY: falar \(tecla Nitro\)"\),\s+\): Spawn\("[^"]+ --acao=voz"\),/); assert.equal(vezes(um, '--acao=voz'), 2);
  por(); assert.equal(readFileSync(custom, 'utf8'), um);
  writeFileSync(custom, '{\n    (modifiers: [], key: "XF86Presentation"): Spawn("dele"),\n}\n'); assert.match(por(), /Tecla Nitro já tem dono/); assert.equal(vezes(readFileSync(custom, 'utf8'), '--acao=voz'), 1);
});
