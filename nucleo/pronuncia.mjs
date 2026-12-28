// Como se fala a palavra de fora, na voz leve. Ela lê pelo português e o reconhecedor não entendia "feedback" nem "desktop"; a palavra é
// trocada pela grafia que soa como o brasileiro fala ("fídibéqui", "désquitópi") logo antes da voz, e o texto na tela não muda (pedido
// do dono, 23/12/2026: "naturalidade e brasilidade na fala"). Só entra a grafia que tools/medir-pronuncia.py mostrou melhorar: de 61
// candidatas, estas; 13 das outras pioraram ou não mudaram nada ("hub", "commit", "push", "bug"). A Dora fica de fora: já lê a palavra
// crua (42 de 61 entendidas, contra 20 da leve), e a grafia nova piorou "push", "bug" e "electron" nela. A original não foi medida.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PASTA_CONFIG, lerJson } from './caminhos.mjs';

const DE_FABRICA = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'pronuncia.json'), 'utf8'));
/** As do dono ficam em ~/.config/fay/pronuncia.json, no mesmo formato, e valem sobre as de fábrica. Grafia vazia devolve a palavra à leitura normal. */
export function tabela() {
  const dele = lerJson(path.join(PASTA_CONFIG, 'pronuncia.json'), {}), t = { ...DE_FABRICA };
  if (dele && typeof dele === 'object' && !Array.isArray(dele)) for (const [p, f] of Object.entries(dele)) { if (typeof f !== 'string') continue; if (f.trim()) t[p.toLowerCase()] = f.trim().slice(0, 60); else delete t[p.toLowerCase()]; }
  return t;
}
const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Só a palavra inteira: "site" muda, "visite" e "sites.google" não. A maiúscula do começo da frase fica. */
export function comoSeFala(texto, t = tabela()) {
  const palavras = Object.keys(t).sort((a, b) => b.length - a.length);
  if (!texto || !palavras.length) return texto;
  return String(texto).replace(new RegExp(`(?<![\\p{L}\\p{N}_./@-])(${palavras.map(escapar).join('|')})(?![\\p{L}\\p{N}_]|[./@-][\\p{L}\\p{N}])`, 'giu'), (p) => { const f = t[p.toLowerCase()]; return p[0] !== p[0].toLowerCase() ? f[0].toUpperCase() + f.slice(1) : f; });
}
