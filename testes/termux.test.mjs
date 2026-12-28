import './casa.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vigia, roteadores } from '../nucleo/termux.mjs';

const CASA = 'aa:aa:aa:aa:aa:aa';
function cena() {
  const c = { m: { sozinho: true, rede: { usuario: 'u', ip: '10.0.0.5', roteador: CASA } }, casa: CASA, no: '10.0.0.5', aberto: false, abriu: 0, sondas: 0, buscas: 0, hora: 0 };
  c.v = new Vigia({ ler: () => c.m, gravar: ({ sozinho, ...rede }) => { c.m = { sozinho, rede }; }, roteadores: () => [c.casa], atende: async (ip) => { c.sondas++; return ip === c.no; }, procurar: async () => { c.buscas++; return c.no; },
    agora: () => c.hora, aberto: () => c.aberto, abrir: async () => { c.abriu++; c.aberto = true; } });
  return c;
}
test('abre quando o celular chega, uma vez só; fechado pelo dono, só volta depois de o celular sair e voltar', async () => {
  const c = cena(); c.no = null; await c.v.passo(); await c.v.passo(); assert.equal(c.abriu, 0); assert.equal(c.v.publico().estado, 'longe');
  c.no = '10.0.0.5'; await c.v.passo(); await c.v.passo(); assert.equal(c.abriu, 1); assert.equal(c.v.publico().estado, 'ligado');
  c.aberto = false; c.v.saiu(0, 5000); await c.v.passo(); assert.equal(c.abriu, 1); assert.equal(c.v.publico().estado, 'fechado');
  c.no = null; await c.v.passo(); c.no = '10.0.0.5'; await c.v.passo(); assert.equal(c.abriu, 1, 'um cochilo do Wi-Fi não conta como sair');
  c.no = null; await c.v.passo(); await c.v.passo(); c.no = '10.0.0.5'; await c.v.passo(); assert.equal(c.abriu, 2);
});
test('queda da rede reabre; queda em série espera cada vez mais', async () => {
  const c = cena(); await c.v.passo(); c.aberto = false; c.v.saiu(255, 3600e3); await c.v.passo(); assert.equal(c.abriu, 2);
  c.aberto = false; c.v.saiu(255, 1000); await c.v.passo(); assert.equal(c.abriu, 2); c.hora = 30000; await c.v.passo(); assert.equal(c.abriu, 3);
  c.aberto = false; c.v.saiu(255, 1000); c.hora = 60000; await c.v.passo(); assert.equal(c.abriu, 3); c.hora = 90000; await c.v.passo(); assert.equal(c.abriu, 4);
});
test('fora de casa não bate em porta nenhuma; desligado também não', async () => {
  const c = cena(); c.casa = 'bb:bb:bb:bb:bb:bb'; for (let i = 0; i < 5; i++) await c.v.passo(); assert.deepEqual([c.sondas, c.buscas, c.abriu], [0, 0, 0]); assert.equal(c.v.publico().estado, 'fora');
  c.casa = CASA; c.m.sozinho = false; await c.v.passo(); assert.equal(c.sondas, 0); assert.equal(c.v.publico().estado, 'desligado');
});
test('endereço novo é achado e guardado; sem achar, a busca não se repete a cada passo', async () => {
  const c = cena(); c.no = '10.0.0.9'; await c.v.passo(); await c.v.passo(); assert.equal(c.m.rede.ip, '10.0.0.9'); assert.equal(c.abriu, 1);
  const d = cena(); d.no = null; for (let i = 0; i < 20; i++) await d.v.passo(); assert.equal(d.buscas, 1);
});
test('o roteador sai das tabelas do sistema', () => {
  const rotas = 'Iface\tDestination\tGateway\nwl\t00000000\t0100A8C0\nwl\t0000A8C0\t00000000\n', arp = 'IP address HW type Flags HW address Mask Device\n192.168.0.1 0x1 0x2 c8:5d:38:00:00:01 * wl\n192.168.0.9 0x1 0x2 aa:bb:cc:00:00:02 * wl\n';
  assert.deepEqual(roteadores(rotas, arp), ['c8:5d:38:00:00:01']);
});
