// O que o FAY.app do Mac abre: só acerta o caminho dos programas e entrega à pasta da FAY, dita em onde.json pelo instalador.
const path = require('node:path'), os = require('node:os');
const { raiz, node } = require('./onde.json');
// Aberta pelo Finder, a FAY não herda o PATH do terminal, e o Claude, o Node e o ffmpeg moram nestes lugares.
const lugares = [path.join(os.homedir(), '.local/bin'), path.join(os.homedir(), '.opencode/bin'), node, '/opt/homebrew/bin', '/usr/local/bin'];
process.env.PATH = [...new Set([...lugares, ...(process.env.PATH || '/usr/bin:/bin:/usr/sbin:/sbin').split(':')])].filter(Boolean).join(':');
// Sem isto o terminal aberto pelo Finder escreve acento errado.
process.env.LANG ||= 'pt_BR.UTF-8';
delete process.env.ELECTRON_RUN_AS_NODE;
require(path.join(raiz, 'app/main.cjs'));
