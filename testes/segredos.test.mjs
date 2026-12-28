// Os formatos de chave, na mesma tabela para os dois lados: o que se tapa e o que se recusa. Tudo inventado, e montado aqui para o GitHub não acusar.
import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { semCaminho, semSegredo, temSegredo } from '../nucleo/segredos.mjs';
const a = (n) => 'a1B2'.repeat(n);
const FORMATOS = {
  'chave da Anthropic ou OpenAI': 'sk-' + 'ant-' + a(8), 'GitHub': 'gh' + 'p_' + a(9), 'GitHub, granular': 'github' + '_pat_' + a(8), 'Google': 'AI' + 'za' + a(9), 'AWS': 'AK' + 'IA' + 'ABCD1234'.repeat(2),
  'Slack': 'xo' + 'xb-' + '1234567890-' + a(4), 'Stripe': 'sk' + '_live_' + a(6), 'ElevenLabs': 'sk' + '_' + '0a1b2c3d'.repeat(6), 'JWT': 'ey' + `J${a(5)}.${a(5)}.${a(5)}`, 'chave do Covil': 'covil' + 'bot_' + a(10), 'chave privada': '-----BEGIN OPENSSH PRIVATE KEY-----\n' + a(20) + '\n-----END OPENSSH PRIVATE KEY-----',
  'API_KEY= de um .env': 'MINHA_API_KEY=' + a(5), 'Authorization: Bearer': 'Authorization: Bearer ' + a(6), 'senha no endereço do banco': `postgres://nome:${a(3)}@banco.local/x`, 'senha entre aspas': 'a senha é "Jaca2026"',
};
for (const [nome, s] of Object.entries(FORMATOS)) test('barrado dos dois lados: ' + nome, () => {
  const t = `antes ${s} depois`; assert.ok(temSegredo(t), 'recusa'); const limpo = semSegredo(t); assert.ok(limpo.includes('[segredo]') && limpo.startsWith('antes ') && limpo.endsWith(' depois'), 'tapa'); assert.ok(!temSegredo(limpo), 'e o tapado não acusa de novo');
});
test('conversa comum passa inteira', () => {
  for (const s of ['o token mora em `~/.config/x/token`', 'commit 0123456789abcdef0123456789abcdef01234567', 'use Bearer no cabeçalho', 'const TOKEN = process.env.TOKEN1234', 'https://exemplo.com:8080/a@b', 'chave única: `abc1d2efg_3_hi4j5`', 'sk-learn-contrib-e-outras-coisas']) assert.ok(!temSegredo(s), s);
  assert.equal(semCaminho('/home/alguem/x e "/Users/outra"'), '~/x e "~"');
});
