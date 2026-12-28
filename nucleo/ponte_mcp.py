"""Liga o Claude Code (entrada e saída padrão) ao núcleo da FAY (soquete). Só repassa linhas.

Em Python, e não em Node, pelo peso: há uma por sessão aberta.
"""
import os
import socket
import sys
import threading

s = socket.socket(socket.AF_UNIX)
s.connect(sys.argv[1])
s.sendall(sys.argv[2].encode() + b"\n")


def descer():
    while True:
        b = s.recv(65536)
        if not b:
            os._exit(0)
        os.write(1, b)


threading.Thread(target=descer, daemon=True).start()
while True:
    b = os.read(0, 65536)
    if not b:
        break
    s.sendall(b)
