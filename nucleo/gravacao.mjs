// Gravação de tela: o Claude não assiste a vídeo, então vira quadros-chave mais a fala, com a hora de cada um.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PASTA_CONFIG } from './caminhos.mjs';

export const PASTA_GRAVACOES = path.join(PASTA_CONFIG, 'gravacoes');
const MAX_QUADROS = 30;
const DIA = 86400000;

export const hora = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Reduz a no máximo `n`, espalhados, sempre com o primeiro e o último. */
export const espalhar = (l, n = MAX_QUADROS) => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.round((i * (l.length - 1)) / (n - 1))]));

/** Fala e quadros numa linha do tempo só. */
export function roteiro(quadros, partes, observacao = '') {
  const itens = [...quadros.map((q) => ({ t: q.t, l: `[${hora(q.t)}] tela: ${q.arquivo}` })), ...partes.map((p) => ({ t: p.de, l: `[${hora(p.de)}] fala: ${p.texto}` }))].sort((a, b) => a.t - b.t);
  return '# Gravação de tela\n\nOs quadros estão nesta pasta. A fala foi transcrita e pode ter erro de palavra.\n' + (observacao ? `\nObservação do dono: ${observacao}\n` : '') + '\n' + itens.map((i) => i.l).join('\n') + '\n';
}

export const pastaDe = (id) => { if (!/^[\w-]{8,60}$/.test(id || '')) throw new Error('Gravação desconhecida.'); return path.join(PASTA_GRAVACOES, id); };
export function nova() {
  const id = new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-') + '-' + randomUUID().slice(0, 6);
  mkdirSync(pastaDe(id), { recursive: true, mode: 0o700 });
  return { id };
}
export async function processar(id, voz) {
  const pasta = pastaDe(id), video = path.join(pasta, 'video.webm');
  if (!existsSync(video)) throw new Error('A gravação saiu vazia.');
  // 0,002 e não o 0,3 de filme: trocar de terminal num tema escuro muda pouco a imagem (com 0,015 passou batido).
  // Um quadro quando a tela muda (no máximo um por segundo) e, parada, um a cada 8 s.
  const filtro = "select='isnan(prev_selected_t)+gte(t-prev_selected_t,8)+gt(scene,0.002)*gte(t-prev_selected_t,1)',scale='min(1600,iw)':-2,showinfo";
  const registro = await new Promise((ok, nao) => execFile('ffmpeg', ['-nostdin', '-hide_banner', '-i', video, '-an', '-vf', filtro, '-fps_mode', 'vfr', '-q:v', '4', path.join(pasta, 'q%04d.jpg')], { timeout: 300000, maxBuffer: 64e6 },
    (e, _s, err) => (e ? nao(new Error('Não consegui ler a gravação.')) : ok(err))));
  const tempos = [...registro.matchAll(/ pts_time:\s*([\d.]+)/g)].map((m) => +m[1]);
  const todos = readdirSync(pasta).filter((n) => /^q\d+\.jpg$/.test(n)).sort().map((arquivo, i) => ({ arquivo, t: tempos[i] ?? 0 }));
  if (!todos.length) throw new Error('A gravação não tem imagem.');
  const quadros = espalhar(todos);
  for (const q of todos) if (!quadros.includes(q)) rmSync(path.join(pasta, q.arquivo));
  let partes = [], semFala = '';
  try { partes = (await voz.pedir('transcrever', { arquivo: video, nomes: '' }, 600000)).partes ?? []; } catch (e) { semFala = e.message; }
  return { id, quadros, partes, semFala };
}
/** O que o dono tirou some do disco, junto com o vídeo inteiro: podia ter senha. */
export function concluir(id, { quadros, partes, observacao }) {
  const pasta = pastaDe(id), ficam = new Set(quadros.map((q) => q.arquivo));
  for (const n of readdirSync(pasta)) if (!ficam.has(n)) rmSync(path.join(pasta, n));
  writeFileSync(path.join(pasta, 'roteiro.md'), roteiro(quadros.filter((q) => /^q\d+\.jpg$/.test(q.arquivo)), partes, observacao), { mode: 0o600 });
  return `[Gravação de tela da FAY] Gravei a tela. Leia ${path.join(pasta, 'roteiro.md')} e abra os quadros citados nele.${observacao ? ' ' + observacao : ''}`;
}
export const descartar = (id) => rmSync(pastaDe(id), { recursive: true, force: true });
/** Enviadas ficam 30 dias; as abandonadas no meio, 2. */
export function faxina(agora = Date.now()) {
  let nomes = []; try { nomes = readdirSync(PASTA_GRAVACOES); } catch { return; }
  for (const n of nomes) {
    const p = path.join(PASTA_GRAVACOES, n);
    const prazo = existsSync(path.join(p, 'roteiro.md')) ? 30 * DIA : 2 * DIA;
    if (agora - statSync(p).mtimeMs > prazo) rmSync(p, { recursive: true, force: true });
  }
}
