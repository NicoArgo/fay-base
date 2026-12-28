#!/bin/bash
# Instala a FAY no Mac com chip Apple: confere o que falta, monta ~/Applications/FAY.app e a deixa pronta para abrir.
# Atualizar é git pull e rodar de novo. Não usa sudo: o que precisar da sua senha aparece como comando para você rodar.
# Escrito para o bash 3.2, que é o do Mac.
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd -P)"
cd "$raiz"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:$PATH"
app="$HOME/Applications/FAY.app"

[ "$(uname -s)" = Darwin ] || { echo "FALHA: este instalador é do Mac. No Linux: bash tools/instalar.sh"; exit 1; }
[ "$(uname -m)" = arm64 ] || { echo "FALHA: só preparei para Mac com chip Apple (M1 em diante). Se o seu é um, abra o Terminal sem o Rosetta."; exit 1; }

# ---------- o que tem de haver antes ----------
if ! xcode-select -p >/dev/null 2>&1; then
  echo "Faltam as ferramentas de linha de comando da Apple (git e python3). Rode isto, aceite na janela que abrir, espere acabar e volte aqui:"
  echo "  xcode-select --install"
  exit 1
fi
if ! command -v ffmpeg >/dev/null; then
  if command -v brew >/dev/null; then echo "Instalando o ffmpeg pelo Homebrew."; brew install ffmpeg
  else
    echo "Falta o ffmpeg, e ele vem pelo Homebrew. Instale o Homebrew (ele pede a sua senha) e rode este instalador de novo:"
    echo '  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"'
    exit 1
  fi
fi
node_serve() { node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 12) ? 0 : 1)' 2>/dev/null; }
if ! node_serve; then
  echo "Instalando o Node 24 só para você, em ~/.local"
  t="$(mktemp -d)"; de=https://nodejs.org/dist/latest-v24.x
  curl -fsSL "$de/SHASUMS256.txt" -o "$t/somas"
  linha="$(grep 'darwin-arm64.tar.gz$' "$t/somas")"; arquivo="${linha##* }"
  curl -fL "$de/$arquivo" -o "$t/$arquivo"
  (cd "$t" && echo "$linha" | shasum -a 256 -c - >/dev/null) || { echo "FALHA: o Node baixado não confere com a soma publicada."; rm -rf "$t"; exit 1; }
  mkdir -p "$HOME/.local/lib/nodejs" "$HOME/.local/bin"
  tar -xzf "$t/$arquivo" --strip-components=1 -C "$HOME/.local/lib/nodejs"; rm -rf "$t"
  for n in node npm npx; do ln -sfn "$HOME/.local/lib/nodejs/bin/$n" "$HOME/.local/bin/$n"; done
  hash -r
  node_serve || { echo "FALHA: o Node não abriu. Rode: ~/.local/bin/node -v"; exit 1; }
fi

# ---------- o programa ----------
# A FAY aberta usa as peças desta pasta: trocá-las por baixo derrubaria os terminais.
aberta() { ps -axww -o command= | grep -F "$app/Contents/" | grep -vF 'grep -F' | grep -q .; }
if node nucleo/versao.mjs pecas; then echo "As peças já são as certas."
elif aberta; then
  echo "FALHA: esta versão traz peças novas, e elas não se trocam com a FAY aberta. Nada foi mudado."
  echo "No Terminal, nesta pasta (ela espera quem está trabalhando, e diz se algum terminal não volta):"
  echo "  node tools/reiniciar.mjs --so-fechar && bash tools/instalar-mac.sh"
  exit 1
else npm ci --no-fund --no-audit; fi
# O terminal embutido já vem pronto para o Mac, mas o ajudante dele chega sem licença de execução ("posix_spawnp failed").
pronto=node_modules/node-pty/prebuilds/darwin-arm64
[ -f "$pronto/pty.node" ] || { echo "FALHA: o terminal embutido (node-pty) não veio. Apague a pasta node_modules e rode de novo."; exit 1; }
chmod +x "$pronto/spawn-helper"
node -e 'const p = require("node-pty").spawn("/bin/echo", ["ok"], {}); p.onExit(({ exitCode }) => process.exit(exitCode))' || { echo "FALHA: o terminal embutido não abriu. O motivo está acima."; exit 1; }
[ -d node_modules/electron/dist/Electron.app ] || npx --no-install install-electron
npm run build

