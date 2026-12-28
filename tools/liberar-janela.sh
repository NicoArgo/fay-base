#!/usr/bin/env bash
# Só se tools/conferir.sh pedir: o Ubuntu 24.04 e derivados podem barrar o isolamento do Electron, e a janela não abre.
# Libera isso para o Electron desta pasta, e só para ele.   pkexec bash "$PWD/tools/liberar-janela.sh"
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo 'Rode na pasta da FAY: pkexec bash "$PWD/tools/liberar-janela.sh"'; exit 1; }
raiz="$(cd "$(dirname "$0")/.." && pwd)"
cat > /etc/apparmor.d/fay <<FIM
abi <abi/4.0>,
include <tunables/global>
profile fay "$raiz/node_modules/electron/dist/electron" flags=(unconfined) {
  userns,
}
FIM
apparmor_parser -r /etc/apparmor.d/fay
echo "Liberado: abra a FAY."
