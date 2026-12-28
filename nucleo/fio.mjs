// O fio cifrado entre o celular e um computador. O mesmo arquivo roda nos dois lados (WebCrypto), para não divergirem.
// O ponto de encontro só vê quem ligou, quando e o tamanho: o conteúdo ele não abre.
//
// Aperto de mão (três Diffie-Hellman P-256): cada lado tem uma chave fixa, conferida no pareamento, e uma nova por conexão.
//   celular -> computador  [1] { eph, est }
//   computador -> celular  [2] { eph }
// A chave fixa de cada um entra na conta: quem não a tem chega a outra chave e não decifra nada. No pareamento entra também o
// segredo do QR, que é o que diz ao computador que este celular foi mostrado à tela dele.
// Depois, [3] + AES-GCM, com uma chave por sentido e contador como nonce: mensagem repetida, trocada ou perdida não abre.
const enc = new TextEncoder(), dec = new TextDecoder();
export const APERTO = 1, RESPOSTA = 2, DADO = 3, RECUSA = 4;
/** O ponto de encontro aceita 1 MB por mensagem: imagem e som vão em pedaços. */
const PEDACO = 480 * 1024, MAXIMO = 40 * 1024 * 1024;

export const b64 = (b) => { let s = ''; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''); };
export const de64 = (s) => Uint8Array.from(atob(String(s).replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
export const acaso = (n = 32) => b64(crypto.getRandomValues(new Uint8Array(n)));
export const resumo = async (s) => b64(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? enc.encode(s) : s));
export const juntar = (...l) => { const r = new Uint8Array(l.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of l) { r.set(p, i); i += p.length; } return r; };

const CURVA = { name: 'ECDH', namedCurve: 'P-256' };
/** `sai`: a do computador vai para o arquivo dele; a do celular nasce sem poder ser copiada para fora do navegador. */
export const novaChave = (sai = false) => crypto.subtle.generateKey(CURVA, sai, ['deriveBits']);
export const publicaDe = async (par) => b64(await crypto.subtle.exportKey('raw', par.publicKey));
export const guardarChave = (par) => crypto.subtle.exportKey('jwk', par.privateKey);
export async function abrirChave(jwk) {
  const { d: _d, ...pub } = jwk;
  return { privateKey: await crypto.subtle.importKey('jwk', jwk, CURVA, true, ['deriveBits']), publicKey: await crypto.subtle.importKey('jwk', { ...pub, key_ops: [] }, CURVA, true, []) };
}
const lerPublica = (s) => crypto.subtle.importKey('raw', de64(s), CURVA, true, []);
const dh = async (par, publica) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: publica }, par.privateKey, 256));

/** Quem é o computador para o ponto de encontro: o resumo da chave pública dele. */
export const idDe = async (publica) => (await resumo(de64(publica))).slice(0, 22);

async function chaves(partes, saudacoes, segredo) {
  const ikm = await crypto.subtle.importKey('raw', juntar(...partes, segredo ? de64(segredo) : new Uint8Array()), 'HKDF', false, ['deriveBits']);
  const salt = await crypto.subtle.digest('SHA-256', enc.encode(JSON.stringify(saudacoes)));
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('fay-celular-1') }, ikm, 512));
  const uma = (b) => crypto.subtle.importKey('raw', b, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { doCelular: await uma(bits.slice(0, 32)), doComputador: await uma(bits.slice(32)) };
}
const nonce = (n) => { const b = new Uint8Array(12); new DataView(b.buffer).setBigUint64(4, BigInt(n)); return b; };