# ---------- o aplicativo ----------
# O FAY.app é o Electron com outro nome e outro ícone, e abre o código desta pasta. Só se refaz quando algo dele muda: a cada
# assinatura nova o Mac pode perguntar de novo pelo microfone.
receita="$(cat node_modules/electron/package.json app/mac/main.js app/icone.png tools/instalar-mac.sh | shasum -a 256 | cut -d' ' -f1) $raiz"
if [ "$(cat "$app/Contents/Resources/receita" 2>/dev/null || true)" = "$receita" ]; then echo "O FAY.app já é o certo."
elif aberta; then
  echo "FALHA: o aplicativo precisa ser refeito, e a FAY está aberta. Feche assim e rode de novo:"
  echo "  node tools/reiniciar.mjs --so-fechar && bash tools/instalar-mac.sh"
  exit 1
else
  if [ -e "$app" ] && [ ! -f "$app/Contents/Resources/receita" ]; then echo "FALHA: já existe um $app que não é meu. Não toquei nele."; exit 1; fi
  obra="$(mktemp -d)"; novo="$obra/FAY.app"; dentro="$novo/Contents"
  cp -R node_modules/electron/dist/Electron.app "$novo"
  mv "$dentro/MacOS/Electron" "$dentro/MacOS/FAY"
  rm -f "$dentro/Resources/default_app.asar"
  mkdir -p "$dentro/Resources/app"
  cp app/mac/main.js "$dentro/Resources/app/main.js"
  node -e 'const fs = require("fs"), p = process.argv; fs.writeFileSync(p[1] + "/package.json", JSON.stringify({ name: "fay", productName: "FAY", version: require(p[2] + "/package.json").version, main: "main.js" })); fs.writeFileSync(p[1] + "/onde.json", JSON.stringify({ raiz: p[2], node: require("path").dirname(p[3]) }))' "$dentro/Resources/app" "$raiz" "$(command -v node)"
  mkdir "$obra/fay.iconset"
  for l in 16 32 128 256 512; do
    sips -z $l $l app/icone.png --out "$obra/fay.iconset/icon_${l}x${l}.png" >/dev/null
    sips -z $((l * 2)) $((l * 2)) app/icone.png --out "$obra/fay.iconset/icon_${l}x${l}@2x.png" >/dev/null
  done
  iconutil -c icns "$obra/fay.iconset" -o "$dentro/Resources/fay.icns"
  por() { plutil -replace "$1" -string "$2" "$dentro/Info.plist"; }
  por CFBundleExecutable FAY; por CFBundleName FAY; por CFBundleDisplayName FAY; por CFBundleIdentifier local.fay.central; por CFBundleIconFile fay.icns
  por NSMicrophoneUsageDescription "A Fay ouve o que você fala para mandar ao terminal certo. O som é reconhecido neste computador."
  por NSAudioCaptureUsageDescription "A Fay grava o som do computador só quando você grava a tela."
  plutil -remove ElectronAsarIntegrity "$dentro/Info.plist" 2>/dev/null || true
  printf '%s' "$receita" > "$dentro/Resources/receita"
  codesign --force --deep --sign - "$novo" 2>/dev/null || { echo "FALHA: não consegui assinar o aplicativo."; rm -rf "$obra"; exit 1; }
  codesign --verify --deep "$novo" || { echo "FALHA: a assinatura do aplicativo não confere."; rm -rf "$obra"; exit 1; }
  mkdir -p "$HOME/Applications"; rm -rf "$app"; mv "$novo" "$app"; rm -rf "$obra"
  echo "Montei $app"
fi
echo
command -v claude >/dev/null || { echo "Falta o Claude Code, com a sua conta. Rode:"; echo "  curl -fsSL https://claude.ai/install.sh | bash"; echo "  ~/.local/bin/claude     (abra uma vez, entre na conta e feche)"; echo; }
[ -x "$HOME/.local/share/fay/voz/bin/python" ] || { echo "Para ela ouvir e falar (uns 2 GB): bash tools/instalar-voz.sh"; echo; }
echo "Instalada. Abra pelo Spotlight, procurando FAY, ou rode: open \"$app\""
