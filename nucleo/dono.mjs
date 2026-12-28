// De quem é esta FAY: como ela o chama, o usuário dele no GitHub e os endereços que são dele. Nada disso vem de fábrica.
//   ~/.config/fay/dono.json       { "nome": "Ana", "github": "ana" }          a janela pergunta na primeira abertura
//   ~/.config/fay/enderecos.json  { "ponto": "https://...", "covil": "https://...", "memorias": "https://github.com/ana/memorias.git" }
import path from 'node:path';
import { PASTA_CONFIG, gravarJson, lerJson } from './caminhos.mjs';

const ARQUIVO = path.join(PASTA_CONFIG, 'dono.json');
/** O nome entra na instrução do Claude e é lido em voz alta: uma linha, só letra, número, espaço, ponto, hífen e apóstrofo. */
export const nomeLimpo = (s) => String(s ?? '').normalize('NFC').replace(/[^\p{L}\p{N} .'-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
const USUARIO = /^[a-z\d](?:[a-z\d-]{0,38})$/i;
export function dono() {
  const d = lerJson(ARQUIVO, {}) ?? {};
  return { nome: nomeLimpo(d.nome), github: USUARIO.test(d.github ?? '') ? d.github : '', respondeu: d.respondeu === true };
}
export function mudarDono({ nome, github }) {
  const d = dono(), g = github === undefined ? d.github : String(github).trim().replace(/^@/, '');
  if (g && !USUARIO.test(g)) throw new Error('Esse não parece um usuário do GitHub.');
  gravarJson(ARQUIVO, { nome: nome === undefined ? d.nome : nomeLimpo(nome), github: g, respondeu: true });
  return dono();
}
/** Só https, sem usuário nem senha dentro. O que não serve conta como não ter. */
export function endereco(qual) {
  const e = lerJson(path.join(PASTA_CONFIG, 'enderecos.json'), {})?.[qual];
  try { const u = new URL(e); return u.protocol === 'https:' && !u.username && !u.password ? String(e).replace(/\/$/, '') : ''; } catch { return ''; }
}
