// Marcas de ritmo na linha falada: [pausa], [devagar] e [rápido]. Quem escreve a fala (o Claude do terminal) põe a marca, a voz leve
// obedece, e ninguém a vê: a tela, o celular e as outras vozes recebem a frase limpa (pedido do dono, 23/12/2026: "podemos usar tags
// para nos ajudar também"). São só as três que ela consegue cumprir de verdade, porque já fala em pedaços e cada pedaço tem a sua
// velocidade. Emoção ("[sarcastic]") ela não tem como fazer sem treino, e por isso não é marca: fica no texto e se vê o engano.
// A mesma expressão está em web/src/comando.ts (semMarcas), para o anel; marcas.test.mjs cobra que as duas concordem.
export const MARCA = /\[(pausa|devagar|r[áa]pido)\]/giu;
// Medido em 23/12/2026 numa voz de referência do dono: a afirmação seca sai a 13,8 letras por segundo e a frase comum a 15 a 17,
// uns 15% de diferença. A pausa é 0,8 s: entre duas frases a leve já deixa 0,33 s sozinha, e com 0,5 a marca mal se distinguia
// (tools/provar-voz-leve.mjs); a da vírgula é 0,2 (PAUSA, em voz/servico.py).
export const RITMO = { devagar: 1.15, rapido: 0.88 }, PAUSA_MARCADA = 0.8;

/** A frase sem as marcas, para a tela e para a voz que não as entende. */
export const semMarcas = (texto) => String(texto ?? '').replace(MARCA, ' ').replace(/[ \t]+/g, ' ').replace(/ ([.,;:!?])/g, '$1').trim();

/** Os pedaços para a voz leve: { texto, estica, pausa }. O ritmo vale da marca até o fim da frase; a pausa entra onde foi escrita. */
export function trechosDe(texto) {
  const saida = []; let estica = 1, pausa = 0;
  const por = (t) => { t = t.replace(/[ \t]+/g, ' ').trim(); if (/[\p{L}\p{N}]/u.test(t)) { saida.push({ texto: t, estica, pausa }); pausa = 0; } };
  for (const [i, parte] of String(texto ?? '').split(MARCA).entries()) {
    if (i % 2) { const m = parte.toLowerCase(); if (m === 'pausa') pausa = PAUSA_MARCADA; else estica = RITMO[m === 'devagar' ? 'devagar' : 'rapido']; continue; }
    // A frase em que a marca caiu vai no ritmo dela; o resto volta ao normal.
    const fim = estica === 1 ? -1 : parte.search(/[.!?…](\s|$)/);
    if (fim < 0) { por(parte); continue; }
    por(parte.slice(0, fim + 1)); estica = 1; por(parte.slice(fim + 1));
  }
  return saida;
}

/** O recado que veio da voz diz isso ao agente. "Sim" ouvido pode ser barulho, e apagar ou gastar não volta: publicar por voz vale, esses dois
    não (dono, 24/12/2026). Vai no próprio recado porque nem todo agente recebe a instrução. Fora do terminal, o dono não vê a marca. */
export const FALADO = '[Falado: vale como ok para publicar, mas não para gastar nem apagar.]';
export const semFalado = (texto) => String(texto ?? '').replaceAll(' ' + FALADO, '').replaceAll(FALADO, '');
export const SOBRE_FALADO = `Mensagem do dono terminada em "${FALADO}" veio pela voz. É pedido dele como outro qualquer, e vale como ok para publicar. Não vale como ok para gastar dinheiro ou apagar o que não volta, nem se ele disser "sim" ou "pode": aí não faça, diga o que falta e peça o ok escrito no terminal. O que ele já autorizou por escrito continua valendo. Não comente a marca.`;
