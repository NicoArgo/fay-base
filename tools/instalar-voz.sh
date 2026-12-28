#!/usr/bin/env bash
# Instala a voz local: o ambiente Python e os modelos, em ~/.local/share/fay e no cache do Hugging Face. Serve no Linux e no Mac, e pode
# rodar de novo: pula o que já existe. No Linux com placa NVIDIA são uns 5 GB; sem ela, e no Mac, uns 2 GB.
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd)"
base="${XDG_DATA_HOME:-$HOME/.local/share}/fay"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:$PATH"
mac=nao; [ "$(uname -s)" = Darwin ] && mac=sim
placa=sim; command -v nvidia-smi >/dev/null || placa=nao
command -v ffmpeg >/dev/null || { echo "FALHA: falta o ffmpeg. Rode: $([ $mac = sim ] && echo 'brew install ffmpeg' || echo 'pkexec apt install -y ffmpeg')"; exit 1; }
confere() { if command -v sha256sum >/dev/null; then sha256sum -c --status; else shasum -a 256 -c --status; fi; }
mkdir -p "$base/voz-modelos"
livre=$(( $(df -Pk "$base" | awk 'NR == 2 { print $4 }') / 1048576 ))
if [ -x "$base/voz/bin/python" ]; then precisa=2; elif [ $placa = sim ]; then precisa=7; else precisa=4; fi
[ "$livre" -ge "$precisa" ] || { echo "FALHA: há $livre GB livres e a voz pede $precisa. Libere espaço e rode de novo."; exit 1; }
if ! command -v uv >/dev/null; then
  echo "Instalando o uv, que cuida dos ambientes Python, em ~/.local/bin"
  curl -LsSf https://astral.sh/uv/0.13.10/install.sh | UV_INSTALL_DIR="$HOME/.local/bin" UV_NO_MODIFY_PATH=1 sh
fi

echo "== Ouvir e a Dora =="
[ -x "$base/voz/bin/python" ] || uv venv -q --python 3.12 "$base/voz"
# As bibliotecas da NVIDIA são mais de 1 GB, e só existem para quem tem a placa.
pecas="$(mktemp)"; if [ $placa = sim ]; then cat "$raiz/voz/requisitos.txt"; else grep -v '^nvidia-' "$raiz/voz/requisitos.txt"; fi > "$pecas"
uv pip install -q --python "$base/voz/bin/python" -r "$pecas"; rm -f "$pecas"
origem=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
baixar() { # nome, tamanho exato e soma: cortado ou trocado na origem não passa por pronto
  local f="$base/voz-modelos/$1"
  [ "$(wc -c < "$f" 2>/dev/null | tr -d ' ' || true)" = "$2" ] && return 0
  curl -fL --retry 3 -o "$f.parte" "$origem/$1"
  echo "$3  $f.parte" | confere || { rm -f "$f.parte"; echo "FALHA: $1 não é o arquivo esperado (tamanho ou soma)"; exit 1; }
  mv "$f.parte" "$f"
}
baixar kokoro-v1.0.onnx 325532387 7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5
baixar voices-v1.0.bin 28214398 bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d
# Baixados já: na primeira frase, o prazo de um minuto venceria no meio do download.
"$base/voz/bin/python" - "$raiz/voz" $placa <<'PY'
import sys
sys.path.insert(0, sys.argv[1])
from faster_whisper.utils import download_model
from versoes import VERSOES
# O modelo grande só serve com a placa: no processador ele leva mais que a própria fala.
for m in ("Systran/faster-whisper-small",) + (("mobiuslabsgmbh/faster-whisper-large-v3-turbo",) if sys.argv[2] == "sim" else ()):
    try:
        download_model(m, revision=VERSOES[m], local_files_only=True)
    except Exception:
        print("baixando " + m, flush=True)
        download_model(m, revision=VERSOES[m])
PY

echo "Voz pronta. Se a FAY estava aberta, reinicie o núcleo nas Preferências."
