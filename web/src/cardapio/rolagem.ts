// Prateleira Rolagem: o que o título da tela faz quando o dedo rola a página.
import { anima, cursor, ic, RETA, SAI, type Figura, type Recurso } from './kit.ts'

const V = 5.4, D = 96
const peca = (o: Omit<Recurso, 'prateleira' | 'situacao' | 'onde' | 'fonte' | 'volta'> & Partial<Recurso>): Recurso => ({ prateleira: 'rolagem', situacao: 'opção', onde: [], fonte: 'cabecalhos', volta: V, ...o })

// ---------- a rolagem ----------
/** A mesma curva VAI do cursor, em números: tudo o que depende da posição da página é calculado ponto a ponto e não descola do dedo. */
function suave(x: number) {
  const b = (t: number, p: number, q: number) => 3 * (1 - t) ** 2 * t * p + 3 * (1 - t) * t * t * q + t ** 3
  let a = 0, z = 1
  for (let i = 0; i < 24; i++) { const m = (a + z) / 2; if (b(m, 0.65, 0.35) < x) a = m; else z = m }
  return b(a, 0, 1)
}
const DESCE = [0.85, 1.75], SOBE = [3.5, 4.4], Q = 18
/** Liga um elemento à rolagem: `css` recebe quantos pixels a página já andou. */
const segue = (seletor: string, css: (y: number) => string) => {
  const trecho = ([de, ate]: number[], volta: boolean) => Array.from({ length: Q + 1 }, (_, i): [number, string, string] => [de + ((ate - de) * i) / Q, css(D * (volta ? 1 - suave(i / Q) : suave(i / Q))), RETA])
  return anima(seletor, V, [[0, css(0)], ...trecho(DESCE, false), ...trecho(SOBE, true), [V, css(0)]])
}
const entre = (y: number, a: number, b: number) => Math.min(1, Math.max(0, (y - a) / (b - a)))
const d = (x: number) => Math.round(x * 100) / 100
/** Dispara ao passar da marca, no tempo dele e não no do dedo. */
const dispara = (seletor: string, antes: string, depois: string, em = 1.36, de = 3.95) => anima(seletor, V, [[em, antes, SAI], [em + 0.32, depois], [de, depois, SAI], [de + 0.32, antes]])
const c = cursor(V, [{ s: 0.6, x: 204, y: 156, clica: true, solta: 1.85 }, { s: 0.85, x: 204, y: 156 }, { s: 1.75, x: 204, y: 156 - D }, { s: 3.25, x: 204, y: 156 - D, clica: true, solta: 4.5 }, { s: 3.5, x: 204, y: 156 - D }, { s: 4.4, x: 204, y: 156 }], true)
const DEDO = `<div class="dd">${c.cena}</div>`
const DEDO_CSS = `.dd{position:absolute;left:0;top:0;width:300px;height:200px;z-index:90}${anima('.dd', V, [[0.35, 'opacity:0', SAI], [0.58, 'opacity:1'], [1.9, 'opacity:1', RETA], [2.15, 'opacity:0'], [3, 'opacity:0', SAI], [3.22, 'opacity:1'], [4.55, 'opacity:1', RETA], [4.8, 'opacity:0']])}${c.css}`

// ---------- o aparelho: tela de 216 por 182, com a origem em 42, 9 ----------
const APARELHO = `.ap{position:absolute;left:36px;top:3px;width:228px;height:194px;border:6px solid #17131f;border-radius:calc(var(--forma,1)*26px);background:#fff;overflow:hidden;box-shadow:0 18px 34px -16px #17131f80}.pg{position:absolute;left:0;top:0;width:216px}h3{font-size:25px;line-height:30px;font-weight:800;letter-spacing:-.6px;white-space:nowrap}h4{font-size:14px;line-height:18px;font-weight:700;white-space:nowrap}small{display:block;font-size:12px;line-height:16px;color:#77718a;white-space:nowrap}.fig{display:block;width:100%;height:100%}.barra{position:absolute;left:0;top:0;width:216px;height:38px;z-index:5}.risca{border-bottom:1px solid #17131f1c}`
const aparelho = (dentro: string) => `<div class="ap">${dentro}</div>${DEDO}`

