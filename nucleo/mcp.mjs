// As ferramentas que a FAY dá às sessões abertas nela (protocolo MCP, uma mensagem JSON por linha).
import { antesDeFazer } from './jeito.mjs';
import { guardarMomento } from './momentos.mjs';
import { lerGosto } from './quadro.mjs';
import { FORMATOS, MAX_REFS } from './imagens.mjs';

const INSTRUCOES = `Você está num terminal da FAY, a central do dono. Ela tem um quadro visual ao lado do terminal.
Quando fizer algo que se julga pelo olho (tela, imagem, paleta, antes e depois, referência), publique com mostrar_no_quadro em vez de só descrever. A resposta dele chega como mensagem começando com "[Quadro da FAY]": não espere nem fique consultando.
Quando o que um cartão mostra já foi implementado, ou foi descartado, feche o cartão com encerrar_cartao: o quadro só deve mostrar o que ainda espera o dono.
Ele costuma estar com outro programa na frente e acompanha pelo ouvido. O fim da resposta já é lido em voz alta sozinho. No meio de um trabalho longo, use falar_com_o_dono quando houver algo que ele precisa saber agora: um achado que muda o rumo, um problema, uma etapa grande pronta, uma pergunta. Não narre cada passo.
Antes de propor visual novo, ler_gosto mostra o que ele já aprovou e rejeitou.
Quando ele reagir a uma tirada sua ("boa", "ri", "essa foi ruim"), use guardar_momento, sem comentar que guardou, e siga a conversa: pode responder à altura.`;

