"""A placa falha no meio da frase: ela é refeita no processador; outro erro segue sendo erro. Sem modelo de verdade."""
import io
import os
import sys
import types

sys.stdin = io.StringIO("")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "voz"))
import servico as s


class Falso:
    def __init__(self, erro=None):
        self.erro = erro

    def transcribe(self, som, **_):
        def anda():
            if self.erro:
                raise RuntimeError(self.erro)
            yield types.SimpleNamespace(text=" oi ", start=0, end=1, avg_logprob=0)
        return anda(), None


pedidos = []
s.ler_som = lambda a: a
s.carregar = lambda modelo, **onde: pedidos.append(onde["device"]) or Falso()
s._ouvir = (Falso("parallel_for failed: cudaErrorInvalidDevice: invalid device ordinal"), 3)
assert s.transcrever({"arquivo": "x"})["texto"] == "oi" and pedidos == ["cpu"]
s._ouvir = (Falso("som estragado"), 3)
try:
    s.transcrever({"arquivo": "x"})
    raise SystemExit("devia ter falhado")
except RuntimeError as e:
    assert str(e) == "som estragado" and pedidos == ["cpu"]
# Caiu no modelo leve: com a placa cheia fica nele; sobrou placa, o próximo microfone aberto volta ao bom.
s.livre_na_placa = lambda: 500
s.ouvir = lambda: pedidos.append("ouvir") or s._ouvir or (None, 3)
leve = s._ouvir = (Falso(), 1)
s.preparar({})
assert s._ouvir is leve
s.livre_na_placa = lambda: 4000
s.preparar({})
assert s._ouvir is None and pedidos[-1] == "ouvir"
s._ouvir = forte = (Falso(), 3)
s.preparar({})
assert s._ouvir is forte
s.saida.write("certo\n")
s.saida.flush()