// ---------- figuras sem gradiente com nome ----------
const fig = (fundo: string, dentro: string) => `<svg class="fig" viewBox="0 0 80 64" preserveAspectRatio="xMidYMid slice" style="background:linear-gradient(${fundo})">${dentro}</svg>`
const SERRA = fig('#5a3b8c,#ff8f7a 62%,#ffd9a0', '<circle cx="56" cy="24" r="6" fill="#fff1d0"/><path fill="#6b4a86" d="M0 42 14 26l10 9 14-19 16 20 10-8 16 14v24H0z"/><path fill="#fff" opacity=".8" d="M38 16l5 6-4 2-3-2-3 2zM14 26l4 4-4 1-3-1z"/><path fill="#1d2b52" d="M0 52 16 42l14 8 18-12 18 12 14-7v23H0z"/>')
const PRATO = fig('120deg,#b67a4b,#8a5230', '<circle cx="40" cy="32" r="25" fill="#fff"/><circle cx="40" cy="32" r="18" fill="#d8481c"/><path d="M27 30c6-9 20-9 26 0M27 36c8-8 20-6 26 0M31 42c5-6 14-6 19 0M34 24c6 6 6 12 0 20M46 23c-5 7-4 14 1 20" fill="none" stroke="#ffd277" stroke-width="2.600" stroke-linecap="round"/><path d="M40 32c-7-1-9-6-8-10 6 0 9 4 8 10zM40 32c1-6 6-8 10-7 0 6-4 9-10 7z" fill="#3c9b45"/>')
const PREDIO = fig('#79b8f5,#d9efff', '<path fill="#fff6e6" d="M20 64V24l24-14v54z"/><path fill="#c9b79e" d="M44 10l18 12v42H44z"/><path d="M26 32v28M33 28v32M50 24v36M56 27v33" stroke="#3b5574" stroke-width="3" stroke-dasharray="5 4"/>')
const LINHO = fig('115deg,#f1dfc2,#d3b388', '<path d="M-6 58C16 40 22 18 20-4M14 70C40 48 46 24 42-4M40 70c22-20 28-42 26-74M66 70c12-14 18-30 18-50" fill="none" stroke="#b08d60" stroke-width="5" opacity=".45"/><path d="M4 62C26 42 32 20 30-4M54 70c20-20 24-42 22-74" fill="none" stroke="#fff8ea" stroke-width="5" opacity=".6"/>')
const PRAIA = fig('#38b6e8,#a8ecf2 55%,#ffe3ae 56%,#ffd08a', '<circle cx="18" cy="14" r="7" fill="#fff6d0"/><path d="M0 33c10-4 16 4 26 0s16 4 26 0 16 3 28-1v6H0z" fill="#fff" opacity=".85"/><path d="M56 60V36" stroke="#8a5230" stroke-width="2.500"/><path d="M40 40a16 14 0 0 1 32 0z" fill="#ff4a70"/><path d="M51 40a5 14 0 0 1 10 0z" fill="#fff"/>')
const MATA = fig('#0f6b5c,#7fd0a0', '<path fill="#0c4a44" d="M8 64l12-38 12 38zM28 64l14-48 14 48zM50 64l12-34 12 34z"/><path fill="#1c8a68" d="M-6 64 6 38l12 26zM18 64l12-24 12 24zM42 64l10-22 10 22zM64 64l10-28 12 28z"/>')
const VASO = fig('#ffd3dc,#ffeef0', '<path d="M40 34C38 20 30 14 24 14c0 10 6 18 16 20zM40 34c0-14 6-22 16-24 0 12-6 20-16 24zM40 36c-8-6-16-6-20-2 4 6 12 8 20 2z" fill="#2f9a62"/><path d="M28 36h24l-4 22H32z" fill="#e2603c"/><path d="M26 34h28v6H26z" fill="#f27a55"/>')
const ROSTO = '<svg class="fig" viewBox="0 0 64 64" style="background:linear-gradient(#ffcf8f,#ff8f8a)"><path d="M14 40c-4-22 6-32 18-32s22 10 18 32l2 16H12z" fill="#3a1f2e"/><path d="M25 38h14v12H25z" fill="#d99a78"/><path d="M8 66c1-13 11-18 24-18s23 5 24 18z" fill="#4b3bd0"/><path d="M20 26c0 13 5 19 12 19s12-6 12-19c-7 0-12-3-14-7-2 4-5 6-10 7z" fill="#f2b896"/><circle cx="27" cy="30" r="1.600" fill="#3a1f2e"/><circle cx="37.500" cy="30" r="1.600" fill="#3a1f2e"/><path d="M27.500 36.500c2.500 3 6.500 3 9 0" fill="none" stroke="#b1433f" stroke-width="1.800" stroke-linecap="round"/></svg>'

