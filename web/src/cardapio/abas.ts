// Prateleira Abas: seis jeitos de a barra de baixo mostrar para onde a pessoa foi.
import { anima, cascata, cursor, ENTRA, ic, MOLA, MOLEJO, n, PULO, RETA, SAI, VAI, type Figura, type Recurso } from './kit.ts'

type Passo = [number, string, string?]
type Ida = [segundo: number, aba: number]
const V = 5, IDAS: Ida[] = [[0.8, 1], [2.1, 2], [3.5, 0]]
const peca = (o: Omit<Recurso, 'prateleira' | 'situacao' | 'onde' | 'fonte' | 'volta'> & Partial<Recurso>): Recurso => ({ prateleira: 'abas', situacao: 'opção', onde: [], fonte: 'abas', volta: V, ...o })
const FIG: Figura[] = ['casa', 'busca', 'coracao', 'pessoa'], NOME = ['Início', 'Buscar', 'Curtidas', 'Perfil']
/** O que cada aba faz quando a vez é dela, e quando deixa de ser. */
const liga = (i: number, on: string, off: string, curva = MOLA, d = 0.55, espera = 0) => {
  let era = 0; const p: Passo[] = [[0, i === 0 ? on : off]]
  for (const [t, vai] of IDAS) { if (era === i) p.push([t, on, SAI], [t + 0.22, off]); if (vai === i) p.push([t + espera, off, curva], [t + espera + d, on]); era = vai }
  return p
}
const todas = (sel: (i: number) => string, on: string, off: string, curva = MOLA, d = 0.55, espera = 0) => n(4, (i) => anima(sel(i), V, liga(i, on, off, curva, d, espera)))
/** Um trecho por ida: `f` devolve os passos entre a aba de onde saiu e a de chegada. */
const corre = (f: (de: number, ate: number, t: number) => Passo[]) => { let de = 0; return IDAS.flatMap(([t, ate]) => { const p = f(de, ate, t); de = ate; return p }) }
const dedo = (x: (i: number) => number, y: number) => cursor(V, [{ s: 0.2, x: x(1) + 14, y: 185 }, ...IDAS.flatMap(([t, a], k) => [{ s: t - 0.08, x: x(a), y, clica: true }, { s: t + 0.12, x: x(a), y }, { s: t + 0.5, x: x(a) + 14, y: 185 }, ...(IDAS[k + 1] ? [{ s: IDAS[k + 1][0] - 0.5, x: x(IDAS[k + 1][1]) + 14, y: 185 }] : [])]), { s: 4.8, x: x(1) + 14, y: 185 }], true)
/** A tela por cima da barra: cada aba tem o seu título e a sua figura, que trocam junto. */
const TELA = `<div class="tela">${n(4, (i) => `<div class="pg p${i}"><b>${['Bom dia, Ana', 'O que vamos ouvir?', '128 curtidas', 'Ana Prado'][i]}</b><span>${['3 discos novos esta semana', 'Samba, jazz, trilha de jogo', 'A última foi ontem à noite', 'Ouvindo desde 2019'][i]}</span></div>`)}</div>`
const telaCss = `.tela{position:absolute;left:28px;top:30px;width:244px;height:56px}.pg{position:absolute;inset:0;display:grid;align-content:center;gap:3px}.pg b{font-size:20px;line-height:1.2;font-weight:800;letter-spacing:-.3px}.pg span{color:var(--fraco);font-size:13px}${todas((i) => `.p${i}`, 'opacity:1;translate:0 0', 'opacity:0;translate:0 12px', SAI, 0.4, 0.08)}`
const xs = (i: number) => 60 + i * 60
const BARRA = '.barra{position:absolute;left:24px;top:112px;width:252px;height:60px;border-radius:var(--r3)}.t{position:absolute;top:142px;width:0;height:0;z-index:3}.t .ic{position:absolute;left:-12px;top:-12px;width:24px;height:24px}' + n(4, (i) => `.t${i}{left:${xs(i)}px}`)
const abas = (dentro: (i: number) => string) => n(4, (i) => `<div class="t t${i}">${dentro(i)}</div>`)

