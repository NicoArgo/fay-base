#!/usr/bin/env python3
"""Ctrl+Alt+Espaço, Ctrl+Alt+G e, no Acer Nitro, a tecla Nitro no COSMIC, chamando a FAY.   python3 tools/atalhos-cosmic.py <caminho do app/fay>

O COSMIC não deixa um programa registrar atalho, mas roda um comando no atalho dele. O arquivo é o mesmo que as
configurações do sistema editam. Pode rodar de novo: o que é da FAY se atualiza, e tecla já ocupada por outro fica como está.
"""
import os
import re
import shlex
import shutil
import sys
import time

PASTA = os.path.join(os.environ.get("XDG_CONFIG_HOME") or os.path.expanduser("~/.config"), "cosmic/com.system76.CosmicSettings.Shortcuts/v1")
FABRICA = "/usr/share/cosmic/com.system76.CosmicSettings.Shortcuts/v1/defaults"
CTRL_ALT = ("Ctrl", "Alt")
QUERO = [(CTRL_ALT, "space", "voz", "FAY: falar", "Ctrl+Alt+Espaço"), (CTRL_ALT, "g", "gravar", "FAY: gravar a tela", "Ctrl+Alt+G")]
# A tecla que no Windows abre o NitroSense chega com este nome (medido no ANV15-51, 22/12/2026), e aqui não fazia nada.
# Só no Nitro: em outro teclado o nome pode ser de uma tecla que o dono usa.
NITRO = ((), "XF86Presentation", "voz", "FAY: falar (tecla Nitro)", "Tecla Nitro")
UM = re.compile(r'\(\s*modifiers:\s*\[([^\]]*)\]\s*,([^()]*(?:\("(?:[^"\\]|\\.)*"\)[^()]*)*)\)\s*:\s*(\w+(?:\((?:"(?:[^"\\]|\\.)*"|[^()"]*)\))?)')


def dona(ron, mods, tecla):
    """A ação que já está nesta combinação, ou None."""
    for m in UM.finditer(ron):
        k = re.search(r'key:\s*"([^"]+)"', m[2])
        if k and k[1].lower() == tecla.lower() and set(re.findall(r"\w+", m[1])) == set(mods):
            return m
    return None


def nitro():
    try:
        with open(os.environ.get("FAY_MODELO") or "/sys/class/dmi/id/product_name", encoding="utf-8") as f:
            return f.read().startswith("Nitro")
    except OSError:
        return False


def por(ron, fabrica, programa, quero):
    """O texto novo do arquivo e o que dizer de cada atalho."""
    ditos = []
    for mods, tecla, acao, nome, gente in quero:
        comando = f"{shlex.quote(programa)} --acao={acao}".replace("\\", "\\\\").replace('"', '\\"')
        meu = f'Spawn("{comando}")'
        ja = dona(ron, mods, tecla)
        if ja and "--acao=" + acao in ja[3]:
            ron = ron[: ja.start(3)] + meu + ron[ja.end(3) :]
        elif ja or dona(fabrica, mods, tecla):
            ditos.append(f"Atenção: {gente} já tem dono ({(ja or dona(fabrica, mods, tecla))[3]}). Não toquei. O comando é: {programa} --acao={acao}")
            continue
        elif mods and "--acao=" + acao in ron:  # a Nitro é um segundo jeito de falar: não conta como repetida
            ditos.append(f"ok       {nome}: já está em outra tecla, escolhida por você")
            continue
        else:
            corpo = ron.rstrip()
            if not corpo.endswith("}"):
                raise ValueError("não entendi o arquivo de atalhos")
            corpo = corpo[:-1].rstrip()
            if not corpo.endswith(("{", ",")):
                corpo += ","
            lista = "[\n" + "".join(f"            {m},\n" for m in mods) + "        ]" if mods else "[]"
            ron = f'{corpo}\n    (\n        modifiers: {lista},\n        key: "{tecla}",\n        description: Some("{nome}"),\n    ): {meu},\n}}\n'
        ditos.append(f"ok       {gente}: {nome}")
    return ron, ditos


def ler(arquivo):
    try:
        with open(arquivo, encoding="utf-8") as f:
            return f.read()
    except FileNotFoundError:
        return ""


def main():
    programa = os.path.abspath(sys.argv[1])
    arquivo = os.path.join(PASTA, "custom")
    antes = ler(arquivo)
    novo, ditos = por(antes if antes.strip() else "{\n}\n", ler(FABRICA), programa, QUERO + [NITRO] * nitro())
    if novo != antes:
        os.makedirs(PASTA, exist_ok=True)
        if antes:
            # Fora da pasta: o COSMIC lê cada arquivo dela como uma configuração.
            copias = os.path.join(os.environ.get("XDG_STATE_HOME") or os.path.expanduser("~/.local/state"), "fay")
            os.makedirs(copias, exist_ok=True)
            copia = os.path.join(copias, time.strftime("atalhos-cosmic-%Y%m%d-%H%M%S"))
            shutil.copy2(arquivo, copia)
            print("Os atalhos de antes ficaram em " + copia)
        with open(arquivo + ".fay-tmp", "w", encoding="utf-8") as f:
            f.write(novo)
        os.replace(arquivo + ".fay-tmp", arquivo)
    print("\n".join(ditos))


if __name__ == "__main__":
    main()
