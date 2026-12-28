#!/usr/bin/env bash
# Põe a FAY no menu de aplicativos deste usuário. Roda direto desta pasta: atualizar é git pull e rodar de novo.
# Serve no Zorin (X11) e no Pop!_OS (COSMIC, Wayland). Não usa sudo: o que precisar dele aparece como comando para você rodar.
set -euo pipefail
[ "$(uname -s)" != Darwin ] || exec bash "$(dirname "$0")/instalar-mac.sh"
raiz="$(cd "$(dirname "$0")/.." && pwd)"
cd "$raiz"
export PATH="$HOME/.local/bin:$PATH"

# ---------- o que tem de haver antes ----------
falta=()
command -v python3 >/dev/null || falta+=(python3)
command -v ffmpeg >/dev/null || falta+=(ffmpeg)
command -v curl >/dev/null || falta+=(curl)
# O terminal embutido (node-pty) é compilado aqui: para Linux ele não vem pronto.
{ command -v g++ && command -v make; } >/dev/null || falta+=(build-essential)
[ -z "${WAYLAND_DISPLAY:-}" ] || command -v Xwayland >/dev/null || falta+=(xwayland)
if [ ${#falta[@]} -gt 0 ]; then
  echo "FALHA: falta instalar ${falta[*]}. Rode isto e depois este instalador de novo:"
  echo "  pkexec apt install -y ${falta[*]}"
  exit 1
fi
# O Vite pede 22.12; o Node do sistema no Pop!_OS é o 18, e o bom fica em ~/.local.
if ! node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 12) ? 0 : 1)' 2>/dev/null; then
  echo "FALHA: preciso do Node 22.12 ou mais novo, e achei $(node -v 2>/dev/null || echo nenhum). Para pôr o 24 só para você, sem sudo:"
  echo '  mkdir -p ~/.local/lib/nodejs ~/.local/bin && curl -fL https://nodejs.org/dist/latest-v24.x/$(curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | grep -o "node-v24[^ ]*linux-x64.tar.xz") | tar -xJ --strip-components=1 -C ~/.local/lib/nodejs && ln -sfn ~/.local/lib/nodejs/bin/{node,npm,npx} ~/.local/bin/'
  exit 1
fi

# ---------- o programa ----------
# O npm ci apaga o node_modules inteiro, e a FAY aberta roda de dentro dele: só quando as peças mudaram mesmo.
# Com ela aberta, para aqui: a rede caindo no meio do npm ci deixaria a FAY sem Electron. Processo de prova (FAY_DIR) não conta.
aberta=""
for p in /proc/[0-9]*; do
  [[ "$(readlink "$p/exe" 2>/dev/null)" == "$raiz/node_modules/electron/"* ]] || continue
  grep -qsz '^FAY_DIR=' "$p/environ" || { aberta=1; break; }
done
if node nucleo/versao.mjs pecas; then
  echo "As peças já são as certas."
  # A lista do npm não diz se o terminal embutido compilou: sem ele, o conferir.sh mandava voltar aqui, e aqui estava tudo certo.
  [ -f node_modules/node-pty/build/Release/pty.node ] || { echo "Falta compilar o terminal embutido."; npm rebuild node-pty; }
elif [ -n "$aberta" ]; then
  echo "FALHA: esta versão traz peças novas, e elas não se trocam com a FAY aberta. Nada foi mudado."
  echo "Num terminal fora da FAY, nesta pasta (ela espera quem está trabalhando, e diz se algum terminal não volta):"
  echo "  node tools/reiniciar.mjs --so-fechar && bash tools/instalar.sh"
  exit 1
else npm ci --no-fund --no-audit; fi
# O npm novo não roda sozinho o que a peça manda fazer ao instalar.
[ -f node_modules/node-pty/build/Release/pty.node ] || npm rebuild node-pty
[ -f node_modules/node-pty/build/Release/pty.node ] || { echo "FALHA: o terminal embutido (node-pty) não compilou. O motivo está acima."; exit 1; }
[ -x node_modules/electron/dist/electron ] || npx --no-install install-electron
npm run build
dados="${XDG_DATA_HOME:-$HOME/.local/share}"
mkdir -p "$dados/applications" "$HOME/.local/bin"
cat > "$dados/applications/fay.desktop" <<FIM
[Desktop Entry]
Type=Application
Name=FAY
Comment=Central das sessões do Claude Code
Exec="$raiz/app/fay"
Icon=$raiz/app/icone.png
Terminal=false
Categories=Development;
StartupWMClass=fay
FIM
update-desktop-database "$dados/applications" 2>/dev/null || true
if [ -e "$HOME/.local/bin/fay" ] && [ ! -L "$HOME/.local/bin/fay" ]; then echo "Atenção: já existe um ~/.local/bin/fay que não é meu. Não toquei nele."
else ln -sfn "$raiz/app/fay" "$HOME/.local/bin/fay"; fi

# ---------- o que é só do COSMIC ----------
if [[ "${XDG_CURRENT_DESKTOP:-}" == *COSMIC* ]]; then
  python3 tools/atalhos-cosmic.py "$raiz/app/fay" || echo "Atenção: os atalhos não entraram. Dá para criar à mão, em Teclado, Atalhos personalizados."
  # Lá os projetos moram na Área de trabalho. Se a lista já existe, é escolha do dono.
  pastas="${XDG_CONFIG_HOME:-$HOME/.config}/fay/pastas.json"
  mesa="$(xdg-user-dir DESKTOP 2>/dev/null || true)"
  if [ ! -e "$pastas" ]; then
    mkdir -p -m 700 "$(dirname "$pastas")"
    python3 - "$pastas" "$mesa" "$HOME/Área de trabalho" <<'PY'
import json, os, sys
arquivo, *candidatas = sys.argv[1:]
casa = os.path.realpath(os.path.expanduser("~"))
pastas = [p for i, p in enumerate(candidatas) if p and os.path.isdir(p) and os.path.realpath(p) != casa and p not in candidatas[:i]]
with open(arquivo, "w", encoding="utf-8") as f:
    json.dump(pastas, f, ensure_ascii=False)
print("Projetos também em: " + (", ".join(pastas) or "nenhuma outra pasta"))
PY
  fi
fi
# ---------- as memórias, para quem tem mais de um computador ----------
grep -qs '"memorias"' "${XDG_CONFIG_HOME:-$HOME/.config}/fay/enderecos.json" && { node tools/memorias.mjs ligar || echo "Atenção: a memória comum aos dois computadores não ligou. Depois do gh auth login, rode: node tools/memorias.mjs ligar"; }
echo
echo "Instalada: procure por FAY no menu, ou rode: fay"
echo
bash tools/conferir.sh || true
