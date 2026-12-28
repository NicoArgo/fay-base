# FAY

Uma central pessoal para comandar sessões do Claude Code: você fala, o terminal certo recebe, e o resultado aparece num quadro ao lado.
Roda só no seu computador. Não abre porta de rede, não tem conta nem servidor, e as conversas são as do seu próprio Claude.

Esta é uma cópia limpa: sem conversas, projetos ou endereços de ninguém. Na primeira abertura ela pergunta como quer que te chame.

## O que você precisa

- Uma conta sua do Claude com o Claude Code. A assinatura é individual: cada pessoa entra com a dela.
- Mac com chip Apple (M1 em diante), ou Linux (feita no Zorin e no Pop!_OS).
- Uns 5 GB livres com a voz.

## Instalar no Mac

No Terminal, uma linha de cada vez. Se faltar algo, o instalador diz o comando exato e é só rodar de novo.

```bash
xcode-select --install          # ferramentas da Apple; pule se já tiver
mkdir -p ~/github && cd ~/github
git clone https://github.com/DONO-DO-REPOSITORIO/fay-base.git fay
cd fay
bash tools/instalar-mac.sh      # monta ~/Applications/FAY.app
bash tools/instalar-voz.sh      # para ela ouvir e falar, uns 2 GB
```

Se ainda não usa o Claude Code: `curl -fsSL https://claude.ai/install.sh | bash`, depois `claude`, e entre na sua conta.

Abra a FAY pelo Spotlight. Na primeira vez:

- **Microfone:** o Mac pergunta. Sem ele, ela não ouve.
- **Gravação de tela:** só se você usar a gravação. Fica em Ajustes, Privacidade e Segurança.
- **"Confia nesta pasta?"** é uma pergunta do Claude, e a resposta é sua.

A pasta `~/github/fay` precisa continuar onde está: o aplicativo abre o código de lá. Se mudar de lugar, rode o instalador de novo.

## Instalar no Linux

```bash
bash tools/instalar.sh && bash tools/instalar-voz.sh
```

`bash tools/conferir.sh` diz o que está pronto e o que falta.

## O que muda no Mac

| Parte | No Mac |
|---|---|
| terminais, quadro, imagens, conversa, busca, uso e cotas | igual |
| atalhos | Command vale no lugar do Ctrl; o Ctrl também funciona |
| ouvir | modelo menor, no processador: mais lento e com mais erro de grafia que numa placa NVIDIA |
| falar | quem fala é a Dora |
| barras do computador, limpeza de disco, consumo por processo | não tem |
| Ctrl da direita como botão de falar | não tem; use Ctrl+Option+Espaço, que vale com a FAY atrás de outra janela |
| convidado e Termux | não tem |

Esta versão foi escrita e testada no Linux, inclusive o caminho do Mac simulado. O primeiro Mac de verdade ainda vai achar coisa.

## Usar

- `Ctrl+Shift+T` abre um terminal num projeto. Ela procura projetos em `~/github`.
- `Ctrl+Shift+Espaço` fala; `Ctrl+Shift+K` conversa sem mexer em nada.
- O resto dos atalhos está no fim das Preferências.

## Fazer dela a sua

O código é seu para mudar. Para guardar as suas mudanças e ainda receber as desta base, crie um repositório **privado** e vazio na sua conta e rode:

```bash
git remote rename origin base
git remote add origin https://github.com/SEU-USUARIO/fay.git
git push -u origin main
```

Para trazer novidades da base: `git fetch base && git merge base/main`, e o instalador de novo.

## Opcionais, desligados de fábrica

Os endereços ficam em `~/.config/fay/enderecos.json`:

```json
{ "ponto": "https://...", "covil": "https://...", "memorias": "https://github.com/voce/memorias.git" }
```

- **Celular (`ponto`):** o aplicativo do celular passa por um ponto de encontro que só repassa bytes cifrados. Ele é um Worker seu na
  Cloudflare: em `ponto/`, `npm ci`, `npx wrangler login`, grave os segredos `VAPID_JWK` e `MATRICULA` com `npx wrangler secret put` e publique
  com `npm run deploy`. Ponha a mesma matrícula em `~/.config/fay/celular-matricula` (ela se apaga depois de usada) e o endereço acima.
- **Memórias (`memorias`):** quem usa mais de um computador pode guardar as memórias do Claude num repositório privado:
  `node tools/memorias.mjs ligar`.
- **Covil (`covil`):** um chat à parte. Sem ele, ignore.
- **Imagens e vozes pagas:** só com a sua chave, só por clique, e com teto.

## Onde ficam os seus dados

`~/.config/fay` (projetos, quadro, preferências) e `~/.local/share/fay` (voz e cópias diárias). As conversas são do Claude, em `~/.claude`.
Para tirar tudo: feche a FAY e apague essas duas pastas e o aplicativo.
