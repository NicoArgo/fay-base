"""A voz da FAY: ouve (Whisper) e fala (a voz sete leve, num Piper, ou o Kokoro), tudo neste computador.

Conversa por linhas JSON na entrada e na saída. Cada modelo só carrega no primeiro uso, e o núcleo encerra o processo
depois de um tempo parado: são uns 2 GB de memória que não ficam presos.
"""
import ctypes
import json
import math
import os
import re
import subprocess
import sys
import time

PASTA = os.environ.get("FAY_VOZ", os.path.expanduser("~/.local/share/fay/voz-modelos"))
MODELO_OUVIR = "mobiuslabsgmbh/faster-whisper-large-v3-turbo"
MODELO_LEVE = "Systran/faster-whisper-small"
# A saída é só do protocolo: aviso de biblioteca que escreva nela vai para o registro.
saida = os.fdopen(os.dup(1), "w", encoding="utf-8")
os.dup2(2, 1)

_ouvir = _falar = _leve = None
# O Whisper escreve no estilo do que veio antes. Sem isto ele punha "está" onde o dono disse "tá" e ouvia "vó 7" em "voz
# sete": 6,0% das palavras erradas contra 3,1%, com vozes sintéticas (tools/medir-ouvido.py, 22/12/2026).
JEITO = "Ó, cê tá vendo? A gente bota a voz sete, né, e dá uma olhada no quadro. Peraí, a Dora tava no terminal, pra mim tá massa."


def com_jeito(antes):
    """A dica de resposta curta (DICA_DE_RESPOSTA, em comando.ts) já foi medida sozinha e fica como está."""
    return antes if antes and antes.startswith("Posso seguir?") else f"{JEITO} {antes or ''}".strip()


