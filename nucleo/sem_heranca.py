"""Vira o programa pedido, sem os descritores que vieram do núcleo. O node-pty não os fecha: cada terminal novo nascia com o comando
dos que já estavam abertos, e pela caixa do convidado isso era um caminho para os do dono (vistoria de 25/12/2026).
"""
import os
import signal
import sys

if sys.platform == "darwin":
    # Lá o limite pode vir sem teto, e fechar um a um não acabaria: só os que estão abertos.
    for d in os.listdir("/dev/fd"):
        try:
            if int(d) > 2:
                os.close(int(d))
        except OSError:
            pass
else:
    os.closerange(3, os.sysconf("SC_OPEN_MAX"))
# O Python nasce ignorando estes dois, e isso atravessa o exec: `yes | head` não acabaria.
for s in (signal.SIGPIPE, signal.SIGXFSZ):
    signal.signal(s, signal.SIG_DFL)
try:
    os.execvp(sys.argv[1], sys.argv[1:])
except OSError as e:
    print(f"Não abriu {sys.argv[1]}: {e.strerror}", file=sys.stderr)
    sys.exit(1)
