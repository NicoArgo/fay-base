// O que se perderia se a FAY fechasse agora. Quem atualiza, reinicia ou fecha pergunta aqui antes, e espera (vistorias de 25 e 26/12/2026).
/** Trabalhando, ou parado numa pergunta: fechar agora corta o que está no meio. */
export const OCUPADO = ['trabalhando', 'espera', 'iniciando'];
/** O que a janela avisa que está fazendo, e como se diz ao dono. */
export const DA_JANELA = { gravacao: 'a gravação de tela terminar', microfone: 'você terminar de falar', fala: 'a Fay terminar de falar' };
/** Sem conversa guardada não há o que reabrir: terminal comum, Termux, agente seu, ou um que ainda não recebeu pedido. A janela tem a mesma regra, em `nucleo.ts`. */
export const naoVolta = (t) => t.estado !== 'dormindo' && !t.conversa;
const nome = (t) => `${t.titulo || t.agente || t.tipo} (${t.projeto?.nome ?? 'sem projeto'})`;
/** Puro. `espera`: frases prontas, na ordem em que importam; vazia, pode fechar. `soJanela`: o núcleo segue, e o que é dele não conta. */
export function emUso({ terminais = [], janela = [], imagem = null, fala = null, soJanela = false }) {
  const ocupados = soJanela ? [] : terminais.filter((t) => OCUPADO.includes(t.estado));
  const espera = [...ocupados.map((t) => nome(t) + ' parar'), ...Object.keys(DA_JANELA).filter((k) => janela.includes(k)).map((k) => DA_JANELA[k])];
  // A imagem e a fala vêm por último: enquanto outra coisa segura, a fila dela segue andando.
  const soImagem = !espera.length && !soJanela; if (imagem && !soJanela) espera.push(`a imagem "${imagem}" sair`);
  if (fala && !soJanela) espera.push(`a fala "${fala}" sair`);
  return { espera, soImagem, perde: soJanela ? [] : terminais.filter(naoVolta).map(nome) };
}
