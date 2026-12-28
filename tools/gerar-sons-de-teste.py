"""Gera os sons que as provas de voz ouvem no lugar do microfone. Quem fala é a Dora: gravação de gente não entra neste repositório.
   ~/.local/share/fay/voz/bin/python tools/gerar-sons-de-teste.py"""
import os
from pathlib import Path
import numpy as np
import soundfile
from kokoro_onnx import Kokoro

RAIZ = Path(__file__).resolve().parent.parent
MODELOS = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share") / "fay/voz-modelos"
voz = Kokoro(str(MODELOS / "kokoro-v1.0.onnx"), str(MODELOS / "voices-v1.0.bin"))
TAXA = 24000


def montar(arquivo, dura, falas):
    """falas: (em que segundo começa, o que diz)"""
    som = np.zeros(int(dura * TAXA), dtype=np.float32)
    for quando, texto in falas:
        s, _ = voz.create(texto, voice="pf_dora", speed=1.0, lang="pt-br")
        s = s / max(1e-6, np.abs(s).max()) * 0.6
        i = int(quando * TAXA)
        assert i + len(s) <= len(som), texto
        som[i:i + len(s)] = s
    soundfile.write(str(RAIZ / "testes/som" / arquivo), som, TAXA, subtype="PCM_16")


montar("jardim.wav", 5.76, [(0.5, "Jardim, deixa o pincel mais macio.")])
montar("e-isso.wav", 13, [(0.6, "Deixa o pincel mais macio."), (4.4, "E o contorno da tela, mais fino."), (8.1, "É isso.")])