const NOTICIAS = [[PREDIO, 'Prédio novo no cais', 'Cidade, há 1 h'], [SERRA, 'Neve chega à serra', 'Tempo, há 3 h'], [PRATO, 'Macarrão em 10 min', 'Receita, há 5 h'], [LINHO, 'O linho está de volta', 'Casa, há 6 h'], [PRAIA, 'Praia limpa no verão', 'Viagem, há 8 h']]
const NOTAS = [['Compras da semana', 'Leite, ovos, manjericão'], ['Ideias de viagem', 'Lisboa, Porto, Sintra'], ['Presente da mãe', 'Lenço azul'], ['Livro do mês', 'Parei no capítulo 4'], ['Treino', 'Pernas, 30 minutos'], ['Receita da vó', 'Bolo de fubá']]
const AJUSTES: [Figura, string, string][] = [['raio', 'Bateria', '#23b45b'], ['som', 'Sons', '#ff3f6e'], ['olho', 'Tela', '#1f8bff'], ['cadeado', 'Privacidade', '#6a55e0'], ['sino', 'Avisos', '#ff8a1f'], ['pasta', 'Arquivos', '#11a3a8']]
const VITRINE = [[LINHO, 'Manta de linho', 'R$ 148'], [VASO, 'Vaso de barro', 'R$ 62'], [PRATO, 'Prato fundo', 'R$ 39'], [PRAIA, 'Guarda-sol', 'R$ 210']]