/** Um sentido por chave. As contas andam em fila: duas mensagens ao mesmo tempo não podem usar o mesmo contador nem trocar de ordem. */
export class Canal {
  #sai; #entra; #n = 0; #m = 0; #ida = Promise.resolve(); #volta = Promise.resolve(); #partes = []; #total = 0;
  constructor(sai, entra) { this.#sai = sai; this.#entra = entra; }
  /** `mandar` recebe cada pedaço pronto, na ordem. */
  enviar(m, mandar) {
    return (this.#ida = this.#ida.catch(() => {}).then(async () => {
      const tudo = enc.encode(JSON.stringify(m));
      for (let i = 0; i === 0 || i < tudo.length; i += PEDACO) {
        const claro = juntar(new Uint8Array([i + PEDACO < tudo.length ? 1 : 0]), tudo.subarray(i, i + PEDACO));
        mandar(juntar(new Uint8Array([DADO]), new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce(this.#n++) }, this.#sai, claro))));
      }
    }));
  }
  /** Devolve a mensagem, ou undefined enquanto faltam pedaços. Lança se não abrir: quem chama derruba a conexão. */
  receber(quadro) {
    return (this.#volta = this.#volta.then(async () => {
      const claro = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce(this.#m++) }, this.#entra, quadro.subarray(1)));
      this.#partes.push(claro.subarray(1)); this.#total += claro.length;
      if (this.#total > MAXIMO) throw new Error('Mensagem grande demais.');
      if (claro[0]) return undefined;
      const tudo = juntar(...this.#partes); this.#partes = []; this.#total = 0;
      return JSON.parse(dec.decode(tudo));
    }));
  }
}

const saudacao = (tipo, m) => juntar(new Uint8Array([tipo]), enc.encode(JSON.stringify(m)));
export const lerSaudacao = (quadro) => JSON.parse(dec.decode(quadro.subarray(1)));

/** Lado do celular. `computador`: a chave pública que veio no QR. */
export async function chamar(fixa, computador, segredo = null) {
  const eph = await novaChave(), oi = { v: 1, eph: await publicaDe(eph), est: await publicaDe(fixa) }, pc = await lerPublica(computador);
  return {
    quadro: saudacao(APERTO, segredo ? { ...oi, par: true } : oi),
    async fechar(quadro) {
      const r = lerSaudacao(quadro), deles = await lerPublica(r.eph);
      const k = await chaves([await dh(eph, deles), await dh(fixa, deles), await dh(eph, pc)], [oi, r, computador], segredo);
      return new Canal(k.doCelular, k.doComputador);
    },
  };
}
/** Lado do computador. Quem decide se conhece `oi.est` é quem chama, antes. */
export async function atenderChamada(fixa, oi, segredo = null) {
  const eph = await novaChave(), r = { v: 1, eph: await publicaDe(eph) }, deles = await lerPublica(oi.eph), est = await lerPublica(oi.est);
  const k = await chaves([await dh(eph, deles), await dh(eph, est), await dh(fixa, deles)], [{ v: 1, eph: oi.eph, est: oi.est }, r, await publicaDe(fixa)], segredo);
  return { quadro: saudacao(RESPOSTA, r), canal: new Canal(k.doComputador, k.doCelular) };
}

// ---------- aviso com o aplicativo fechado ----------
/** Cifra o aviso para o aparelho (RFC 8291). O ponto de encontro assina e entrega sem ler; copiado do Covil, onde está em uso. */
export async function cifrarAviso({ p256dh, auth }, objeto) {
  const deles = de64(p256dh), sal = crypto.getRandomValues(new Uint8Array(16)), eph = await novaChave(true), minha = de64(await publicaDe(eph));
  const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  const ikm = await hkdf(de64(auth), await dh(eph, await lerPublica(p256dh)), juntar(enc.encode('WebPush: info\0'), deles, minha), 32);
  const cek = await hkdf(sal, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), iv = await hkdf(sal, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), juntar(enc.encode(JSON.stringify(objeto)), new Uint8Array([2]))));
  const reg = new Uint8Array(4); new DataView(reg.buffer).setUint32(0, 4096);
  return juntar(sal, reg, new Uint8Array([minha.length]), minha, cifrado);
}
