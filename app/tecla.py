#!/usr/bin/env python3
"""O Ctrl da direita como botão da FAY, mesmo com ela atrás de outra janela.

No X11 pergunta ao servidor. No Wayland ninguém conta, e ele lê o teclado direto, se o dono tiver liberado
(tools/liberar-tecla.sh).

Observa sem tomar a tecla: Ctrl+C e os outros atalhos seguem iguais em todo programa. Das outras teclas só interessa que
alguma foi apertada junto; qual foi não é guardado nem dito. Escreve uma palavra por linha:
    pronto    observando
    toque     apertou e soltou, sozinho
    segurou   está segurando, sozinho
    soltou    soltou depois de segurar
    junto     era atalho: outra tecla ou o mouse entrou depois de "segurou"
Sai quando quem o abriu fecha a entrada.
"""
import ctypes as c
import os
import re
import select
import struct
import sys
import time

SEGURAR = 0.25  # s: um toque dura uns 0,1; mais que isto já é segurar


PRESA = 30  # s: embaixo há mais tempo que isto não é gente segurando


def acompanhada(embaixo, agora):
    """Há outra tecla embaixo de verdade? O teclado virtual da mesa digitalizadora deixou um Ctrl+Y sem soltar, e todo Ctrl
    da direita virava atalho (23/12/2026)."""
    return any(agora - desde < PRESA for desde in embaixo.values())


class Tecla:
    """Decide o que foi. Pura: a hora entra por fora."""

    def __init__(self, diz):
        self.diz, self.desde, self.seguro = diz, None, False

    def desceu(self, agora, acompanhada=False):
        self.desde, self.seguro = (None if acompanhada else agora), False

    def outra(self):
        if self.seguro:
            self.diz("junto")
        self.desde, self.seguro = None, False

    def subiu(self, agora):
        self.tempo(agora)
        if self.desde is not None:
            self.diz("soltou" if self.seguro else "toque")
        self.desde, self.seguro = None, False

    def tempo(self, agora):
        if self.desde is not None and not self.seguro and agora - self.desde >= SEGURAR:
            self.seguro = True
            self.diz("segurou")

    def falta(self, agora):
        return None if self.desde is None or self.seguro else max(0, self.desde + SEGURAR - agora)


class Mascara(c.Structure):
    _fields_ = [("aparelho", c.c_int), ("tamanho", c.c_int), ("bits", c.POINTER(c.c_ubyte))]


class Cookie(c.Structure):
    _fields_ = [("tipo", c.c_int), ("serie", c.c_ulong), ("enviado", c.c_int), ("tela", c.c_void_p), ("extensao", c.c_int), ("evento", c.c_int), ("cookie", c.c_uint), ("dados", c.c_void_p)]


class Evento(c.Union):
    _fields_ = [("tipo", c.c_int), ("cookie", Cookie), ("espaco", c.c_long * 24)]


class Cru(c.Structure):
    _fields_ = [("tipo", c.c_int), ("serie", c.c_ulong), ("enviado", c.c_int), ("tela", c.c_void_p), ("extensao", c.c_int), ("evento", c.c_int), ("hora", c.c_ulong), ("aparelho", c.c_int), ("origem", c.c_int), ("detalhe", c.c_int)]


CTRL_DIREITA = 97
UM = struct.Struct("llHHi")  # hora (dois), tipo, código, valor


def aparelhos(lista="/proc/bus/input/devices"):
    """Os /dev/input/event* de teclado e de mouse."""
    with open(lista, encoding="utf-8", errors="replace") as f:
        quem = re.findall(r"^H: Handlers=(.*)$", f.read(), re.M)
    return {"/dev/input/" + e: "kbd" in h.split() for h in quem if re.search(r"\b(kbd|mouse\d+)\b", h) for e in re.findall(r"\bevent\d+\b", h)}


def abrir(abertos):
    """Abre o que apareceu desde a última vez. Devolve se há algum teclado."""
    for caminho, teclado in aparelhos().items():
        if caminho not in abertos:
            try:
                abertos[caminho] = (os.open(caminho, os.O_RDONLY | os.O_NONBLOCK), teclado)
            except OSError:
                pass  # não liberado
    return any(teclado for _, teclado in abertos.values())


