import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FALADO, semFalado, PAUSA_MARCADA, RITMO, semMarcas, trechosDe } from '../nucleo/marcas.mjs';
import { doTerminal, falasEPassos } from '../nucleo/leitura.mjs';
import { falaDaLinha } from '../nucleo/indice.mjs';
import { ditaDaResposta, falaDaResposta, falasDa } from '../nucleo/fala.mjs';
import { emPedacos, semMarcas as semMarcasDaJanela } from '../web/src/comando.ts';

test('a tela e as outras vozes recebem a frase sem as marcas', () => {
  assert.equal(semMarcas('Tá pronto. [pausa] De nada.'), 'Tá pronto. De nada.');
  assert.equal(semMarcas('[devagar] Assunto encerrado [pausa]. [RÁPIDO] Vai, vai.'), 'Assunto encerrado. Vai, vai.');
  assert.equal(semMarcas('Sem marca, fica igual.'), 'Sem marca, fica igual.');
  assert.equal(semMarcas('O estado é [pronto] e a emoção [sarcastic] não é marca.'), 'O estado é [pronto] e a emoção [sarcastic] não é marca.', 'só as três que ela cumpre');
  for (const t of ['Tá pronto. [pausa] De nada.', '[rapido] Corre. [devagar]Calma, [pausa] né?', 'Nada aqui.', '']) assert.equal(semMarcasDaJanela(t), semMarcas(t), 'a janela e o núcleo tiram as mesmas');
});
test('a voz leve recebe os pedaços, cada um com o seu ritmo e a pausa que vem antes', () => {
  assert.deepEqual(trechosDe('Tá pronto. [pausa] De nada.'), [{ texto: 'Tá pronto.', estica: 1, pausa: 0 }, { texto: 'De nada.', estica: 1, pausa: PAUSA_MARCADA }]);
  assert.deepEqual(trechosDe('[devagar] Assunto encerrado. E o resto segue.'), [{ texto: 'Assunto encerrado.', estica: RITMO.devagar, pausa: 0 }, { texto: 'E o resto segue.', estica: 1, pausa: 0 }], 'o ritmo vale até o fim da frase');
  assert.deepEqual(trechosDe('Olha só, [rápido] corre que caiu! Calma.').map((t) => [t.texto, t.estica]), [['Olha só,', 1], ['corre que caiu!', RITMO.rapido], ['Calma.', 1]]);
  assert.deepEqual(trechosDe('[pausa] [devagar] Fim de papo.'), [{ texto: 'Fim de papo.', estica: RITMO.devagar, pausa: PAUSA_MARCADA }]);
  assert.deepEqual(trechosDe('Sem marca nenhuma. Duas frases.'), [{ texto: 'Sem marca nenhuma. Duas frases.', estica: 1, pausa: 0 }], 'sem marca, um trecho só, como sempre foi');
  assert.deepEqual(trechosDe('[pausa]'), []); assert.deepEqual(trechosDe(''), []);
  assert.deepEqual(trechosDe('Fim. [pausa] .'), [{ texto: 'Fim.', estica: 1, pausa: 0 }], 'pontuação solta não vira pedaço mudo');
});
test('da resposta do terminal saem a fala limpa e a dita, e a marca sobrevive ao corte em frases da janela', () => {
  const r = 'Troquei o botão.\n\n> O botão mudou. [pausa] Contenha a emoção.';
  assert.equal(falaDaResposta(r), 'O botão mudou. Contenha a emoção.');
  assert.equal(ditaDaResposta(r), 'O botão mudou. [pausa] Contenha a emoção.');
  assert.deepEqual(falasDa(r), { fala: 'O botão mudou. Contenha a emoção.', dita: 'O botão mudou. [pausa] Contenha a emoção.' });
  assert.deepEqual(falasDa('Feito.\n\n> Só isto.'), { fala: 'Só isto.', dita: null }, 'sem marca não há dita, e a da resposta anterior some');
  const p = emPedacos('O primeiro pedaço tem mais de trinta letras, com folga. [pausa] E o segundo pedaço também passa de trinta letras.');
  assert.equal(p.length, 2); assert.equal(trechosDe(p[1])[0].pausa, PAUSA_MARCADA, 'a pausa vai junto da frase que ela antecede');
});
test('a marca de falado some da conversa, da fila, da busca e do pedido, e a fala continua sabida como falada', () => {
  const d = { type: 'user', message: { content: 'Pode publicar. ' + FALADO } }; assert.equal(falasEPassos([d])[0].texto, 'Pode publicar.'); assert.equal(falaDaLinha(d).texto, 'Pode publicar.'); assert.equal(falaDaLinha(d).falado, true);
  assert.deepEqual(doTerminal({ recados: ['a ' + FALADO, 'b'] }).recados, ['a', 'b']); assert.equal(semFalado(`um ${FALADO}\n\ndois`), 'um\n\ndois'); assert.equal(semFalado(undefined), '');
});
