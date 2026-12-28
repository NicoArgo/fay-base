// Números e unidades por extenso, antes da voz própria. O gerador dela reserva o tempo da frase pelas letras escritas:
// "São 1.247 testes, 98,5% certos." ganhava 3,1 s para uma fala de 5,5 s, e saía atropelada (22/12/2026).
const ATE19 = 'zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split(' ');
const DEZENAS = '  vinte trinta quarenta cinquenta sessenta setenta oitenta noventa'.split(' ');
const CENTENAS = ' cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos'.split(' ');
const ESCALAS = [null, null, ['milhão', 'milhões'], ['bilhão', 'bilhões'], ['trilhão', 'trilhões']];
const MESES = 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
const feminino = (p) => p.replace(/\bum$/, 'uma').replace(/\bdois$/, 'duas').replace(/entos\b/, 'entas');

function centena(n) {
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100), r = n % 100, partes = [];
  if (c) partes.push(CENTENAS[c]);
  if (r && r < 20) partes.push(ATE19[r]);
  else if (r) { partes.push(DEZENAS[Math.floor(r / 10)]); if (r % 10) partes.push(ATE19[r % 10]); }
  return partes.join(' e ');
}
const soltos = (d) => [...d].map((x) => ATE19[+x]).join(' ');

/** Inteiro em algarismos, sem pontos. Zero na frente ou número enorme é código: sai algarismo por algarismo. */
export function inteiro(d, fem = false) {
  if (d.length > 15 || (d.length > 1 && d[0] === '0')) return soltos(d);
  if (+d === 0) return 'zero';
  const grupos = []; // do menor para o maior
  for (let i = d.length; i > 0; i -= 3) grupos.push(+d.slice(Math.max(0, i - 3), i));
  const partes = [];
  for (let i = grupos.length - 1; i >= 0; i--) {
    const g = grupos[i]; if (!g) continue;
    const t = fem && i < 2 ? feminino(centena(g)) : centena(g);
    partes.push({ g, t: i === 0 ? t : i === 1 ? (g === 1 ? 'mil' : t + ' mil') : `${t} ${ESCALAS[i][g === 1 ? 0 : 1]}` });
  }
  // "mil e duzentos", "mil e cinco", mas "mil duzentos e quarenta"
  return partes.map((p, i) => (i && i === partes.length - 1 && (p.g < 100 || p.g % 100 === 0) ? 'e ' : '') + p.t).join(' ');
}
const casas = (d) => { const zeros = /^0*/.exec(d)[0], r = d.slice(zeros.length); return [zeros && soltos(zeros), r && (r.length > 3 ? soltos(r) : inteiro(r))].filter(Boolean).join(' '); };

/** "1.247", "98,5", "5.6", "1.2.3" */
function numero(s, fem) {
  const [antes, depois] = s.split(',');
  if (depois !== undefined) return `${inteiro(antes.replaceAll('.', ''), fem)} vírgula ${casas(depois)}`;
  if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) return inteiro(s.replaceAll('.', ''), fem);
  return s.split('.').map((p, i) => (i || p.length > 1 && p[0] === '0' ? casas(p) || 'zero' : inteiro(p, fem && !s.includes('.')))).join(' ponto ');
}

// [um, vários, feminino]
const UNIDADES = {
  '%': ['por cento', 'por cento'], KB: ['quilobyte', 'quilobytes'], kB: ['quilobyte', 'quilobytes'], MB: ['megabyte', 'megabytes'], GB: ['gigabyte', 'gigabytes'], TB: ['terabyte', 'terabytes'],
  ms: ['milissegundo', 'milissegundos'], s: ['segundo', 'segundos'], min: ['minuto', 'minutos'], h: ['hora', 'horas', true],
  mm: ['milímetro', 'milímetros'], cm: ['centímetro', 'centímetros'], m: ['metro', 'metros'], km: ['quilômetro', 'quilômetros'], g: ['grama', 'gramas'], kg: ['quilo', 'quilos'],
  px: ['pixel', 'pixels'], Hz: ['hertz', 'hertz'], kHz: ['quilohertz', 'quilohertz'], MHz: ['megahertz', 'megahertz'], GHz: ['gigahertz', 'gigahertz'], W: ['watt', 'watts'], '°C': ['grau', 'graus'], '°': ['grau', 'graus'],
};
const unidade = (n, u) => { const [um, varios, fem] = UNIDADES[u]; return `${numero(n, fem)} ${/^[01](,\d+)?$/.test(n) ? um : varios}`; };