export const ROLAGEM: Recurso[] = [
  peca({ id: 'rolagem-some', nome: 'Título que rola e some', fundo: 'neve', quadro: 0.6,
    resumo: 'O título é parte da página: sobe com ela e desaparece no alto.', serve: 'Leitura corrida, em que se quer a tela inteira para o texto. É o mais simples de fazer.', evite: 'Telas fundas, onde a pessoa precisa saber onde está e voltar sem rolar tudo.',
    cena: aparelho(`<div class="pg"><h3>Notícias de hoje</h3>${NOTICIAS.map(([f, t, s]) => `<div class="li"><b>${f}</b><span><h4>${t}</h4><small>${s}</small></span></div>`).join('')}</div>`),
    css: `${APARELHO}.pg{padding:16px 14px}h3{margin-bottom:9px}.li{display:flex;gap:10px;align-items:center;height:52px}.li+.li{border-top:1px solid #17131f14}.li b{flex:none;width:40px;height:40px;border-radius:var(--r2);overflow:hidden}${segue('.pg', (y) => `transform:translateY(${d(-y)}px)`)}${DEDO_CSS}` }),
  peca({ id: 'rolagem-encaixa', nome: 'Título que encaixa pequeno', fundo: 'brasa', quadro: 2.4,
    resumo: 'O título grande rola embora e, ao passar da borda, um pequeno se encaixa na barra.', serve: 'Listas do dia a dia: notas, conversas, arquivos. Mostra onde se está gastando pouca altura.', evite: 'Trocar o texto no caminho. O pequeno tem que dizer o mesmo que o grande.',
    cena: aparelho(`<div class="pg"><h3>Notas</h3>${NOTAS.map(([t, s]) => `<div class="li"><h4>${t}</h4><small>${s}</small></div>`).join('')}</div><div class="barra"><i class="vd"></i><h4 class="tt">Notas</h4><span class="ed">${ic('editar')}</span></div>`),
    css: `${APARELHO}.pg{padding:36px 16px 0}h3{margin-bottom:6px}.li{padding:7px 0}.li+.li{border-top:1px solid #17131f14}.vd{position:absolute;inset:0;background:#fff;border-bottom:1px solid #17131f1f}.tt{position:absolute;left:0;top:10px;width:100%;text-align:center;font-size:15px}.ed{position:absolute;right:13px;top:10px;color:#e2760a}
${segue('.pg', (y) => `transform:translateY(${d(-y)}px)`)}${dispara('.vd', 'opacity:0', 'opacity:1', 1.18, 3.76)}${dispara('.tt', 'opacity:0;translate:0 11px', 'opacity:1;translate:0 0', 1.27, 3.7)}${DEDO_CSS}` }),
  peca({ id: 'rolagem-encolhe', nome: 'Título que encolhe até virar barra', fundo: 'ceu', quadro: 2.4,
    resumo: 'O mesmo título diminui e anda até o centro, preso ao movimento do dedo.', serve: 'Tela principal de um aplicativo: a pessoa vê que o título da barra é o mesmo de antes.', evite: 'Animar pelo tamanho da letra: o texto treme. Encolha a peça pronta.',
    cena: aparelho(`<div class="pg">${AJUSTES.map(([f, t, k]) => `<div class="li"><b style="background:${k}">${ic(f)}</b><h4>${t}</h4>${ic('direita', 'se')}</div>`).join('')}</div><div class="barra vd"></div><h3 class="tt">Ajustes</h3>`),
    css: `${APARELHO}.pg{padding:88px 14px 0}.li{display:flex;gap:11px;align-items:center;height:42px}.li+.li{border-top:1px solid #17131f14}.li b{flex:none;width:28px;height:28px;border-radius:var(--r1);display:grid;place-items:center;color:#fff}.se{margin-left:auto;color:#b3aec0;width:15px;height:15px}.vd{background:#fff;border-bottom:1px solid #17131f1f}.tt{position:absolute;left:14px;top:46px;z-index:6;font-size:30px;line-height:34px;transform-origin:0 0}
${segue('.pg', (y) => `transform:translateY(${d(-y)}px)`)}${segue('.vd', (y) => `opacity:${d(entre(y, 38, 54))}`)}${segue('.tt', (y) => { const p = entre(y, 0, 58); return `transform:translate(${d(p * 65)}px,${d(-p * 36)}px) scale(${d(1 - p * 0.47)})` })}${DEDO_CSS}` }),
  peca({ id: 'rolagem-fosca', nome: 'Título que some numa barra fosca', fundo: 'uva', quadro: 1.5,
    resumo: 'O título se apaga, e as fotos passam por trás de uma faixa de vidro fosco com os botões.', serve: 'Loja e galeria: a imagem segue até a borda, e buscar e sacola continuam à mão.', evite: 'Texto comprido sobre o vidro, e aparelho fraco: borrar o fundo a cada quadro pesa.',
    cena: aparelho(`<div class="pg"><h3>Novidades</h3><div class="vi">${VITRINE.map(([f, t, p]) => `<div><b>${f}</b><h4>${t}</h4><small>${p}</small></div>`).join('')}</div></div><div class="barra vd"></div><div class="barra bt">${ic('busca')}${ic('bolsa')}</div>`),
    css: `${APARELHO}.pg{padding:42px 13px 0}h3{margin-bottom:9px}.vi{display:grid;grid-template-columns:1fr 1fr;gap:10px 11px}.vi b{display:block;height:74px;border-radius:var(--r2);overflow:hidden;margin-bottom:5px}.vi h4{font-size:12.500px;line-height:16px}.vd{height:42px;background:#ffffff94;backdrop-filter:blur(11px) saturate(1.500)}.bt{display:flex;justify-content:space-between;padding:11px 14px}.bt .ic{width:20px;height:20px}
${segue('.pg', (y) => `transform:translateY(${d(-y)}px)`)}${segue('h3', (y) => `opacity:${d(1 - entre(y, 6, 34))}`)}${segue('.vd', (y) => `opacity:${d(entre(y, 14, 44))}`)}${DEDO_CSS}` }),
  peca({ id: 'rolagem-retrato', nome: 'Retrato que vira miniatura', fundo: 'mata', quadro: 1.32,
    resumo: 'O retrato grande recolhe até caber ao lado do nome, no alto da tela.', serve: 'Perfil, contato, artista: quem é a pessoa continua à vista enquanto se vê o resto.', evite: 'Foto que só enfeita. Se ela não identifica nada, só ocupa a barra.',
    cena: aparelho(`<div class="pg">${[SERRA, PRATO, LINHO, PREDIO, PRAIA, MATA, VASO, morrinho(), PRATO].map((f) => `<b>${f}</b>`).join('')}</div><div class="barra vd"></div><i class="re">${ROSTO}</i><h4 class="no">Marina Torres</h4>`),
    css: `${APARELHO}.pg{padding-top:118px;display:grid;grid-template-columns:repeat(3,1fr);gap:2px}.pg b{height:70px;overflow:hidden}.vd{background:#fff;transform-origin:0 0;border-bottom:1px solid #17131f14}.re{position:absolute;left:72px;top:14px;width:72px;height:72px;border-radius:50%;overflow:hidden;z-index:6;transform-origin:0 0}.no{position:absolute;left:0;top:91px;width:216px;text-align:center;z-index:6;font-size:16px;transform-origin:50% 50%}
${segue('.pg', (y) => `transform:translateY(${d(-y * 0.83)}px)`)}${segue('.vd', (y) => `opacity:${d(entre(y, 60, 94))}`)}${segue('.re', (y) => { const p = entre(y, 0, D * 0.62); return `transform:translate(${d(-p * 33)}px,${d(-p * 8)}px) scale(${d(1 - p * 0.63)})` })}${segue('.no', (y) => { const p = entre(y, 0, D); return `transform:translate(${d(p * 18)}px,${d(-p * 81)}px) scale(${d(1 - p * 0.06)})` })}${DEDO_CSS}` }),
  peca({ id: 'rolagem-paralaxe', nome: 'Paralaxe', situacao: 'recusado', fundo: 'noite', quadro: 1.32,
    resumo: 'A foto do alto anda mais devagar que a folha, que sobe por cima dela.', serve: 'Quase nunca. Talvez na abertura de uma página que se vê uma vez só.', evite: 'O dono da FAY original já recusou: duas velocidades na mesma tela enjoam, pesam no celular e não explicam nada.',
    cena: aparelho(`<div class="ft">${SERRA}</div><div class="pg"><h3>Lago da Serra</h3><small class="no">${ic('estrela', '', true)}4,9 de nota, a 2 h daqui</small>${[['Trilha do nascer do sol', '5 km'], ['Aluguel de canoa', 'R$ 25'], ['Chalé na margem', 'R$ 140'], ['Fogueira à noite', 'grátis']].map(([t, p]) => `<div class="li"><h4>${t}</h4><small>${p}</small></div>`).join('')}</div>`),
    css: `${APARELHO}.ap{border-color:#3b3357}.pg,.ft{color:#17131f}.ft{position:absolute;left:0;top:-8px;width:216px;height:146px}.pg{top:100px;height:260px;padding:13px 14px;border-radius:var(--r3) var(--r3) 0 0;background:#fff;box-shadow:0 -10px 24px -8px #1b123c80}h3{font-size:22px;line-height:26px}.no{display:flex;align-items:center;gap:4px;margin:2px 0 6px}.no .ic{width:13px;height:13px;color:#ff9d2b}.li{display:flex;justify-content:space-between;align-items:center;height:35px;border-top:1px solid #17131f17}
${segue('.pg', (y) => `transform:translateY(${d(-y * 0.93)}px)`)}${segue('.ft', (y) => `transform:translateY(${d(-y * 0.38)}px) scale(${d(1.08 - y * 0.0006)})`)}${DEDO_CSS}` }),
]
function morrinho() { return fig('#dccbff,#9c7cf2', '<circle cx="28" cy="20" r="8" fill="#fff"/><path fill="#46309b" d="M0 46c16-10 28-4 42 2s26 2 38-6v22H0z"/>') }