// O volume líquido é uma conta: o morro anda com uma mola e o corpo dele vem atrasado, alongando no caminho.
const X2 = (i: number) => 58 + i * 47
const morro = (() => {
  let a = X2(0), va = 0, b = a, vb = 0, meta = a; const p: Passo[] = [], passo = 0.01
  for (let k = 0; k <= V / passo; k++) {
    const t = k * passo; for (const [s, i] of IDAS) if (Math.abs(t - s) < passo / 2) meta = X2(i)
    va += ((meta - a) * 210 - va * 19) * passo; a += va * passo; vb += ((meta - b) * 95 - vb * 13) * passo; b += vb * passo
    const mexe = IDAS.some(([s]) => t >= s - 0.02 && t < s + 1.1)
    if (k % 4 === 0 && mexe) {
      const m = (a + b) / 2, larga = 37 + Math.abs(a - b) * 0.42, alta = Math.max(8, 25 - Math.abs(a - b) * 0.24), e = Math.max(4, m - larga), d = Math.min(248, m + larga), f = (x: number) => Math.round(x * 10) / 10
      p.push([t, `clip-path:path("M${f(e)} 32C${f(e + (a - e) * 0.52)} 32 ${f(a - 21)} ${f(31 - alta)} ${f(a)} ${f(31 - alta)}C${f(a + 21)} ${f(31 - alta)} ${f(a + (d - a) * 0.48)} 32 ${f(d)} 32Z")`, RETA])
    }
  }
  return p
})()

const x3 = (i: number) => 70 + i * 53
const d1 = dedo(xs, 142), d2 = dedo((i) => 24 + X2(i), 142), d3 = dedo((i) => 70 + i * 53, 138), d5 = dedo((i) => [54, 150, 199, 245][i], 142)
// As larguras do rótulo que se abre: a aba da vez toma o que o nome pede, as outras 44, e o dedo mira onde o ícone está na hora do toque.
const AB = [94, 98, 110, 92], FE = 44