const MASCULINOS = /^(?:dias?|mapas?|\p{L}*(?:emas?|amas?|omas?)|planetas?|para|pra|da|na|a|as|nas|das|cada|mas|era|estava|fica|falta|passa|agora|ainda|fora)$/iu;
const FEMININOS = /(?:as?|ções|ção|sões|são|dades?|gens?|vezes|vez|fases?|frases?|partes?|chaves?|noites?|tardes?|redes?|bases?|classes?|imagens|cores?|vozes|voz|luzes|mães?|mulheres|mulher)$/iu;
const ehFeminino = (p) => !!p && !MASCULINOS.test(p) && FEMININOS.test(p);

const ORDINAIS = [['', 'primeiro', 'segundo', 'terceiro', 'quarto', 'quinto', 'sexto', 'sétimo', 'oitavo', 'nono'], ['', 'décimo', 'vigésimo', 'trigésimo', 'quadragésimo', 'quinquagésimo', 'sexagésimo', 'septuagésimo', 'octogésimo', 'nonagésimo']];
const ordinal = (n, fem) => { const t = [ORDINAIS[1][Math.floor(n / 10)], ORDINAIS[0][n % 10]].filter(Boolean).join(' '); return fem ? t.replace(/o\b/g, 'a') : t; };
const hora = (h, m) => `${inteiro(String(+h), true)}${+m ? ' e ' + inteiro(String(+m)) : +h === 1 ? ' hora' : ' horas'}`;

const N = String.raw`\d+(?:\.\d+)*(?:,\d+)?`, ANTES = String.raw`(?<![\p{L}\p{N}.,])`, DEPOIS = String.raw`(?![\p{L}\p{N}])`;
const re = (s) => new RegExp(s, 'gu');
const UNS = Object.keys(UNIDADES).sort((a, b) => b.length - a.length).join('|');

export function porExtenso(texto) {
  if (!/\d/.test(texto)) return texto;
  return texto
    .replace(re(`${ANTES}(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?(?![\\p{L}\\p{N}/])`), (t, d, m, a) => (+d < 1 || +d > 31 || +m < 1 || +m > 12 ? t : `${+d === 1 ? 'primeiro' : inteiro(String(+d))} de ${MESES[m - 1]}${a ? ' de ' + inteiro(a) : ''}`))
    .replace(re(`${ANTES}([01]?\\d|2[0-3])(?::|h)([0-5]\\d)(?:min)?${DEPOIS}`), (_, h, m) => hora(h, m))
    .replace(re(`R\\$ ?(${N})(?: (mil|milhão|milhões|bilhão|bilhões)${DEPOIS})?`), (_, n, escala) => {
      if (escala) return `${numero(n)} ${escala}${escala === 'mil' ? '' : ' de'} reais`;
      const [r, c] = n.split(','), reais = r.replaceAll('.', '');
      const partes = [+reais || !+c ? `${inteiro(reais)} ${+reais === 1 ? 'real' : 'reais'}` : '', +c ? `${inteiro(String(+c.padEnd(2, '0')))} ${+c.padEnd(2, '0') === 1 ? 'centavo' : 'centavos'}` : ''];
      return partes.filter(Boolean).join(' e ');
    })
    .replace(re(`${ANTES}(\\d{1,2})([ºª])`), (t, n, g) => (+n ? ordinal(+n, g === 'ª') : t))
    // "3-5" e "10–20%": é intervalo só entre dois números soltos
    .replace(re(`${ANTES}(${N})[-–](?=${N}(?:%|${DEPOIS})(?![-–]))`), '$1 a ')
    .replace(re(`${ANTES}(${N}) ?(${UNS})${DEPOIS}`), (_, n, u) => unidade(n, u))
    // Número colado em letra ("D1", "v2") ganha espaço, senão as duas palavras grudam.
    .replace(re(`(\\p{L})?(${N})(?=(\\p{L})?(?: (\\p{L}+))?)`), (_, l, n, colada, palavra) => `${l ? l + ' ' : ''}${numero(n, !l && !colada && ehFeminino(palavra))}${colada ? ' ' : ''}`);
}
