"""Dentro da caixa do convidado não há rede. Esta ponte ouve em 127.0.0.1:3128 e leva cada ligação ao soquete rede.sock,
onde o núcleo confere o destino (SAIDAS, em convidado.mjs). Depois vira o programa pedido. Quando ele sai, ou o núcleo fecha o
terminal, a ponte encerra tudo o que ficou aqui dentro: sozinha, ela segurava a caixa aberta para sempre (vistoria de 25/12/2026).
"""
import os
import signal
import socket
import sys
import threading
import time


def levar(a, b):
    try:
        while True:
            d = a.recv(65536)
            if not d:
                break
            b.sendall(d)
    except OSError:
        pass
    try:
        b.shutdown(socket.SHUT_WR)
    except OSError:
        pass


def vigiar(programa):
    """O bwrap espera o último processo sair, e o `--die-with-parent` não alcançava o de dentro."""
    faltou = 0
    while faltou < 2 and os.getppid() == programa:
        time.sleep(1)
        try:
            with socket.socket(socket.AF_UNIX) as u:
                u.connect("/run/fay/rede.sock")
            faltou = 0
        except OSError:
            faltou += 1
    try:
        if __file__ == "/opt/fay/rede.py":  # só na caixa, de onde não se vê nenhum outro processo
            os.kill(-1, signal.SIGKILL)
    finally:
        os._exit(0)


os.closerange(3, os.sysconf("SC_OPEN_MAX"))
porta = socket.socket()
porta.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
porta.bind(("127.0.0.1", 3128))
porta.listen(64)
programa = os.getpid()
if os.fork():
    porta.close()
    for s in (signal.SIGPIPE, signal.SIGXFSZ):
        signal.signal(s, signal.SIG_DFL)
    os.execvp(sys.argv[1], sys.argv[1:])
# A ponte não pode segurar o terminal: ele não fecharia quando o Claude sai.
nada = os.open("/dev/null", os.O_RDWR)
for i in (0, 1, 2):
    os.dup2(nada, i)
threading.Thread(target=vigiar, args=(programa,), daemon=True).start()
while True:
    c, _ = porta.accept()
    try:
        u = socket.socket(socket.AF_UNIX)
        u.connect("/run/fay/rede.sock")
    except OSError:
        c.close()
        continue
    for x, y in ((c, u), (u, c)):
        threading.Thread(target=levar, args=(x, y), daemon=True).start()
