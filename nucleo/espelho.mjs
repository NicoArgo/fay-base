// A cópia da tela que o núcleo guarda: quem chega recebe a foto e, dali em diante, tudo que vier. Nada falta, nada repete.
import { enviarLinha } from './linhas.mjs';

/** Repassa só depois que o espelho leu: o que está na foto não vai de novo ao vivo. */
export const repassar = (t, id, s) => t.tela.write(s, () => { for (const c of t.ouvintes) enviarLinha(c, { ev: 'dados', t: id, d: s }); });
/** Inscreve no mesmo instante da foto. Uma microtarefa depois já era tarde: o espelho lê vários pedaços num lote, e o
    seguinte não estava na foto nem ia ao vivo (22/12/2026, a primeira linha do Claude sumia). O dado pode chegar antes
    da foto; quem recebe segura até ela. */
export const fotografar = (t, cliente) => new Promise((ok) => t.tela.write('', () => {
  t.ouvintes.add(cliente);
  ok({ foto: t.foto.serialize(), cols: t.tela.cols, rows: t.tela.rows });
}));
