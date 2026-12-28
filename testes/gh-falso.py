#!/usr/bin/env python3
"""O gh de mentira: os anexos ficam em $GH_PASTA. Só o que o bastao-voz.py usa."""
import json, os, shutil, sys
P = os.environ["GH_PASTA"]; a = sys.argv[1:]; op = a[:2]; val = lambda k: a[a.index(k) + 1]
if op == ["repo", "view"]: print(json.dumps({"visibility": os.environ.get("GH_VISIVEL", "PRIVATE")}))
elif op == ["release", "create"]: os.makedirs(P)
elif not os.path.isdir(P): sys.exit("release not found")
elif op == ["release", "view"]: print(json.dumps({"assets": [{"name": n} for n in os.listdir(P)]}))
elif op == ["release", "upload"]: print(a[3], file=open(P + ".log", "a")); shutil.copy(a[3], P)
elif op == ["release", "download"]:
    f = os.path.join(P, val("-p"))
    if "-O" in a: sys.stdout.write(open(f, encoding="utf8").read())
    else: shutil.copy(f, val("-D"))
