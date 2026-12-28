// O relógio das cotas: tempo passado, tempo que falta e o ritmo, sem inventar quando falta dado.
import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { relogio, ritmo, tempo, viva } from '../web/src/relogio.ts';

const H = 3600e3, D = 24 * H, agora = new Date(2026, 11, 22, 12, 0).getTime();
const c = (nome, usado, falta) => ({ grupo: '', nome, usado, volta: falta === null ? null : agora + falta });

test('quanto passou e quanto falta, na sessão e na semana', () => {
  const s = relogio(c('5 horas', 10, 2 * H), agora); assert.deepEqual([s.passou, s.falta, s.fracao, s.partes], [3 * H, 2 * H, 0.6, 5]);
  const w = relogio(c('Semana', 10, 5 * D), agora); assert.deepEqual([w.passou, w.falta, w.partes], [2 * D, 5 * D, 7]);
});
test('na tela, o que passou e o que falta somam a janela', () => {
  const r = relogio(c('5 horas', 10, 2 * H - 20e3), agora); assert.deepEqual([tempo(r.passou, true), tempo(r.falta, true)], ['3h00', '2h00']);
});
test('sem hora, vencida ou de janela desconhecida: sem relógio', () => {
  assert.equal(relogio(c('5 horas', 0, null), agora), null); assert.equal(relogio(c('5 horas', 50, -1), agora), null); assert.equal(relogio(c('Mês', 50, D), agora), null);
  assert.equal(viva(c('5 horas', 50, 0), agora).usado, null); assert.equal(viva(c('5 horas', 50, 1), agora).usado, 50);
});
test('o tempo por extenso e curto', () => {
  assert.deepEqual([3 * H + 10 * 60e3, 2 * H, D, 2 * D + 4 * H, 5 * 60e3, 100].map((x) => tempo(x)), ['3 h 10 min', '2 h', '1 dia', '2 dias e 4 h', '5 min', 'menos de 1 min']);
  assert.deepEqual([3 * H + 5 * 60e3, 2 * D + 4 * H, 5 * 60e3].map((x) => tempo(x, true)), ['3h05', '2d 4h', '5min']);
});
test('o ritmo diz se dá até renovar', () => {
  assert.deepEqual(ritmo(c('5 horas', 30, 2 * H), agora, agora), { aperta: false, diz: 'Nesse ritmo, renova com uns 50% usados.' });
  assert.deepEqual(ritmo(c('5 horas', 75, 2 * H), agora, agora), { aperta: true, diz: 'Nesse ritmo, acaba às 13:00, 1 h antes de renovar.' });
  assert.equal(ritmo(c('5 horas', 75, 2 * H), agora - 2 * H, agora).diz, 'Nesse ritmo, já pode ter acabado.', 'conta do instante da leitura');
  assert.equal(ritmo(c('5 horas', 100, 2 * H), agora, agora).diz, 'A cota acabou.');
  assert.equal(ritmo(c('5 horas', 9, 4.8 * H), agora, agora), null, 'cedo demais'); assert.equal(ritmo(c('Semana', 0, D), agora, agora), null);
});
