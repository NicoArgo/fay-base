import './casa.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { porExtenso } from '../nucleo/porextenso.mjs';

const casos = {
  'São 1.247 testes, 98,5% certos.': 'São mil duzentos e quarenta e sete testes, noventa e oito vírgula cinco por cento certos.',
  'Faltam 18 h e 3,8 GB.': 'Faltam dezoito horas e três vírgula oito gigabytes.',
  'Deu 404 na API do D1.': 'Deu quatrocentos e quatro na API do D um.',
  'São 2 telas, 200 frases e 2 problemas.': 'São duas telas, duzentas frases e dois problemas.',
  'uma 3ª vaga, o 21º dia': 'uma terceira vaga, o vigésimo primeiro dia',
  'levaríamos 33.727 votos.': 'levaríamos trinta e três mil setecentos e vinte e sete votos.',
  'de 156.794 para 190.521': 'de cento e cinquenta e seis mil setecentos e noventa e quatro para cento e noventa mil quinhentos e vinte e um',
  'em 22/12/2026, às 14:30': 'em vinte e dois de dezembro de dois mil e vinte e seis, às quatorze e trinta',
  'às 9h05 e às 14h': 'às nove e cinco e às quatorze horas',
  'R$ 1,50, R$ 1.200 e R$ 3 milhões': 'um real e cinquenta centavos, mil e duzentos reais e três milhões de reais',
  'Opus 5.6 e versão 1.2.3': 'Opus cinco ponto seis e versão um ponto dois ponto três',
  '0,05 s, 1 min e 1 h': 'zero vírgula zero cinco segundo, um minuto e uma hora',
  'de 3-5 dias, 10–20%': 'de três a cinco dias, dez a vinte por cento',
  '1.000.000 e 100': 'um milhão e cem',
  '2.000 mensagens': 'duas mil mensagens',
  'Sem número, fica igual.': 'Sem número, fica igual.',
  'voz 7, então': 'voz sete, então',
};
test('número, unidade, hora, data e dinheiro saem como se fala', () => { for (const [a, b] of Object.entries(casos)) assert.equal(porExtenso(a), b); });
test('nada que tenha número volta com algarismo', () => {
  for (const t of ['007', '12345678901234567890', '99/99', '192.168.0.1', 'H264', '3x mais', '(11) 98765-4321', '0', '1.5', '10.', '45/12']) assert.doesNotMatch(porExtenso(t), /\d|undefined/, t);
});