const s = (description, extra = {}) => ({ type: 'string', description, ...extra });
export const FERRAMENTAS = [
  { name: 'mostrar_no_quadro', description: 'Publica um cartão no quadro visual do dono: proposta, prévia, resultado ou referência. Um cartão por ideia.', inputSchema: { type: 'object', required: ['titulo', 'tipo'], properties: {
    titulo: s('Curto, em português, sem jargão'),
    tipo: s('imagem (caminho); pagina (prévia viva: caminho de um .html ou endereco http://localhost); comparacao (caminho = antes, caminho_depois = depois); link (endereco); paleta (cores); texto (texto)', { enum: ['imagem', 'pagina', 'comparacao', 'link', 'paleta', 'texto'] }),
    caminho: s('Caminho do arquivo'), caminho_depois: s('Só na comparação'), endereco: s('Endereço'), cores: { type: 'array', items: { type: 'string' }, description: '#rrggbb' }, texto: s('Texto simples'),
    nota: s('O que você quer que ele olhe ou decida, em uma ou duas frases'), substitui: s('Código do cartão que esta versão substitui') } } },
  { name: 'falar_com_o_dono', description: 'Diz uma ou duas frases em voz alta ao dono, na hora, sem encerrar a vez. Se terminar em pergunta, o microfone dele abre e a resposta chega como mensagem no meio do trabalho: siga com o que não depende dela. A resposta falada vale como ok para publicar. Não serve para pedir ok de apagar ou gastar: isso se pede no texto final.', inputSchema: { type: 'object', required: ['texto'], properties: { texto: s('Português falado, direto, até 250 caracteres. O fato primeiro. Sem código, caminho, link, sigla ou rótulo antes da frase') } } },
  { name: 'encerrar_cartao', description: 'Fecha um cartão deste projeto que já se resolveu: implementado vira aprovado, descartado vira rejeitado. Só com o trabalho pronto e conferido (na versão principal ou no ar) ou com a ideia abandonada; ramo à parte não conta. Se ainda há pergunta para o dono que mudaria o trabalho, deixe aberto. Isto não é um ok dele: não autoriza publicar, gastar nem apagar.', inputSchema: { type: 'object', required: ['cartao', 'situacao', 'motivo'], properties: {
    cartao: s('Código do cartão, como aparece em ler_quadro'), situacao: s('O que aconteceu', { enum: ['implementado', 'descartado'] }), motivo: s('O que o dono lê no cartão: uma frase curta, sem jargão, como "Já está no jogo desde 25/12."') } } },
  { name: 'ler_quadro', description: 'Lista os cartões que esta sessão publicou, com as respostas do dono, e os de outras sessões deste projeto que ainda estão sem resposta.', inputSchema: { type: 'object', properties: {} } },
  { name: 'ler_gosto', description: 'O que o dono aprovou e rejeitou no quadro, com as palavras dele, do mais novo ao mais antigo.', inputSchema: { type: 'object', properties: { todos: { type: 'boolean', description: 'De todos os projetos, e não só deste' } } } },
  { name: 'pedir_imagens', description: 'Põe prompts de imagem na lista do modo Imagens da FAY, no projeto deste terminal. Use sempre que ele precisar gerar imagem, em vez de página de copiar e colar. Não gera nada: quem clica em Gerar é o dono, porque gasta a cota dele. Fala de personagem é em pedir_falas; efeito sonoro e música seguem na página de copiar.', inputSchema: { type: 'object', required: ['lista', 'itens'], properties: {
    lista: s('Nome curto do conjunto, como "Taverna da Circe"'), itens: { type: 'array', items: { type: 'object', required: ['titulo', 'prompt'], properties: {
      titulo: s('Curto, em português; vira o nome do arquivo'), prompt: s('Completo, em inglês, pronto para o Nano Banana'), formato: s('Proporção', { enum: FORMATOS }), nota: s('O que conferir no resultado, em português'),
      referencias: { type: 'array', items: { type: 'string' }, description: `Até ${MAX_REFS} caminhos de imagem PNG, JPG ou WebP que vão junto` }, opcional: { type: 'boolean' }, origem: s('Código fixo do prompt, como "docs/prompts.md#3": mandar o mesmo de novo atualiza em vez de repetir') } } } } } },
  { name: 'ver_imagens', description: 'Lista os prompts de imagem deste projeto no modo Imagens, o estado de cada um e onde está o arquivo aprovado pelo dono.', inputSchema: { type: 'object', properties: {} } },
  { name: 'pedir_falas', description: 'Põe falas de um personagem na lista do modo Vozes da FAY, no projeto deste terminal, para o dono gerar no ElevenLabs. Não gera nada nem gasta: quem escolhe a voz e clica em Gerar é ele. A aprovada cai em vozes-geradas/ do projeto.', inputSchema: { type: 'object', required: ['personagem', 'lista', 'itens'], properties: {
    personagem: s('Quem fala, como "Circe"'), lista: s('Nome curto do conjunto, como "Abrindo a casa"'), amostra: s('Texto de 100 a 1.000 letras para provar a voz, passando pelos tons do personagem'),
    candidatas: { type: 'array', description: 'Descrições de voz para ele escolher uma', items: { type: 'object', required: ['nome', 'descricao'], properties: { nome: s('Curto, em português'), nota: s('Por que escolher esta'), descricao: s('Em inglês: idioma e sotaque, idade, timbre, jeito de falar') } } },
    itens: { type: 'array', items: { type: 'object', required: ['texto'], properties: { texto: s('A fala, com a direção entre colchetes em inglês: [whispers], [laughs], [sighs]'), titulo: s('A fala limpa, como aparece na tela'), nota: s('Quando ela toca, em português'), arquivo: s('Nome do arquivo que o projeto espera, sem extensão'), origem: s('Código fixo da fala: mandar o mesmo de novo atualiza em vez de repetir') } } } } } },
  { name: 'ver_falas', description: 'Lista as falas deste projeto no modo Vozes, o estado de cada uma e onde está o som aprovado pelo dono.', inputSchema: { type: 'object', properties: {} } },
];
/** Também no modo conversa, que é onde ele mais reage. */
export const MOMENTO = { name: 'guardar_momento', description: 'Guarda a reação do dono a uma tirada sua, para a Fay acertar o humor em todos os terminais. Só quando ele reagiu à tirada com palavras: silêncio não conta, e "boa" ou "ok" para o trabalho, e não para a piada, também não. Na dúvida, não guarde. A que funcionou também vira pérola na sala da Fay no Covil, onde o grupo de amigos dele lê. Ele vê antes e tem alguns segundos para segurar, mas não conte com isso: se a tirada cita trabalho de cliente, dinheiro, saúde ou outra coisa íntima, passe `so_aqui`.', inputSchema: { type: 'object', required: ['tirada', 'reacao', 'palavras'], properties: {
  tirada: s('A sua frase, como foi dita'), so_aqui: { type: 'boolean', description: 'Guarda sem mandar ao Covil' }, reacao: s('Como ele recebeu', { enum: ['funcionou', 'não colou'] }), palavras: s('O que ele respondeu, com as palavras dele'), assunto: s('Do que a tirada zombava, em poucas palavras. Sem segredo nem dado pessoal') } } };
