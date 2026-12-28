// A foto sem o que vai escondido nela: lugar, aparelho, hora, programa, prompt. Só tira os pedaços de texto do arquivo; a imagem sai igual, byte a byte.
// Fica o que muda a cor ou a posição: sem o giro, foto de celular apareceria deitada. O que não se entende é recusado, e não mandado do jeito que está.
const NAO = 'Não consegui tirar os dados escondidos desta imagem (lugar, aparelho). Compartilhe uma captura de tela dela.';
const parar = () => { throw new Error(NAO); };

/** O giro (1 a 8) escrito num bloco Exif, ou 1. */
function giroDe(t) {
  try {
    const le = t.toString('latin1', 0, 2) === 'II', u16 = (p) => (le ? t.readUInt16LE(p) : t.readUInt16BE(p)), u32 = (p) => (le ? t.readUInt32LE(p) : t.readUInt32BE(p)), i = u32(4);
    for (let n = 0, q = u16(i); n < q; n++) if (u16(i + 2 + n * 12) === 0x0112) { const g = u16(i + 10 + n * 12); return g >= 1 && g <= 8 ? g : 1; }
  } catch { /* bloco quebrado: sem giro */ }
  return 1;
}
/** Um Exif só com o giro. */
const soGiro = (g) => Buffer.from([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, g, 0, 0, 0, 0, 0, 0, 0]);
const EXIF = Buffer.from('Exif\0\0', 'latin1');

function jpeg(b) {
  const fica = [], meio = []; let i = 2, giro = 1;
  for (;;) {
    if (b[i] !== 0xff) parar();
    while (b[i + 1] === 0xff) i++; // enchimento permitido
    const m = b[i + 1]; if (m === undefined) parar();
    if (m === 0xd9) break; // o que vem depois do fim (outra foto, vídeo da "foto viva") tem o próprio lugar escrito, e fica de fora
    if (m >= 0xd0 && m <= 0xd7) { i += 2; continue; }
    const fim = i + 2 + b.readUInt16BE(i + 2); if (fim > b.length) parar();
    const dado = b.subarray(i + 4, fim), nome = dado.toString('latin1', 0, 12);
    if (m === 0xe1 && dado.subarray(0, 6).equals(EXIF)) giro = giroDe(dado.subarray(6));
    // Fica: APP0 (JFIF), o perfil de cor, a marca da Adobe que diz como ler as cores, e tudo o que é imagem. JFXX é miniatura.
    if (m === 0xe0 ? nome.startsWith('JFIF\0') : m === 0xe2 ? nome.startsWith('ICC_PROFILE\0') : m === 0xee ? nome.startsWith('Adobe') : !(m >= 0xe1 && m <= 0xef) && m !== 0xfe) (m === 0xe0 ? fica : meio).push(b.subarray(i, fim));
    i = fim;
    if (m === 0xda) { const de = i; while (i < b.length && !(b[i] === 0xff && b[i + 1] !== 0 && !(b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7) && b[i + 1] !== 0xff)) i++; if (i >= b.length) parar(); meio.push(b.subarray(de, i)); }
  }
  const e = giro === 1 ? [] : (() => { const d = Buffer.concat([EXIF, soGiro(giro)]), c = Buffer.from([0xff, 0xe1, 0, 0]); c.writeUInt16BE(d.length + 2, 2); return [c, d]; })();
  return Buffer.concat([Buffer.from([0xff, 0xd8]), ...fica, ...e, ...meio, Buffer.from([0xff, 0xd9])]);
}
const DO_PNG = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'cICP', 'mDCV', 'cLLI', 'sBIT', 'bKGD', 'pHYs', 'hIST', 'sPLT', 'acTL', 'fcTL', 'fdAT']);
function png(b) {
  const l = [b.subarray(0, 8)];
  for (let i = 8; ;) {
    if (i + 12 > b.length) parar();
    const fim = i + 12 + b.readUInt32BE(i), tipo = b.toString('latin1', i + 4, i + 8); if (fim > b.length) parar();
    if (DO_PNG.has(tipo)) l.push(b.subarray(i, fim)); if (tipo === 'IEND') return Buffer.concat(l); i = fim;
  }
}
const DO_WEBP = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);
function webp(b) {
  const l = [], ate = Math.min(b.length, 8 + b.readUInt32LE(4)); let giro = 1, x = null;
  for (let i = 12; i + 8 <= ate;) {
    const tipo = b.toString('latin1', i, i + 4), tam = b.readUInt32LE(i + 4), fim = i + 8 + tam; if (fim > ate) parar();
    if (tipo === 'EXIF') { const d = b.subarray(i + 8, fim); giro = giroDe(d.subarray(0, 6).equals(EXIF) ? d.subarray(6) : d); }
    if (DO_WEBP.has(tipo)) { const p = Buffer.concat([b.subarray(i, fim), Buffer.alloc(tam % 2)]); if (tipo === 'VP8X') x = p; l.push(p); }
    i = fim + (tam % 2);
  }
  if (!l.length) parar();
  if (x) { x[8] &= ~0x0c; if (giro !== 1) { x[8] |= 0x08; const d = soGiro(giro), c = Buffer.alloc(8); c.write('EXIF', 'latin1'); c.writeUInt32LE(d.length, 4); l.push(c, d); } }
  const corpo = Buffer.concat(l), c = Buffer.alloc(12); c.write('RIFF', 'latin1'); c.writeUInt32LE(corpo.length + 4, 4); c.write('WEBP', 8, 'latin1'); return Buffer.concat([c, corpo]);
}
function gif(b) {
  const tabela = (p) => (b[p] & 0x80 ? 3 * 2 ** ((b[p] & 7) + 1) : 0); let i = 13 + tabela(10); const l = [b.subarray(0, i)];
  const blocos = (p) => { while (b[p]) p += b[p] + 1; if (b[p] === undefined) parar(); return p + 1; };
  for (;;) {
    const de = i;
    if (b[i] === 0x3b) return Buffer.concat([...l, b.subarray(i, i + 1)]);
    if (b[i] === 0x2c) { i = blocos(i + 10 + tabela(i + 9) + 1); l.push(b.subarray(de, i)); }
    else if (b[i] === 0x21) { const rotulo = b[i + 1], nome = b.toString('latin1', i + 3, i + 14); i = blocos(i + 2); if (rotulo === 0xf9 || (rotulo === 0xff && /^(NETSCAPE2\.0|ANIMEXTS1\.0)$/.test(nome))) l.push(b.subarray(de, i)); }
    else parar();
  }
}
/** Pelos bytes, e não pelo nome do arquivo. */
export function fotoLimpa(b) {
  const h = b.toString('latin1', 0, 12);
  const f = h.startsWith('\xff\xd8\xff') ? jpeg : h.startsWith('\x89PNG') ? png : h.startsWith('GIF8') ? gif : h.startsWith('RIFF') && h.endsWith('WEBP') ? webp : parar;
  try { return f(b); } catch (e) { throw e.message === NAO ? e : new Error(NAO); }
}
/** Vídeo e som guardam o lugar em outro formato, e aqui só se confere. */
export const temLugar = (b) => ['\xa9xyz', 'com.apple.quicktime.location', 'loci\0\0\0\0'].some((m) => b.includes(m, 0, 'latin1'));
