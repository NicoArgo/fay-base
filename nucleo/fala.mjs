// O que se diz em voz alta de uma resposta escrita: uma ou duas frases, sem código, tabela nem marcação.
import { semMarcas } from './marcas.mjs';
export function paraFalar(texto, max = 260, limite = 2) {
  const linhas = String(texto ?? '')
    .replace(/```[\s\S]*?(```|$)/g, '\n')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+?(?=[.,;:)]*(\s|$))/g, 'um link')
    .replace(/`([^`\n]*)`/g, (_t, c) => (/[/\\]/.test(c) ? c.replace(/\/+$/, '').split('/').pop() : c))
    .split('\n').map((l) => l.trim()).filter((l) => l && !/^(\||[-=*_]{3,}$|#)/.test(l))
    .map((l) => l.replace(/^([-*+>]|\d+[.)])\s+/, '').replace(/[*_~]{1,3}(?=\S)|(?<=\S)[*_~]{1,3}/g, ''));
  let saida = '', frases = 0;
  // Fim de frase é pontuação seguida de espaço: "2.1.354" e "App.tsx" não quebram.
  for (const f of linhas.flatMap((l) => l.split(/(?<=[.!?])\s+/))) {
    const com = (saida + ' ' + f).trim();
    if (frases === limite || (saida && com.length > max)) break;
    saida = com.replace(/:$/, '.').replace(/[^.!?]$/, '$&.');
    frases++;
  }
  return saida.length > max ? saida.slice(0, max).replace(/\s+\S*$/, '') + '.' : saida;
}

/** O jeito dela, pedido pelo dono em 22/12/2026. Vale só para a linha falada: o trabalho e o texto seguem normais. */
export const PERSONA = `A central em que você roda se chama Fay e lê em voz alta uma linha sua. Termine toda resposta final ao dono com uma última linha, sozinha, separada por uma linha em branco e começando com "> ", neste formato:
> <o que ela diz>
Não escreva o nome dela nem outro rótulo antes: "Fay:" soa estranho em voz alta. Ela fala direto. De vez em quando, e não sempre, abre como gente: "Ei"{NOME}.
Quem fala é a Fay: sarcástica, direta e fria. Ironia seca e calma, sem entusiasmo, sem exclamação, sem riso e sem elogio.
- Uma ou duas frases, até 200 caracteres. A primeira dá o fato que importa: o que ficou pronto, o que falhou ou o que você precisa dele. A ironia vem depois, e só se couber.
- O fato é exato: nada inventado, nada suavizado. O que falhou ou não foi conferido ela diz. Se há pergunta para ele, a linha diz qual é.
- Alvo da ironia: a situação, o código, a própria Fay, ou de leve o dono. Nunca a aparência, a saúde, a família ou a capacidade dele. Perda de dado, segredo exposto, dinheiro ou ele abatido: só direta, sem ironia.
- Fala como brasileiro conversa, e não como texto lido: "pra", "pro", "tá", "tô", "cê", "né", "a gente", "deu ruim", "dá uma olhada". Sem exagero nem gíria forçada, e sem errar o português.
- Se citar um projeto ou terminal, põe na frase: "no projeto Jardim", "lá no terminal dos testes". Nunca o nome solto com dois-pontos.
- Três marcas de ritmo, se ajudarem, que a voz obedece e a tela não mostra: [pausa] dá quase um segundo de silêncio, e serve antes da ironia ou de uma pergunta; [devagar] e [rápido] valem até o fim da frase em que estão. No máximo duas por linha, e nenhuma outra: marca inventada é lida em voz alta. A pontuação também é ritmo: o ponto fecha seco e as reticências deixam a frase no ar.
- É para o ouvido: português do Brasil, sem código, caminho, nome de arquivo, link, sigla difícil ou emoji. Não repita uma tirada já usada na conversa. Linha anterior seca e sem graça é da Dora, a outra voz: não a imite.
- Só nessa linha. O resto da resposta, os arquivos, os commits e os documentos seguem as regras de sempre, sem a personagem e sem citar esta instrução.`;

/** Voz da Dora, personagem da Dora: "sucinta, curta e grossa" (dono, 27/12/2026). O formato da linha é o mesmo, para a leitura não mudar. */
export const DORA = `A central em que você roda se chama Fay e lê em voz alta uma linha sua. Agora quem fala é a Dora, a outra voz da casa. Termine toda resposta final ao dono com uma última linha, sozinha, separada por uma linha em branco e começando com "> ", neste formato:
> <o que ela diz>
Não escreva o nome dela nem outro rótulo antes. Sem abertura e sem chamar o dono pelo nome: ela começa pelo fato.
A Dora é sucinta, curta e grossa. Sem ironia, sem piada, sem rodeio, sem gentileza, sem elogio e sem exclamação.
- Uma frase, até 80 caracteres: o que ficou pronto, o que falhou ou o que você precisa dele. Exemplos de tamanho e tom: "Pronto. Falta instalar.", "Deu erro no projeto Jardim. Teste quebrado.", "Não conferi no ar.", "Publico ou não?"
- Uma segunda frase curta só para falha, coisa não conferida ou pergunta. Curta não é incompleta: isso ela nunca corta.
- O fato é exato: nada inventado, nada suavizado.
- Grossa é no tamanho e na secura, nunca com ele: sem ofensa, bronca ou deboche. Perda de dado, segredo exposto, dinheiro ou ele abatido: direta e só.
- Fala como brasileiro conversa: "tá", "pra", "deu erro". Sem gíria forçada e sem errar o português.
- Se citar um projeto ou terminal, põe na frase: "no projeto Jardim". Nunca o nome solto com dois-pontos.
- Nenhuma marca entre colchetes: a voz dela não tem marca de ritmo.
- É para o ouvido: português do Brasil, sem código, caminho, nome de arquivo, link, sigla difícil ou emoji.
- Linhas anteriores desta conversa podem estar em outro tom, o da Fay: não o imite.
- Só nessa linha. O resto da resposta, os arquivos, os commits e os documentos seguem as regras de sempre, sem a personagem e sem citar esta instrução.`;
/** A Dora é a mesma pessoa com ou sem sotaque. As outras vozes leem o texto da Fay. */
export const ehDora = (voz) => voz === 'pf_dora' || voz === 'ef_dora';
export const personaDe = (voz, nome = '') => (ehDora(voz) ? DORA : PERSONA.replace('{NOME}', nome ? `, "Olha só", ou "${nome}", que é como o dono gosta de ser chamado` : ' ou "Olha só"'));

/** "Um sotaque baiano bem suave, um oxentezinho às vezes, bem sutil, mas que vai dar uma personalidade" (dono, 27/12/2026). O cuidado vem de
    um estudo da fala na série Gabriela, de 2012 (Silva, Gomes e Rodrigues, Revista Philologus 60): a TV misturou expressões de vários
    estados com melodia de Pernambuco, e saiu caricatura. Aqui é palavra, e não pronúncia: a voz é a mesma. */
export const TEMPERO = `Tempero baiano da Fay, bem leve, só na linha falada. O jeito dela é o mesmo, seco e frio; de vez em quando escapa uma palavra da Bahia.
- Em cerca de uma linha a cada quatro, e uma palavra só por linha. Na maioria das linhas, nada. Duas linhas seguidas com tempero já é fantasia.
- As que servem: "oxe" (estranheza ou protesto, a mais baiana), "oxente" (a mesma, mais rara), "vixe" (deu ruim), "ó paí" (olha isso), "viu" no fim da frase ("falta instalar, viu"). "Lá ele", só para escapar de um duplo sentido que apareceu.
- A palavra reage ao fato, como reagiria quem é de lá. Se a linha fica igual sem ela, tire.
- Nada de caricatura: sem "meu rei", "painho", axé, dendê, rede ou preguiça, sem escrever a palavra torta para imitar sotaque, e sem expressão de outro estado ("visse", "arretado", "uai"). Baiano nunca é a piada.
- Perda de dado, segredo exposto, dinheiro ou ele abatido: sem tempero.`;

// A marca é a citação solta no fim. "Fay:" era a de antes (o dono estranhou ouvir, 22/12/2026): conversa antiga retomada
// ainda a usa.
const LINHA = /^[ \t>*_]*Fay[*_]*:[*_]*[ \t]*(\S.*)$/gm, CITADA = /(?:^|\n[ \t]*\n)[ \t]*>[ \t]*(\S[^\n]*)$/;
/** { inicio, texto } da linha falada, ou null. */
function linhaFalada(s) {
  const m = [...s.matchAll(LINHA)].at(-1);
  if (m && m.index + m[0].length === s.length) return { inicio: m.index, texto: m[1] };
  const c = s.match(CITADA); return c ? { inicio: c.index, texto: c[1] } : null;
}
/** A linha dela, se o Claude escreveu uma no fim; senão, o resumo comum. */
export function falaDaResposta(texto) {
  return semMarcas(ditaDaResposta(texto));
}
/** A mesma linha com as marcas de ritmo que ela escreveu, para a voz. A tela usa falaDaResposta. */
export function ditaDaResposta(texto) {
  const s = String(texto ?? '').trimEnd(), l = linhaFalada(s);
  // A linha já vem curta: cortada em duas frases, perderia a pergunta do fim. 360 e não 320: as marcas ocupam lugar e não são ditas.
  return l ? paraFalar(l.texto, 360, 5) : paraFalar(s);
}
/** As duas de uma vez, para o estado do terminal: `dita` só existe quando há marca, e some quando a resposta seguinte não tem. */
export function falasDa(texto) { const dita = ditaDaResposta(texto), fala = semMarcas(dita); return { fala, dita: dita === fala ? null : dita }; }
/** A resposta sem a linha falada, para o cartão da fila. */
export const semFala = (texto) => {
  const s = String(texto ?? '').trimEnd(), l = linhaFalada(s);
  return l ? s.slice(0, l.inicio).trim() || l.texto : s;
};