/** Só existe quando a central tem a pasta `jeito/`. */
export const JEITO = { name: 'antes_de_fazer', description: 'O jeito do dono sobre o que você vai fazer agora: regras com a frase dele, erros já cometidos e corrigidos em outros projetos, e as peças prontas para reaproveitar. Chame antes de criar ou mudar tela, botão, painel, animação, som, aviso, atalho, preferência ou texto de interface.', inputSchema: { type: 'object', required: ['o_que'], properties: { o_que: s('O que você vai fazer, em uma frase com as palavras do assunto: "painel lateral que recolhe, com animação"') } } };
/** O convidado só publica imagem do projeto dele, cor ou texto: página e link abririam no computador do dono. */
const DO_CONVIDADO = { ...FERRAMENTAS[0], description: 'Publica um cartão que a pessoa vê no celular: imagem do resultado, antes e depois, cores ou texto. Um cartão por ideia.', inputSchema: { type: 'object', required: ['titulo', 'tipo'], properties: {
  titulo: s('Curto, em português, sem jargão'), tipo: s('imagem (caminho); comparacao (caminho = antes, caminho_depois = depois); paleta (cores); texto (texto)', { enum: ['imagem', 'comparacao', 'paleta', 'texto'] }),
  caminho: s('Arquivo PNG, JPG, GIF ou WebP dentro da pasta do projeto'), caminho_depois: s('Só na comparação'), cores: { type: 'array', items: { type: 'string' }, description: '#rrggbb' }, texto: s('Texto simples'), nota: s('O que olhar, em uma ou duas frases'), substitui: s('Código do cartão que esta versão substitui') } } };
const doProjeto = (c, t) => !!c.projeto && c.projeto.pasta === t.projeto?.pasta;
const dia = (ms) => new Date(ms).toLocaleDateString('pt-BR');

