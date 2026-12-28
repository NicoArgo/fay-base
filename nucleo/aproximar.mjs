// Cartões espalhados chegam perto (dono, 27/12/2026: "às vezes um fica lá numa ponta, outro fica na outra"). Puro: recebe caixas, devolve os lugares novos.
const FOLGA = 24, ENTRE_PROJETOS = 96;
/** Até esta distância os cartões já estão juntos, e o arranjo feito à mão entre eles não se mexe. */
const PERTO = 2 * FOLGA;
export const MODOS = ['juntos', 'projeto', 'data'];

const bate = (a, b, m) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
const contorno = (l) => { const x = Math.min(...l.map((c) => c.x)), y = Math.min(...l.map((c) => c.y)); return { x, y, w: Math.max(...l.map((c) => c.x + c.w)) - x, h: Math.max(...l.map((c) => c.y + c.h)) - y }; };
const andar = (l, dx, dy) => l.map((c) => ({ ...c, x: c.x + dx, y: c.y + dy }));
/** Separa em grupos: quem se liga a alguém do grupo está nele. */
function grupos(l, ligados) {
  const falta = new Set(l), saida = [];
  for (const c of l) {
    if (!falta.delete(c)) continue;
    const g = [c]; for (const a of g) for (const b of falta) if (ligados(a, b)) { falta.delete(b); g.push(b); }
    saida.push(g);
  }
  return saida;
}
/** A maior ilha fica onde está; as outras vêm em linha reta até encostar, da mais próxima à mais distante. Dentro da ilha nada muda. */
function juntar(l) {
  const ilhas = grupos(l, (a, b) => bate(a, b, PERTO)), area = (g) => g.reduce((s, c) => s + c.w * c.h, 0), meio = (g) => { const b = contorno(g); return [b.x + b.w / 2, b.y + b.h / 2]; };
  const maior = ilhas.reduce((a, b) => (area(b) > area(a) ? b : a)), [cx, cy] = meio(maior), postos = [...maior];
  const resto = ilhas.filter((g) => g !== maior).map((g) => { const [x, y] = meio(g); return { g, dx: x - cx, dy: y - cy }; }).sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy));
  for (const { g, dx: x, dy: y } of resto) {
    const [dx, dy] = x || y ? [x, y] : [1, 0], tapados = [];
    // Do centro (t = 0) para fora: em que trechos do caminho algum cartão da ilha bateria em alguém já posto.
    const trecho = (p, d, de, ate) => (d ? [(de - p) / d, (ate - p) / d].sort((a, b) => a - b) : p > de && p < ate ? [-Infinity, Infinity] : null);
    for (const c of g) for (const o of postos) {
      const h = trecho(c.x - x, dx, o.x - c.w - FOLGA, o.x + o.w + FOLGA), v = trecho(c.y - y, dy, o.y - c.h - FOLGA, o.y + o.h + FOLGA); if (!h || !v) continue;
      const a = Math.max(h[0], v[0]), b = Math.min(h[1], v[1]); if (a < b) tapados.push([a, b]);
    }
    let t = 0; for (const [a, b] of tapados.sort((p, q) => p[0] - q[0])) if (a <= t && b > t) t = b;
    postos.push(...andar(g, t * dx - x, t * dy - y));
  }
  return postos;
}
/** Fileiras da esquerda para a direita, mais largas que altas, como a tela. */
function fileiras(blocos, folga) {
  const caixas = blocos.map((l) => ({ l, ...contorno(l) })), larga = Math.max(...caixas.map((b) => b.w), Math.sqrt(1.6 * caixas.reduce((s, b) => s + (b.w + folga) * (b.h + folga), 0)));
  let x = 0, y = 0, alta = 0; const saida = [];
  for (const b of caixas) {
    if (x && x + b.w > larga) { x = 0; y += alta + folga; alta = 0; }
    saida.push(...andar(b.l, x - b.x, y - b.y)); x += b.w + folga; alta = Math.max(alta, b.h);
  }
  return saida;
}
/** O bloco inteiro vai para o vão mais próximo quando cairia em cima de quem não entrou na arrumação. */
function desviar(l, outros) {
  if (!l.some((c) => outros.some((o) => bate(c, o, 0)))) return l;
  const b = contorno(l), xs = [b.x, ...outros.flatMap((o) => [o.x + o.w + FOLGA, o.x - b.w - FOLGA])], ys = [b.y, ...outros.flatMap((o) => [o.y + o.h + FOLGA, o.y - b.h - FOLGA])];
  const perto = xs.flatMap((x) => ys.map((y) => ({ x, y, d: Math.hypot(x - b.x, y - b.y) }))).sort((p, q) => p.d - q.d);
  const v = perto.find((p) => !outros.some((o) => bate({ ...b, x: p.x, y: p.y }, o, FOLGA))); // à direita de todos sempre há
  return andar(l, v.x - b.x, v.y - b.y);
}
/** `l`: os que se arrumam, já com os balões. `outros`: os que ficam parados. Devolve id -> { x, y }.
 *  Por projeto e por data, os mais novos vêm primeiro, e quem tem balão ou seta anda junto: o plano não se desmancha. */
export function aproximar(l, modo, outros = []) {
  if (!MODOS.includes(modo)) throw new Error('Jeito de aproximar desconhecido.');
  let fim;
  if (modo === 'juntos') { fim = juntar(l); if (fim.every((c) => l.some((o) => o.id === c.id && o.x === c.x && o.y === c.y))) return new Map(); }
  else {
    const leva = (a, b) => a.preso === b.id || !!a.liga?.some((x) => x.para === b.id), novo = (g) => Math.max(...g.map((c) => c.criado ?? 0)), porData = (a, b) => novo(b) - novo(a);
    const blocos = grupos(l, (a, b) => leva(a, b) || leva(b, a)).sort(porData).map(juntar);
    if (modo === 'data') fim = fileiras(blocos, FOLGA);
    else {
      const m = new Map(); for (const b of blocos) { const k = b.find((c) => c.projeto)?.projeto.pasta ?? ''; m.set(k, [...(m.get(k) ?? []), b]); }
      fim = fileiras([...m].sort(([a, x], [b, y]) => !a - !b || porData(x.flat(), y.flat())).map(([, bs]) => fileiras(bs, FOLGA)), ENTRE_PROJETOS);
    }
    const de = contorno(l); fim = andar(fim, de.x, de.y);
  }
  return new Map(desviar(fim, outros).map((c) => [c.id, { x: Math.round(c.x), y: Math.round(c.y) }]));
}
