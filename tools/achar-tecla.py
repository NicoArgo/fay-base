#!/usr/bin/env python3
"""Descobre se uma tecla especial (o Fn) avisa o computador quando é apertada.

    sudo python3 tools/achar-tecla.py            procura no teclado K600 (258a:0049)
    sudo python3 tools/achar-tecla.py 3554:f555  em outro

Só lê, por 15 s, o que o teclado manda. Letra, número e pontuação saem como "tecla comum", sem dizer qual.
O resultado fica na tela e em /tmp/fay-tecla.txt, legível por todos: não tem nada digitado nele.
"""
import glob, os, select, struct, sys, time

ALVO = (sys.argv[1] if len(sys.argv) > 1 else "258a:0049").upper().split(":")
COMUNS_HID, COMUNS_EV = range(0x04, 0x39), set(range(2, 15)) | set(range(16, 29)) | set(range(30, 42)) | set(range(43, 54)) | {57, 86, 89}
EVENTO = struct.Struct("llHHi")


def ler(p):
    try:
        with open(p) as f:
            return f.read()
    except OSError:
        return ""


def achar():
    marca = f"{int(ALVO[0], 16):08X}:{int(ALVO[1], 16):08X}"
    for d in sorted(glob.glob("/sys/class/hidraw/hidraw*")):
        if marca in ler(d + "/device/uevent").upper():
            yield "canal " + os.path.basename(d), "/dev/" + os.path.basename(d), "hid"
    for d in sorted(glob.glob("/sys/class/input/event*")):
        if (ler(d + "/device/id/vendor").strip().upper(), ler(d + "/device/id/product").strip().upper()) == tuple(ALVO):
            yield ler(d + "/device/name").strip(), "/dev/input/" + os.path.basename(d), "evento"


def traduzir(tipo, primeiro, b):
    """Linhas a mostrar; nunca diz qual foi a tecla comum."""
    if tipo == "evento":
        saida = []
        for i in range(0, len(b) - EVENTO.size + 1, EVENTO.size):
            _, _, t, codigo, valor = EVENTO.unpack_from(b, i)
            if t == 1 and valor < 2:
                saida.append(("tecla comum" if codigo in COMUNS_EV else f"tecla {codigo}") + (" desceu" if valor else " subiu"))
        return saida
    if primeiro:  # teclado simples: modificadores, reserva e até seis teclas
        teclas = ["comum" if k in COMUNS_HID else f"{k:#04x}" for k in b[2:8] if k]
        return [f"modificadores {b[0]:08b}, teclas: {' '.join(teclas) or 'nenhuma'}"]
    if b and b[0] == 4:  # mapa de teclas em bits: diria o que foi digitado
        return ["mapa de teclas mudou"]
    if b and b[0] == 7:  # mouse embutido
        return []
    return ["relatório " + b.hex(" ")]


def main():
    fontes = list(achar())
    if not fontes:
        sys.exit("Não achei o teclado " + ":".join(ALVO) + ". Ele está ligado?")
    abertos = {}
    hids = 0
    for nome, caminho, tipo in fontes:
        try:
            abertos[os.open(caminho, os.O_RDONLY | os.O_NONBLOCK)] = (nome, tipo, tipo == "hid" and hids == 0)
        except PermissionError:
            sys.exit("Falta permissão. Rode com sudo.")
        hids += tipo == "hid"
    print("Aperte e solte SÓ a tecla Fn, umas cinco vezes, devagar. São 15 segundos.\n", flush=True)
    linhas, comeco = [], time.time()
    while (resta := comeco + 15 - time.time()) > 0:
        for fd in select.select(list(abertos), [], [], resta)[0]:
            nome, tipo, primeiro = abertos[fd]
            try:
                b = os.read(fd, 4096)
            except OSError:
                continue
            for t in traduzir(tipo, primeiro, b):
                linhas.append(f"{time.time() - comeco:5.1f} s  {nome}: {t}")
                print(linhas[-1], flush=True)
    fim = f"{len(linhas)} avisos do teclado." if linhas else "Nada chegou: o Fn fica dentro do teclado, e o computador não tem como vê-lo."
    print("\n" + fim)
    # Pasta de todos e rodando como administrador: tira o que houver antes e cria novo, sem seguir atalho plantado.
    destino = "/tmp/fay-tecla.txt"
    if os.path.lexists(destino):
        os.unlink(destino)
    with os.fdopen(os.open(destino, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o644), "w") as f:
        f.write("\n".join([*(n + " " + c for n, c, _ in fontes), *linhas, fim]) + "\n")


if __name__ == "__main__":
    main()