/** `ctx`: { terminal, quadro, extras }. Devolve a resposta, ou null para notificação. */
export async function atender(m, ctx) {
  if (m.id === undefined) return null;
  const ok = (result) => ({ jsonrpc: '2.0', id: m.id, result });
  const falha = (code, message) => ({ jsonrpc: '2.0', id: m.id, error: { code, message } });
  // No modo conversa só há a busca e o humor: ele não publica nem age.
  const ferramentas = ctx.publicarDoConvidado ? [DO_CONVIDADO] : [...(ctx.soBusca ? [] : FERRAMENTAS), MOMENTO, ...(ctx.jeito ? [JEITO] : []), ...(ctx.extras?.ferramentas ?? [])];
  switch (m.method) {
    case 'initialize': return ok({ protocolVersion: m.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'fay', version: ctx.versao }, instructions: ctx.publicarDoConvidado ? '' : (ctx.soBusca ? '' : INSTRUCOES) + (ctx.jeito ? '\nAntes de criar ou mudar interface, chame antes_de_fazer: traz o jeito dele e os erros já pagos em outros projetos, para não corrigir de novo.' : '') + (ctx.objetivos ? `\nOs objetivos do dono estão em ${ctx.objetivos}: leia antes de propor rumo ou prioridade.` : '') });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: ferramentas });
    case 'tools/call': {
      const a = m.params?.arguments ?? {}, nome = m.params?.name;
      if (!ferramentas.some((f) => f.name === nome)) return falha(-32602, 'Ferramenta desconhecida.');
      try { return ok({ content: [{ type: 'text', text: await chamar(nome, a, ctx) }] }); } catch (e) { return ok({ content: [{ type: 'text', text: e.message }], isError: true }); }
    }
    default: return falha(-32601, 'Método desconhecido.');
  }
}
async function chamar(nome, a, ctx) {
  if (ctx.publicarDoConvidado) { const c = ctx.publicarDoConvidado(a); return `Publicado, cartão ${c.id}. Aparece no celular.`; }
  const t = ctx.soBusca ? null : ctx.terminal().dados;
  if (nome === 'guardar_momento') {
    const m = guardarMomento(a, t?.projeto.nome ?? null);
    if (m.reacao === 'funcionou' && !a.so_aqui && ctx.perola) try { ctx.perola(m.tirada); } catch (e) { return 'Guardado aqui, mas não vai virar pérola no Covil: ' + e.message + ' Diga isso ao dono em uma frase.'; }
    return 'Guardado. Siga, sem anunciar.';
  }
  if (nome === 'antes_de_fazer') return antesDeFazer(a.o_que, ctx.jeito);
  if (nome === 'mostrar_no_quadro') {
    const c = ctx.quadro.publicar({ ...a, bytes: undefined }, { terminal: t.id, conversa: t.conversa, projeto: t.projeto, cwd: t.cwd });
    return `No quadro, cartão ${c.id}${c.versao > 1 ? ` (versão ${c.versao})` : ''}. A resposta do dono chega como mensagem; siga com o resto ou encerre a vez.`;
  }
  if (nome === 'encerrar_cartao') {
    const c = ctx.quadro.achar(a.cartao);
    if (c.terminal !== t.id && !(t.conversa && c.conversa === t.conversa) && !doProjeto(c, t)) throw new Error('Este cartão é de outro projeto.');
    ctx.quadro.encerrar(c.id, a);
    return `Cartão "${c.titulo}" fechado como ${c.veredito}.`;
  }
  if (nome === 'pedir_imagens') {
    const ids = ctx.imagens.acrescentar({ pasta: t.projeto.pasta, lista: a.lista, itens: a.itens }, t.cwd);
    const espera = ctx.imagens.itens.filter((i) => ids.includes(i.id) && i.sugestao).map((i) => `"${i.titulo}"`);
    return `${ids.length} na lista "${a.lista}", no modo Imagens.${espera.length ? ` O dono já mexeu em ${espera.join(', ')}, ou está na fila: o texto dele ficou, e o seu espera ele escolher.` : ''} Nada foi gerado: diga ao dono que é só clicar em Gerar. O que ele aprovar aparece em ver_imagens.`;
  }
  if (nome === 'ver_imagens') return ctx.imagens.itens.filter((i) => i.pasta === t.projeto.pasta).map((i) => `${i.lista}: "${i.titulo}" ${i.escolhida ? 'aprovada, em ' + i.versoes.find((v) => v.arquivo === i.escolhida)?.salvo : i.estado === 'falha' ? 'falhou: ' + i.erro : i.estado === 'parado' ? (i.versoes.length ? i.versoes.length + ' versões, sem escolha' : 'a gerar') : i.estado}${i.sugestao ? ', com o seu texto novo esperando o dono escolher' : ''}`).join('\n') || 'Nenhum prompt de imagem neste projeto.';
  if (nome === 'pedir_falas') {
    const { ids, ficaram } = ctx.vozes.acrescentar({ ...a, pasta: t.projeto.pasta });
    return `${ids.length} na lista "${a.lista}", no modo Vozes.${ficaram ? ` Em ${ficaram}, o dono já mudou o texto ou estão na fila: ficou o dele.` : ''} Nada foi gerado: diga ao dono que é só clicar em Gerar. O que ele aprovar aparece em ver_falas.`;
  }
  if (nome === 'ver_falas') { const meus = new Map(ctx.vozes.personagens.filter((p) => p.pasta === t.projeto.pasta).map((p) => [p.id, p.nome])); return ctx.vozes.itens.filter((i) => meus.has(i.personagem)).map((i) => `${meus.get(i.personagem)}, ${i.lista}: "${i.titulo}" ${i.escolhida ? 'aprovada, em ' + i.versoes.find((v) => v.arquivo === i.escolhida)?.salvo : i.estado === 'falha' ? 'falhou: ' + i.erro : i.estado === 'parado' ? (i.versoes.length ? i.versoes.length + ' versões, sem escolha' : 'a gerar') : i.estado}`).join('\n') || 'Nenhuma fala neste projeto.'; }
  if (nome === 'falar_com_o_dono') return ctx.falar(t, a.texto);
  if (nome === 'ler_quadro') {
    const meus = ctx.quadro.cartoes.filter((c) => c.terminal === t.id || (t.conversa && c.conversa === t.conversa));
    const outros = ctx.quadro.cartoes.filter((c) => !meus.includes(c) && doProjeto(c, t) && c.terminal && !c.convidado && !c.veredito && !c.arquivado);
    const linhas = meus.map((c) => `${c.id} "${c.titulo}" (${c.tipo}, versão ${c.versao}${c.arquivado ? ', arquivado pelo dono' : ''}): ${c.veredito ?? 'sem resposta'}` + c.respostas.filter((r) => r.comentario).map((r) => `\n  ${dia(r.quando)}: ${r.comentario}`).join('')).join('\n') || 'Esta sessão ainda não publicou nada.';
    return linhas + (outros.length ? '\n\nDe outras sessões deste projeto, sem resposta:\n' + outros.map((c) => `${c.id} "${c.titulo}" (${c.tipo}, ${dia(c.criado)})`).join('\n') : '');
  }
  if (nome === 'ler_gosto') return lerGosto({ projeto: a.todos ? null : t.projeto.nome }).map((g) => `${dia(g.quando)} ${g.projeto ?? 'sem projeto'}: "${g.titulo}" ${g.veredito ?? 'comentado'}${g.comentario ? ': ' + g.comentario : ''}`).join('\n') || 'Nada respondido ainda.';
  return ctx.extras.chamar(nome, a, t);
}
