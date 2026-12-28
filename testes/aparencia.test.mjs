// As regras visuais do dono (22/12/2026) que o olho deixaria passar: canto reto, um desenho por sentido, movimento por token.
import './casa.mjs';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../web/src/', import.meta.url));
const ler = (n) => readFileSync(path.join(src, n), 'utf8');
const estilo = ler('estilo.css'), nossos = estilo + ler('tema-fay.css'), telas = readdirSync(src).filter((n) => n.endsWith('.tsx'));

test('nenhum canto arredondado', () => {
  for (const [, v] of nossos.matchAll(/border(?:-[a-z]+)*-radius:\s*([^;}]+)/g)) assert.equal(v.trim(), '0');
  for (const [, n] of ler('temas.css').matchAll(/^\s*(--raio-[a-z]+):/gm)) assert.match(estilo, new RegExp(n + ': 0px'), n + ' não foi zerado');
  assert.doesNotMatch(nossos, /radial-gradient\(circle/);
  for (const n of telas) assert.doesNotMatch(ler(n), /borderRadius|\brx=|strokeLinecap="round"|strokeLinejoin="round"/, n);
});
test('um desenho por sentido, sem curva, e todos em uso', async () => {
  const bloco = ler('icones.tsx').match(/DESENHOS = \{([\s\S]*?)\n\} as const/)[1];
  const l = [...bloco.matchAll(/^\s+(\w+): '([^']+)'/gm)].map(([, n, d]) => [n, d]);
  assert.ok(l.length > 40);
  const vistos = new Map();
  for (const [n, d] of l) { assert.ok(!vistos.has(d), `${n} repete ${vistos.get(d)}`); vistos.set(d, n); assert.doesNotMatch(d, /[acqst]/i, n + ' tem curva'); }
  const uso = telas.concat('nucleo.ts').map((n) => (n === 'icones.tsx' ? '' : ler(n))).join('\n');
  for (const [n] of l) assert.ok(new RegExp(`['"]${n}['"]`).test(uso), n + ' não é usado');
});
test('movimento sai de token, menos o contínuo e o tremor da falha', () => {
  for (const [, v] of estilo.matchAll(/(?:transition|animation):\s*([^;}]+)/g)) {
    if (/infinite|tremer|none|encolher|--prazo/.test(v)) continue; // --prazo mostra o tempo do Desfazer, não é movimento
    assert.match(v, /var\(--mov-/, v); assert.doesNotMatch(v.replace('330ms backwards', ''), /\d+m?s\b/, v);
  }
  for (const [, v] of estilo.matchAll(/([^{}]*infinite[^}]*)\}/g)) assert.match(v, /animation-play-state: var\(--laco\)/, v);
});
test('sombra dura: deslocada, sem desfoque, e só por token', () => {
  for (const [, v] of estilo.matchAll(/--sombra-\d: ([^;]+);/g)) assert.match(v, /^(\dpx \dpx 0 var\(--(sombra|line)\)|0 0 transparent)$/, v);
  // Brilho com desfoque só no que acende: o ponto do projeto, a luz de gravar e o botão que ouve.
  for (const linha of nossos.split('\n')) if (/box-shadow:[^;]*\b0 0 (\d{2,}px|8px|calc)/.test(linha)) assert.match(linha, /\.ponto|\.luz|\.ouvindo|\.lateral/, linha.slice(0, 90));
});
test('nada que se move por código refaz a página', () => {
  for (const [, q] of ler('movimento.ts').matchAll(/\.animate\(([^;]+)/g)) assert.doesNotMatch(q, /\b(width|height|top|left|margin|padding):/, q);
  for (const n of telas) assert.doesNotMatch(ler(n), /\.animate\(/, n + ' anima fora de movimento.ts');
});
