"""A versão exata de cada modelo baixado do Hugging Face, para uma troca lá não mudar nem estragar a voz daqui (conferidas em 27/12/2026).

Trocar uma: mudar aqui, rodar tools/instalar-voz.sh e ouvir."""
VERSOES = {
    "mobiuslabsgmbh/faster-whisper-large-v3-turbo": "0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf",
    "Systran/faster-whisper-small": "536b0662742c02347bc0e980a01041f333bce120",
    "k2-fsa/OmniVoice": "3fc979d1cd72492cd679c5ac2611e0d7ac047ba1",
}


def no_disco(modelo, baixar):
    """A pasta do modelo sem ir à rede: a versão fixa ou, sem ela, a que já houver. None: não há nenhuma."""
    for versao in (VERSOES.get(modelo), None):
        try:
            return baixar(modelo, revision=versao, local_files_only=True)
        except Exception:
            pass
    return None