export const ABAS: Recurso[] = [
  peca({ id: 'aba-pilula', nome: 'Pílula que desliza', situacao: 'em uso', onde: ['Fay'], peca: 'fay: web/src/movimento.ts, `correrRealce`', fundo: 'noite', quadro: 0.95,
    resumo: 'Um só realce corre até a aba tocada, e se estica no caminho.', serve: 'Mostrar qual aba está ativa. Em tela de todo dia, uns 180 ms e sem balanço.', evite: 'Tirar o ícone do lugar, ou acender dois realces ao mesmo tempo.',
    cena: `${TELA}<div class="barra"></div><i class="pil"></i>${abas((i) => ic(FIG[i]))}${d1.cena}`,
    css: `${telaCss}${BARRA}.barra{background:#262040;box-shadow:0 14px 30px -12px #000a}.pil{position:absolute;top:120px;height:44px;border-radius:var(--rr);background:linear-gradient(100deg,#7b5cff,#2bc4ff);box-shadow:0 6px 24px -2px #5a7dff99}
${anima('.pil', V, [[0, `left:${xs(0) - 29}px;width:58px`], ...corre((a, b, t) => [[t, `left:${xs(a) - 29}px;width:58px`, SAI], [t + 0.17, `left:${Math.min(xs(a), xs(b)) - 26}px;width:${Math.abs(xs(a) - xs(b)) + 52}px`, MOLA], [t + 0.75, `left:${xs(b) - 29}px;width:58px`]])])}${todas((i) => `.t${i} .ic`, 'color:#ffffff;scale:1.08', 'color:#9d95b8;scale:1', MOLA, 0.5, 0.1)}${d1.css}` }),
  peca({ id: 'aba-liquida', nome: 'Volume líquido', fundo: 'uva', quadro: 1.75,
    resumo: 'A barra incha debaixo da aba da vez, e o volume escorre até a próxima.', serve: 'Aplicativo de lazer, com a barra como assinatura da marca.', evite: 'Tela de trabalho: o olho vai para a barra em vez do conteúdo.',
    cena: `${TELA}<div class="barra"></div><div class="morro"></div>${abas((i) => ic(FIG[i]))}${d2.cena}`,
    css: `${telaCss}.tela{top:18px}${BARRA}.barra,.morro{background:linear-gradient(90deg,#7b5cff,#ff4a93)}.barra{box-shadow:0 18px 30px -14px #b44fd0}.morro{position:absolute;left:24px;top:81px;width:252px;height:32px}${n(4, (i) => `.t${i}{left:${24 + X2(i)}px}`)}
${anima('.morro', V, morro)}${todas((i) => `.t${i} .ic`, 'color:#ffffff;translate:0 -18px;scale:1.12', 'color:#ffffffc4;translate:0 0;scale:1', MOLA, 0.7, 0.14)}${d2.css}` }),
  peca({ id: 'aba-bola-no-recorte', nome: 'Bola que salta no recorte', situacao: 'recusado', onde: [], fundo: 'ceu', quadro: 1.75,
    resumo: 'Uma bola pula de aba em aba, e a barra abre um recorte para recebê-la.', serve: 'Só no celular, em aplicativo de pouco uso, onde a troca de aba é um momento.', evite: 'Computador e uso diário: entrou na Suite num dia e saiu no outro. Era o movimento mais longo no gesto mais repetido.',
    cena: `${TELA}<div class="cx"><svg viewBox="0 0 560 64"><path d="M0 0H238C250 0 250 5 253 11C258 24 268 31 280 31S302 24 307 11C310 5 310 0 322 0H560V64H0Z"/></svg></div><div class="bola"><i>${n(4, (i) => `<b class="f f${i}">${ic(FIG[i])}</b>`)}</i></div>${abas((i) => `${ic(FIG[i])}<em>${NOME[i]}</em>`)}${d3.cena}`,
    css: `${telaCss}.tela{top:10px}${BARRA}.cx{position:absolute;left:16px;top:112px;width:268px;height:64px;overflow:hidden;border-radius:var(--r3)}.cx svg{position:absolute;left:0;top:0;width:560px;height:64px;fill:#17131f}.t{top:144px;color:#a79fbd}${n(4, (i) => `.t${i}{left:${x3(i)}px}`)}.t em{position:absolute;left:-40px;width:80px;top:6px;text-align:center;font-style:normal;font-size:12px;font-weight:700;color:#fff}.bola{position:absolute;left:0;top:114px;width:0;height:0;z-index:4}.bola>i{position:absolute;left:-23px;top:-23px;width:46px;height:46px;border-radius:50%;background:linear-gradient(140deg,#2bc4ff,#2f6bff);color:#fff;box-shadow:0 8px 18px -4px #2f6bffaa}.f{position:absolute;inset:0;display:grid;place-items:center}.f .ic{width:22px;height:22px}
${anima('.cx svg', V, [[0, `translate:${x3(0) - 296}px 0`], ...corre((a, b, t) => [[t, `translate:${x3(a) - 296}px 0`, VAI], [t + 0.42, `translate:${x3(b) - 296}px 0`]])])}${anima('.bola', V, [[0, `translate:${x3(0)}px 0`], ...corre((a, b, t) => [[t, `translate:${x3(a)}px 0`, VAI], [t + 0.42, `translate:${x3(b)}px 0`]])])}${anima('.bola>i', V, [[0, 'translate:0 0;scale:1'], ...corre((_a, _b, t) => [[t, 'translate:0 0;scale:1', SAI], [t + 0.2, 'translate:0 -30px;scale:.94 1.06', ENTRA], [t + 0.42, 'translate:0 5px;scale:1.1 .9', MOLEJO], [t + 1, 'translate:0 0;scale:1']])])}${todas((i) => `.f${i}`, 'opacity:1;scale:1', 'opacity:0;scale:.4', MOLA, 0.4, 0.2)}${todas((i) => `.t${i} .ic`, 'opacity:0;scale:.5', 'opacity:1;scale:1', SAI, 0.12)}${todas((i) => `.t${i} em`, 'opacity:1;translate:0 0', 'opacity:0;translate:0 8px', MOLA, 0.45, 0.35)}${d3.css}` }),
  peca({ id: 'aba-icone-enche', nome: 'Ícone que se enche', fundo: 'papel', quadro: 1.6,
    resumo: 'A cor nasce no meio do ícone e o enche, com um risquinho embaixo.', serve: 'Barra discreta, que não pode ganhar peça nova.', evite: 'Ícone fino demais para ser pintado por dentro: a cor some.',
    cena: `${TELA}<div class="barra"></div>${abas((i) => `<b>${ic(FIG[i])}<u>${ic(FIG[i], '', true)}</u></b><s></s>`)}${d1.cena}`,
    css: `${telaCss}${BARRA}.barra{background:#fff;box-shadow:var(--macia)}.t b{position:absolute;left:0;top:-3px;color:#8d8798}.t .ic{width:28px;height:28px;left:-14px;top:-14px}.t u{position:absolute;left:-18px;top:-18px;width:36px;height:36px;color:var(--coral)}.t u .ic{left:4px;top:4px}.t s{position:absolute;left:-10px;top:17px;width:20px;height:4px;border-radius:var(--rr);background:linear-gradient(90deg,#ff6448,#ff9d2b)}
${todas((i) => `.t${i} u`, 'clip-path:circle(24px at 50% 50%)', 'clip-path:circle(0px at 50% 50%)', SAI, 0.5, 0.04)}${todas((i) => `.t${i} s`, 'opacity:1;scale:1 1', 'opacity:0;scale:0 1', MOLA, 0.5, 0.12)}${n(4, (i) => anima(`.t${i} b`, V, [[0, 'scale:1;translate:0 0'], ...corre((_a, b, t) => b === i ? [[t, 'scale:1;translate:0 0', SAI], [t + 0.12, 'scale:.78;translate:0 2px', MOLEJO], [t + 0.85, 'scale:1;translate:0 0']] : [])]))}${d1.css}` }),
  peca({ id: 'aba-rotulo-abre', nome: 'Rótulo que se abre', fundo: 'mata', quadro: 1.7,
    resumo: 'A aba da vez se alarga e mostra o nome. As outras cedem espaço.', serve: 'Quatro ou cinco abas no celular, sem lugar para todos os nomes.', evite: 'Ícone que ninguém reconhece: antes do toque, o nome está escondido.',
    cena: `${TELA}<div class="barra">${n(4, (i) => `<div class="a a${i}">${ic(FIG[i])}<em>${NOME[i]}</em></div>`)}</div>${d5.cena}`,
    css: `${telaCss}${BARRA}.barra{display:flex;align-items:center;justify-content:space-between;padding:0 8px;background:#fff;box-shadow:var(--macia)}.a{position:relative;height:44px;border-radius:var(--rr);overflow:hidden;flex:none}.a .ic{position:absolute;left:11px;top:11px;width:22px;height:22px}.a em{position:absolute;left:40px;top:0;line-height:44px;font-style:normal;font-weight:700;font-size:13px;white-space:nowrap}
${n(4, (i) => anima(`.a${i}`, V, liga(i, `width:${AB[i]}px;background:#0f7d5b;color:#ffffff`, `width:${FE}px;background:#0f7d5b00;color:#7c8a85`, SAI, 0.22)))}${todas((i) => `.a${i} em`, 'opacity:1;translate:0 0', 'opacity:0;translate:-14px 0', MOLA, 0.5, 0.08)}${n(4, (i) => anima(`.a${i} .ic`, V, [[0, 'rotate:0deg;scale:1'], ...corre((_a, b, t) => b === i ? [[t, 'rotate:0deg;scale:1', SAI], [t + 0.12, 'rotate:-14deg;scale:.85', MOLEJO], [t + 0.8, 'rotate:0deg;scale:1']] : [])]))}${d5.css}` }),
  peca({ id: 'aba-bolhas', nome: 'Bolhas que sobem', fundo: 'noite', quadro: 1.3,
    resumo: 'O ícone tocado se ergue aceso, e solta bolhas que estouram no alto.', serve: 'Aplicativo infantil, jogo, tela de comemoração.', evite: 'Barra tocada o dia todo: a graça acaba na terceira vez.',
    cena: `${TELA}<div class="barra"></div>${IDAS.map(([, a], k) => `<div class="bs" style="left:${xs(a)}px">${n(7, (i) => `<i class="o${k}${i}" style="left:${[-14, 9, -3, 17, -20, 4, 12][i]}px;width:${[13, 9, 16, 7, 8, 6, 11][i]}px;height:${[13, 9, 16, 7, 8, 6, 11][i]}px"></i>`)}</div>`).join('')}${abas((i) => `<u></u>${ic(FIG[i])}<s></s>`)}${d1.cena}`,
    css: `${telaCss}.tela{top:14px}${BARRA}.barra{background:#1d2742;box-shadow:inset 0 0 0 1px #ffffff14,0 14px 30px -12px #000a}.t u{position:absolute;left:-26px;top:-26px;width:52px;height:52px;border-radius:50%;background:radial-gradient(#35e0ff88,#35e0ff00 68%)}.t s{position:absolute;left:-3px;top:17px;width:6px;height:6px;border-radius:50%;background:#58e6ff}.bs{position:absolute;top:122px;width:0;height:0}.bs i{position:absolute;border-radius:50%;border:1.500px solid #8ff0ff;background:radial-gradient(circle at 32% 28%,#fff 0 12%,#58e6ff44 24%,#58e6ff18)}
${todas((i) => `.t${i} .ic`, 'color:#a5f3ff;translate:0 -5px;scale:1.15', 'color:#8f9ab8;translate:0 0;scale:1', MOLEJO, 0.8, 0.05)}${todas((i) => `.t${i} u`, 'opacity:1;scale:1', 'opacity:0;scale:.3', SAI, 0.5)}${todas((i) => `.t${i} s`, 'opacity:1;scale:1', 'opacity:0;scale:0', MOLA, 0.5, 0.1)}${IDAS.map(([t], k) => cascata(7, (i) => `.o${k}${i}`, V, [[0, 'opacity:0;transform:translate(0,14px) scale(.2)', PULO], [t + 0.05, 'opacity:0;transform:translate(0,14px) scale(.2)', SAI], [t + 0.35, 'opacity:1;transform:translate(3px,-8px) scale(1)', RETA], [t + 0.75, 'opacity:1;transform:translate(-3px,-26px) scale(1.05)', SAI], [t + 0.95, 'opacity:0;transform:translate(-3px,-30px) scale(1.7)']], 0.045)).join('')}${d1.css}` }),
]