def ler_direto(diz, abertos, procurar=lambda a: None, entrada=0):
    t, embaixo, vez = Tecla(diz), {}, time.monotonic()
    diz("pronto")
    while True:
        agora = time.monotonic()
        if agora - vez > 5:  # teclado sem fio que acordou ou foi trocado
            procurar(abertos)
            vez = agora
        falta = t.falta(agora)
        prontos = select.select([entrada, *(fd for fd, _ in abertos.values())], [], [], 5 if falta is None else falta)[0]
        if entrada in prontos and not os.read(entrada, 64):
            return
        t.tempo(time.monotonic())
        for caminho, (fd, _) in list(abertos.items()):
            if fd not in prontos:
                continue
            try:
                dados = os.read(fd, UM.size * 64)
            except BlockingIOError:
                continue
            except OSError:
                dados = b""
            if not dados:  # desligado: a tecla que estava embaixo não vai subir
                os.close(fd)
                del abertos[caminho]
                embaixo.clear()
                t.outra()
                continue
            for _, _, tipo, qual, valor in UM.iter_unpack(dados[: len(dados) // UM.size * UM.size]):
                if tipo != 1 or valor == 2:  # só tecla, e a repetição não conta
                    continue
                if qual == CTRL_DIREITA:
                    t.desceu(time.monotonic(), acompanhada(embaixo, time.monotonic())) if valor else t.subiu(time.monotonic())
                elif valor:
                    embaixo[qual] = time.monotonic()
                    t.outra()
                else:
                    embaixo.pop(qual, None)


def main():
    if os.environ.get("WAYLAND_DISPLAY"):
        # Pelo XWayland a tecla só chegaria com uma janela X na frente: diria "pronto" e não funcionaria.
        abertos = {}
        if not abrir(abertos):
            sys.exit("teclado não liberado")
        return ler_direto(lambda p: print(p, flush=True), abertos, abrir)
    x, xi = c.CDLL("libX11.so.6"), c.CDLL("libXi.so.6")
    x.XOpenDisplay.restype = c.c_void_p
    x.XDefaultRootWindow.restype = c.c_ulong
    x.XDefaultRootWindow.argtypes = x.XConnectionNumber.argtypes = x.XPending.argtypes = x.XFlush.argtypes = [c.c_void_p]
    x.XKeysymToKeycode.argtypes, x.XKeysymToKeycode.restype = [c.c_void_p, c.c_ulong], c.c_ubyte
    x.XQueryExtension.argtypes = [c.c_void_p, c.c_char_p] + [c.POINTER(c.c_int)] * 3
    x.XNextEvent.argtypes = x.XGetEventData.argtypes = x.XFreeEventData.argtypes = [c.c_void_p, c.c_void_p]
    x.XQueryKeymap.argtypes = [c.c_void_p, c.c_char * 32]
    xi.XIQueryVersion.argtypes = [c.c_void_p, c.POINTER(c.c_int), c.POINTER(c.c_int)]
    xi.XISelectEvents.argtypes = [c.c_void_p, c.c_ulong, c.POINTER(Mascara), c.c_int]
    d = x.XOpenDisplay(None)
    if not d:
        sys.exit("sem X11")
    op, a, b = c.c_int(), c.c_int(), c.c_int()
    dois, zero = c.c_int(2), c.c_int(0)
    if not x.XQueryExtension(d, b"XInputExtension", op, a, b) or xi.XIQueryVersion(d, dois, zero):
        sys.exit("sem XInput 2")
    minha = x.XKeysymToKeycode(d, 0xFFE4)  # Control_R
    if not minha:
        sys.exit("teclado sem Ctrl da direita")
    DESCE, SOBE, MOUSE = 13, 14, 15
    bits = (c.c_ubyte * 4)()
    for e in (DESCE, SOBE, MOUSE):
        bits[e >> 3] |= 1 << (e & 7)
    xi.XISelectEvents(d, x.XDefaultRootWindow(d), Mascara(1, 4, bits), 1)  # 1: todos os aparelhos principais
    x.XFlush(d)

    def diz(p):
        print(p, flush=True)

    t, ev, fd, embaixo = Tecla(diz), Evento(), x.XConnectionNumber(d), {}
    diz("pronto")
    while True:
        if not x.XPending(d):
            prontos = select.select([fd, 0], [], [], t.falta(time.monotonic()))[0]
            if 0 in prontos and not os.read(0, 64):
                return
        t.tempo(time.monotonic())
        while x.XPending(d):
            x.XNextEvent(d, c.byref(ev))
            if ev.tipo != 35 or ev.cookie.extensao != op.value or not x.XGetEventData(d, c.byref(ev.cookie)):
                continue
            cru = c.cast(ev.cookie.dados, c.POINTER(Cru)).contents
            qual, codigo, da_fay = cru.evento, cru.detalhe, cru.detalhe == minha and cru.evento != MOUSE
            x.XFreeEventData(d, c.byref(ev.cookie))
            if qual == DESCE and da_fay:
                # No Alt+Tab o sistema toma o teclado e o Alt sobe sem aviso: o X diz o que ainda está embaixo.
                mapa = (c.c_char * 32)()
                x.XQueryKeymap(d, mapa)
                embaixo = {k: h for k, h in embaixo.items() if mapa.raw[k >> 3] >> (k & 7) & 1}
                t.desceu(time.monotonic(), acompanhada(embaixo, time.monotonic()))
            elif qual == SOBE and da_fay:
                t.subiu(time.monotonic())
            elif qual == SOBE:
                embaixo.pop(codigo, None)
            else:
                if qual == DESCE:
                    embaixo[codigo] = time.monotonic()
                t.outra()


if __name__ == "__main__":
    main()
