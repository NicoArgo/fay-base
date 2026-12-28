// O celular como máquina extra: um terminal da FAY que entra no Termux por SSH, só com chave, e se liga sozinho (nucleo/termux.mjs).
//   node tools/ligar-termux.mjs                    cria a chave e mostra o que colar no Termux
//   node tools/ligar-termux.mjs <usuario> <ip>     confere a entrada, prepara o Termux para ficar alcançável e acrescenta "Celular"
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { criarPastas } from '../nucleo/caminhos.mjs';
import { CHAVE, argsDoSsh, gravarMaquina, lerMaquina, roteadores } from '../nucleo/termux.mjs';

const [usuario, ip] = process.argv.slice(2), ler = (n) => readFileSync(new URL('./termux/' + n, import.meta.url));
if (!existsSync(CHAVE)) {
  mkdirSync(path.dirname(CHAVE), { recursive: true, mode: 0o700 });
  execFileSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'fay', '-f', CHAVE]);
}
if (!usuario || !ip) {
  console.log(`No Termux, cole:\n\npkg install -y openssh\nmkdir -p ~/.ssh && chmod 700 ~/.ssh && echo '${readFileSync(CHAVE + '.pub', 'utf8').trim()}' >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys\nsshd\nwhoami\n\nDepois, aqui: node tools/ligar-termux.mjs <usuario> <ip>`);
  process.exit(0);
}
// Sem isto, um "-o..." no lugar do nome viraria opção do ssh.
if (!/^[a-z_][a-z0-9_-]*$/i.test(usuario) || !/^[a-z0-9][a-z0-9.-]*$/i.test(ip)) { console.error('Usuário ou IP inválido.'); process.exit(1); }
const noCelular = (comando, input = '', timeout = 20000) => spawnSync('ssh', [...argsDoSsh, '-o', 'BatchMode=yes', `${usuario}@${ip}`, comando], { encoding: 'utf8', timeout, input });
const morrer = (que, r) => { console.error(`FALHA: ${que}\n${(r.stderr || String(r.error ?? '')).trim()}`); process.exit(1); };
let r = noCelular('echo entrou; uname -m');
if (r.status !== 0 || !r.stdout.includes('entrou')) morrer('não entrei no celular. Confira: Termux aberto com sshd rodando, mesmo Wi-Fi, chave colada.', r);
const [roteador] = roteadores(); if (!roteador) { console.error('FALHA: não achei o roteador desta rede, e é por ele que a FAY sabe que está em casa.'); process.exit(1); }
r = noCelular('mkdir -p ~/.local/bin && cat > ~/.local/bin/fay-ligar', ler('fay-ligar')); if (r.status !== 0) morrer('não gravei o roteiro no celular.', r);
r = noCelular('sh -s', ler('preparar.sh'), 150000); if (r.status !== 0) morrer('o Termux não aceitou o preparo.', r);
criarPastas(); gravarMaquina({ usuario, ip, roteador, sozinho: lerMaquina()?.sozinho !== false });
console.log('ok: o celular se deixa achar sozinho, e a FAY abre o terminal dele quando ele estiver nesta rede.');
