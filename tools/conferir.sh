#!/usr/bin/env bash
# Diz o que está pronto e o que falta neste computador, com o comando de cada falta. Só olha; não muda nada.
raiz="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="$HOME/.local/bin:$HOME/.opencode/bin:$PATH"
dados="${XDG_DATA_HOME:-$HOME/.local/share}/fay"
hub="${HF_HOME:-$HOME/.cache/huggingface}/hub"
ruim=0
ok() { echo "ok       $1"; }
nao() { echo "FALTA    $1"; [ -z "${2:-}" ] || echo "         $2"; ruim=1; }
talvez() { echo "opcional $1"; [ -z "${2:-}" ] || echo "         $2"; }

echo "== Programa =="
[ -x "$raiz/node_modules/electron/dist/electron" ] && [ -f "$raiz/web/dist/index.html" ] && ok "a janela" || nao "a janela" "bash tools/instalar.sh"
ls "$raiz"/node_modules/node-pty/build/Release/pty.node >/dev/null 2>&1 && ok "os terminais" || nao "os terminais (node-pty não compilou)" "pkexec apt install -y build-essential && bash tools/instalar.sh"
if [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)" = 1 ] && [ ! -e /etc/apparmor.d/fay ]; then
  nao "licença para a janela abrir (o sistema bloqueia o isolamento do Electron)" "pkexec bash '$raiz/tools/liberar-janela.sh'"
else ok "o isolamento da janela"; fi
command -v bwrap >/dev/null && ok "o isolamento do convidado" || talvez "o isolamento do convidado (para chamar alguém para um projeto)" "pkexec apt install -y bubblewrap"
if command -v claude >/dev/null; then ok "o Claude Code"; else nao "o Claude Code" "curl -fsSL https://claude.ai/install.sh | bash   e depois: claude"; fi
echo "== Voz =="
command -v ffmpeg >/dev/null && ok "o ffmpeg" || nao "o ffmpeg" "pkexec apt install -y ffmpeg"
modelos() { ls -d "$hub/models--$1"/snapshots/*/ >/dev/null 2>&1; }
[ -x "$dados/voz/bin/python" ] && [ -s "$dados/voz-modelos/kokoro-v1.0.onnx" ] && modelos Systran--faster-whisper-small && ok "ouvir e a voz da Dora" || nao "ouvir e a voz da Dora" "bash tools/instalar-voz.sh"
command -v nvidia-smi >/dev/null && ok "a placa NVIDIA, para ouvir mais rápido" || talvez "placa NVIDIA: sem ela, ouvir usa o modelo menor, no processador"

echo "== Com a FAY atrás de outro programa =="
if [ -n "${WAYLAND_DISPLAY:-}" ]; then
  command -v Xwayland >/dev/null && ok "o anel por cima (XWayland)" || nao "o anel por cima" "pkexec apt install -y xwayland"
  atalhos="${XDG_CONFIG_HOME:-$HOME/.config}/cosmic/com.system76.CosmicSettings.Shortcuts/v1/custom"
  grep -qs -- '--acao=voz' "$atalhos" && ok "Ctrl+Alt+Espaço e Ctrl+Alt+G" || nao "Ctrl+Alt+Espaço e Ctrl+Alt+G" "python3 tools/atalhos-cosmic.py \"$raiz/app/fay\""
  if grep -qs '^Nitro' /sys/class/dmi/id/product_name; then
    grep -qs XF86Presentation "$atalhos" && ok "a tecla Nitro" || nao "a tecla Nitro" "python3 tools/atalhos-cosmic.py \"$raiz/app/fay\""
  fi
  python3 -c 'import importlib.util as u, sys; s = u.spec_from_file_location("t", sys.argv[1]); m = u.module_from_spec(s); s.loader.exec_module(m); sys.exit(not m.abrir({}))' "$raiz/app/tecla.py" 2>/dev/null \
    && ok "o Ctrl da direita" || talvez "o Ctrl da direita como botão dela" "pkexec bash '$raiz/tools/liberar-tecla.sh'   (explica o risco e pergunta antes)"
else ok "atalhos e Ctrl da direita (X11)"; fi
echo
[ $ruim = 0 ] && echo "Tudo pronto." || echo "Falta o que está marcado acima."
exit $ruim