def livre_na_placa():
    """MB livres na placa NVIDIA; 0 se não houver."""
    try:
        r = subprocess.run(["nvidia-smi", "--query-gpu=memory.free", "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=5)
        return int(r.stdout.split()[0])
    except Exception:
        return 0


def carregar(modelo, **onde):
    from faster_whisper import WhisperModel
    from faster_whisper.utils import download_model
    from versoes import VERSOES, no_disco
    caminho = no_disco(modelo, download_model) or download_model(modelo, revision=VERSOES.get(modelo))
    return WhisperModel(caminho, cpu_threads=min(8, os.cpu_count() or 4), **onde)


def ouvir():
    """Medido em 22/12/2026, com jogo aberto, para uma frase de 3 s: turbo na placa 0,8 s (1 GB de vídeo); small no
    processador 2,2 s; turbo no processador 12 a 32 s, inútil. Sem folga na placa, vai o small."""
    global _ouvir
    if _ouvir is None:
        if os.environ.get("FAY_VOZ_PLACA") != "nao" and livre_na_placa() > 1800:
            try:
                import nvidia
                base = list(nvidia.__path__)[0]
                for n in ("cublas/lib/libcublasLt.so.12", "cublas/lib/libcublas.so.12", "cudnn/lib/libcudnn.so.9"):
                    ctypes.CDLL(os.path.join(base, n), mode=ctypes.RTLD_GLOBAL)
                _ouvir = (carregar(MODELO_OUVIR, device="cuda", compute_type="int8_float32"), 3)
            except Exception as e:
                print("sem a placa:", repr(e), file=sys.stderr, flush=True)
        if _ouvir is None:
            _ouvir = (carregar(MODELO_LEVE, device="cpu", compute_type="int8"), 1)
    return _ouvir


def preparar(p):
    """O microfone abriu. Se faltou placa antes e agora sobra, volta ao modelo bom: ficar no leve até o processo parar fez
    a FAY ouvir "voice set" em vez de "voz sete" (suspeita de 22/12/2026)."""
    global _ouvir
    if _ouvir and _ouvir[1] == 1 and os.environ.get("FAY_VOZ_PLACA") != "nao" and livre_na_placa() > 1800:
        _ouvir = None
    return {"forte": ouvir()[1] > 1}


def falar():
    global _falar
    if _falar is None:
        from kokoro_onnx import Kokoro
        _falar = Kokoro(os.path.join(PASTA, "kokoro-v1.0.onnx"), os.path.join(PASTA, "voices-v1.0.bin"))
    return _falar


# Onde ela respira: vírgula, ponto e vírgula e dois-pontos. Pedaço de uma ou duas letras fica junto do seguinte, para não sair um estalo.
PEDACOS, PAUSA = re.compile(r"(?:[^,;:]{1,2}[,;:]+)?[^,;:]+[,;:]*"), 0.2
# Pedaço com menos de 12 letras vai junto do vizinho (23/12/2026): falado sozinho, ele perde a ponta. Em 60 frases de tools/medir-pontas.py,
# a palavra que fecha (", Ana.", ", né?") foi ouvida em 2 de 18 com o corte em toda vírgula e em 11 juntando; a que abre, 25 e 26 de 45
# (inteira, 31: o resto é do treino). A pausa fica só entre pedaços grandes: nessas frases, todas com um pedaço curto, caíram de 64 para 5.
MINIMO = 12

def em_pedacos(texto):
    sai = []
    for p in PEDACOS.findall(texto):
        curto = lambda x: sum(c.isalpha() for c in x) < MINIMO
        if sai and (curto(p) or curto(sai[-1])): sai[-1] += p
        else: sai.append(p)
    return sai


def leve():
    """A voz sete num modelo de 61 MB, treinado com 800 frases dela. No processador, 0,2 s por frase (23/12/2026)."""
    global _leve
    if _leve is None:
        from piper_tts import PiperVoice
        _leve = PiperVoice.load(os.path.join(PASTA, "fay-leve.onnx"))
    return _leve


def ler_som(arquivo):
    # Pelo ffmpeg, e não pelo leitor do faster-whisper 1.2.1, que quebra com o PyAV 19 ("metadata_errors").
    import numpy
    r = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", arquivo, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=300)
    if r.returncode or not r.stdout:
        raise RuntimeError("Não consegui ler o áudio gravado.")
    return numpy.frombuffer(r.stdout, numpy.float32)


def transcrever(p):
    global _ouvir
    som = ler_som(p["arquivo"])

    def uma_vez():
        modelo, feixe = ouvir()
        trechos, _ = modelo.transcribe(
            som, language="pt", beam_size=feixe, vad_filter=True,
            condition_on_previous_text=False, hotwords=p.get("nomes") or None, initial_prompt=com_jeito(p.get("antes")),
        )
        return [t for t in trechos if t.text.strip()]  # só aqui ele transcreve de fato
    try:
        trechos = uma_vez()
    except RuntimeError as e:
        # Outro programa tomou a placa no meio (22/12/2026): refaz no processador, em vez de perder o que o dono falou.
        if not re.search("cuda|cublas|cudnn|out of memory", str(e), re.I):
            raise
        print("a placa falhou, refaço no processador:", repr(e), file=sys.stderr, flush=True)
        _ouvir = (carregar(MODELO_LEVE, device="cpu", compute_type="int8"), 1)
        trechos = uma_vez()
    partes = [{"de": round(t.start, 2), "ate": round(t.end, 2), "texto": t.text.strip()} for t in trechos]
    # O pior trecho manda: uma frase boa não esconde a que ele não entendeu.
    return {"texto": " ".join(t["texto"] for t in partes), "partes": partes, "forte": bool(_ouvir and _ouvir[1] > 1), "certeza": round(math.exp(min((t.avg_logprob for t in trechos), default=0)), 2)}


def dizer(p):
    import soundfile
    if p.get("voz") == "fay_leve":
        import numpy
        from piper_tts import SynthesisConfig
        # O Piper leva cada frase ao teto do som: média de 0,14, contra 0,06 da original. 0,45 deixa as duas na mesma altura.
        # 1,2: ela aprendeu a pressa da original, que reserva o tempo pelas letras e aperta o que não cabe. Corria a 18,5 letras por
        # segundo, até 20,4; assim fica em 16,2, perto da Dora (16,7). "Tira essa coisa de acelerar" (dono, 23/12/2026).
        # 1,4 e pausa na vírgula (23/12/2026): em mais de 500 frases das vozes que o dono deu de referência (dublagens e uma criadora), o
        # ritmo fica entre 11,5 e 15,5 letras por segundo e há de 0,17 a 0,5 pausa por frase. Ela estava em 16,4 e 0,13; assim fica em 14,7
        # e 0,67. Esticar sozinho não cria pausa, e mais variação do Piper (noise_scale) não mudou nada: tools/medir-entonacao.py.
        # 1,2, com a pausa (23/12/2026, mais tarde): contando as pausas, a 1,4 ela falava 10,8 letras por segundo, 13% mais devagar que a
        # original (12,4); a 1,2 fica em 12,3. O reconhecedor entende o mesmo nas duas (661 de 685 palavras) e menos sem esticar (653, e
        # 13,7 letras por segundo): tools/medir-nitidez.py. "Queremos só que não acelere a fala à toa, queremos sua velocidade natural" (dono).
        ESTICA = 1.2
        jeito = SynthesisConfig(length_scale=ESTICA / float(p.get("velocidade") or 1), volume=0.45)
        som, taxa = [], 22050
        # Ela emenda a vírgula. Cada pedaço é falado com a vírgula no fim, que dá o tom de quem vai continuar, e a pausa entra entre eles.
        # Com marcas de ritmo (nucleo/marcas.mjs) o texto chega em trechos: cada um com o quanto estica e a pausa que vem antes.
        pedacos = [(d, t.get("estica") or 1, t.get("pausa") or 0 if i == 0 else 0) for t in p.get("trechos") or [{"texto": p["texto"]}] for i, d in enumerate(em_pedacos(t["texto"]))]
        for pedaco, estica, marcada in pedacos:
            partes = list(leve().synthesize(pedaco.strip(), syn_config=jeito if estica == 1 else SynthesisConfig(length_scale=jeito.length_scale * estica, volume=0.45)))
            if not partes:
                continue
            x, taxa = numpy.concatenate([k.audio_float_array for k in partes]), partes[0].sample_rate
            tem = numpy.abs(x) > 0.005
            if not tem.any():
                continue
            x = x[max(0, tem.argmax() - 400): len(x) - max(0, tem[::-1].argmax() - 400)]  # o silêncio das pontas sai, para a pausa ser uma só
            if som or marcada:
                som.append(numpy.zeros(int(taxa * max(marcada, PAUSA if som else 0)), dtype=x.dtype))
            som.append(x)
        if not som:
            raise RuntimeError("A voz leve saiu vazia.")
        som = numpy.concatenate(som)
        soundfile.write(p["arquivo"], som, taxa, subtype="PCM_16")
        return {"arquivo": p["arquivo"], "duracao": round(len(som) / taxa, 2)}
    som, taxa = falar().create(p["texto"], voice=p.get("voz") or "pf_dora", speed=float(p.get("velocidade") or 1), lang="pt-br")
    soundfile.write(p["arquivo"], som, taxa, subtype="PCM_16")
    return {"arquivo": p["arquivo"], "duracao": round(len(som) / taxa, 2)}


ACOES = {"transcrever": transcrever, "dizer": dizer, "preparar": preparar}

for linha in sys.stdin:
    try:
        m = json.loads(linha)
    except ValueError:
        continue
    t0 = time.time()
    try:
        r = ACOES[m["op"]](m.get("a") or {})
        r["segundos"] = round(time.time() - t0, 2)
        resposta = {"id": m.get("id"), "r": r}
    except Exception as e:  # um áudio ruim não derruba a voz
        print("ERRO", repr(e), file=sys.stderr, flush=True)
        resposta = {"id": m.get("id"), "erro": str(e) or type(e).__name__}
    saida.write(json.dumps(resposta, ensure_ascii=False) + "\n")
    saida.flush()
