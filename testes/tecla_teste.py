"""Chamado por testes/tecla.test.mjs. Sem argumento, confere a decisão; com "apertar", finge as teclas no X de DISPLAY."""
import ctypes as c, importlib.util, os, sys, time
if len(sys.argv) > 1:
    x, xt = c.CDLL("libX11.so.6"), c.CDLL("libXtst.so.6")
    x.XOpenDisplay.restype = c.c_void_p; x.XKeysymToKeycode.argtypes = [c.c_void_p, c.c_ulong]; x.XSync.argtypes = [c.c_void_p, c.c_int]
    xt.XTestFakeKeyEvent.argtypes = [c.c_void_p, c.c_uint, c.c_int, c.c_ulong]
    d = x.XOpenDisplay(None); cod = {"ctrl": x.XKeysymToKeycode(d, 0xFFE4), "c": x.XKeysymToKeycode(d, ord("c")), "esq": x.XKeysymToKeycode(d, 0xFFE3)}
    x.XDefaultRootWindow.argtypes = [c.c_void_p]; x.XDefaultRootWindow.restype = c.c_ulong
    x.XGrabKeyboard.argtypes = [c.c_void_p, c.c_ulong, c.c_int, c.c_int, c.c_int, c.c_ulong]; x.XUngrabKeyboard.argtypes = [c.c_void_p, c.c_ulong]
    for p in sys.argv[2:]:  # +ctrl desce, -ctrl sobe, 0.4 espera; toma e larga: o teclado só para este programa, como no Alt+Tab
        if p == "toma": assert x.XGrabKeyboard(d, x.XDefaultRootWindow(d), 0, 1, 1, 0) == 0; x.XSync(d, 0)
        elif p == "larga": x.XUngrabKeyboard(d, 0); x.XSync(d, 0)
        elif p[0] in "+-": xt.XTestFakeKeyEvent(d, cod[p[1:]], p[0] == "+", 0); x.XSync(d, 0)
        else: time.sleep(float(p))
    sys.exit()
s = importlib.util.spec_from_file_location("tecla", os.path.join(os.path.dirname(__file__), "../app/tecla.py")); sys.dont_write_bytecode = True
m = importlib.util.module_from_spec(s); s.loader.exec_module(m)
def roda(*passos):
    saiu = []; t = m.Tecla(saiu.append)
    for f, *a in passos: getattr(t, f)(*a)
    return saiu
assert roda(("desceu", 0), ("subiu", .1)) == ["toque"]
assert roda(("desceu", 0), ("tempo", .1), ("tempo", .3), ("tempo", 2), ("subiu", 3)) == ["segurou", "soltou"]
assert roda(("desceu", 0), ("outra",), ("tempo", 1), ("subiu", 1)) == [], "Ctrl+C não chama"
assert roda(("desceu", 0), ("tempo", .3), ("outra",), ("subiu", 1)) == ["segurou", "junto"], "Ctrl+C devagar desiste"
assert roda(("desceu", 0, True), ("subiu", .1)) == [], "outra tecla já estava apertada"
# No Wayland, o teclado lido direto: um cano faz de aparelho.
import threading
def direto(*passos):
    saiu, (le, poe), (fim, solta) = [], os.pipe(), os.pipe()
    f = threading.Thread(target=m.ler_direto, args=(saiu.append, {"x": (le, True)}), kwargs={"entrada": fim}); f.start()
    for p in passos:
        if isinstance(p, float): time.sleep(p)
        else: os.write(poe, m.UM.pack(0, 0, 1, p[0], p[1]) + m.UM.pack(0, 0, 0, 0, 0))
    time.sleep(.05); os.close(solta); f.join(3); assert not f.is_alive(), "sai com quem o abriu"
    return saiu
CTRL, C, BOTAO = 97, 46, 0x110
assert direto((CTRL, 1), .08, (CTRL, 0)) == ["pronto", "toque"]
assert direto((CTRL, 1), .2, (CTRL, 2), .2, (CTRL, 2), (CTRL, 0)) == ["pronto", "segurou", "soltou"], "repetição não atrapalha"
assert direto((CTRL, 1), .03, (C, 1), (C, 0), (CTRL, 0)) == ["pronto"]
assert direto((C, 1), .03, (CTRL, 1), .03, (CTRL, 0), (C, 0)) == ["pronto"]
assert direto((CTRL, 1), .4, (BOTAO, 1), (BOTAO, 0), (CTRL, 0)) == ["pronto", "segurou", "junto"]
assert direto((29, 1), .03, (29, 0)) == ["pronto"], "o Ctrl da esquerda não chama"
assert any(m.aparelhos().values()), "acha um teclado neste computador"
print("ok")
