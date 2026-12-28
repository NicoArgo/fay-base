# FAY: o essencial

Central pessoal do dono para comandar as sessões do Claude Code: terminais, quadro visual, voz, imagens e gravação de tela. Electron,
React e node-pty, no computador dele. Instalação e opcionais: `README.md`.

**Núcleo:** o dono fala, o terminal certo recebe, e o resultado aparece no quadro. Se isto falha, o resto não importa.

Tudo em português do Brasil: resposta, commit, comentário e nome no código. Comentário explica o porquê. Sem emoji: ícone é SVG de
`icones.tsx`, estado é palavra.

## Regras que não se negociam

1. **Voz nunca aprova** apagar ou gastar: isso pede ok escrito, ou clique com o comando à vista. O recado falado leva a marca `FALADO` (`marcas.mjs`).
2. **Não tocar no `~/.claude/settings.json`.** Os ganchos vão por `--settings`, só nas sessões abertas aqui.
3. **Gancho não escreve na saída e sempre termina bem.** Exceção: o segundo gancho de `PermissionRequest` (`permissao.mjs`).
4. **Sem porta de rede.** Soquete Unix em pasta 0700: quem alcança o soquete digita nos terminais. O celular só pede o que está em `PODE` (`celular.mjs`).
5. **Teste usa `FAY_DIR`**, e o primeiro import de todo teste é `./casa.mjs`. Sem isso, mexe nos terminais em uso.
6. **Confiar numa pasta é do dono.** Nenhum roteiro responde "Trust this folder?" por ele.
7. **Recado só pela fila** (`recados.mjs`). Nada além do teclado do dono escreve direto num terminal: poderia responder a uma permissão.
8. **Nada de `--add-dir`**: vira pergunta de confiança em todo terminal.
9. **A FAY não aperta Enter às cegas**: só em agente que avisa o estado e está livre.
10. **Convidado roda na caixa, com a conta dele** (`convidado.mjs`), e só pede o que está em `PODE_CONVIDADO`.
11. **O que é de uma pessoa não entra no código**: nome, usuário e endereços vêm de `~/.config/fay` (`dono.mjs`).
12. **Segredo não vai para tela, registro, commit nem cópia de segurança.**

Ação sem volta usa `Segurar` (`Pecas.tsx`) ou tem Desfazer. Canto reto e um desenho por sentido: `aparencia.test.mjs` cobra.

## Mac e Linux

`nucleo/sistema.mjs` diz em qual se está (`MAC`), e `web/src/mac.ts` diz o mesmo à janela. `FAY_SISTEMA=darwin` faz o Linux seguir o caminho do
Mac: `node tools/provar-mac.mjs`. O que lê `/proc` não existe no Mac: `partes`, `processos`, `disco`, `uso.maquina`, `convidado`, `termux`.

## Armadilhas

| Armadilha | Como se manifesta |
|---|---|
| `spawn-helper` do node-pty sem licença de execução | "posix_spawnp failed" em todo terminal do Mac; o instalador dá `chmod +x` |
| FAY.app assinado de novo | o Mac pode esquecer o microfone; por isso só se refaz quando a receita muda |
| Aberta pelo Finder | não herda o PATH do terminal; `app/mac/main.js` põe os lugares do Claude e do Node |
| `process.execPath` no núcleo é o Electron | sem `ELECTRON_RUN_AS_NODE=1`, o filho abre janela e fica preso |
| Núcleo antigo depois de atualizar | a janela é nova e ele não; Preferências, Reiniciar o núcleo |
| Interromper com Esc não dispara gancho | `conferirParado` corrige com `claude agents --json` |
| `autoFocus` do React em `<dialog>` | o foco cai em Fechar; use `data-foco` |
| `--resume` fora da pasta da conversa | não acha; `abrir` usa o `cwd` dela |
| Animar a largura da lateral | o Claude redesenha a cada quadro; a largura muda de uma vez |
| Duas provas de janela ao mesmo tempo | disputam a tela e a placa; só `voz` e `resto` do `provar.mjs` rodam juntas |
| Arquivo de estado novo em `~/.config/fay` | entra em `SOLTOS` ou `DE_FORA`, em `copia.mjs`; `copia.test.mjs` cobra |
| Comentário que cita `docs/` | os documentos de projeto não vieram nesta cópia |

## Mapa

| Onde | O quê |
|---|---|
| `nucleo/nucleo.mjs` | segura os terminais e atende todos: as operações estão em `acoes` |
| `nucleo/` | uma parte por arquivo: `quadro`, `recados` (a fila), `agentes`, `voz`, `fala` (o jeito dela), `dono`, `sincronia`, `imagens`, `vozes` |
| `web/src/` | a janela: `App.tsx`, `Quadro.tsx`, `Voz.tsx`; regra pura em arquivo próprio, com teste |
| `web/src/comando.ts`, `destino.ts`, `escuta.ts` | o que a fala quer dizer e para onde vai |
| `celular/`, `ponto/`, `nucleo/celular.mjs` | o aplicativo, o ponto de encontro e o lado do computador |
| `app/`, `app/mac/`, `voz/` | Electron, o que o FAY.app abre, e o serviço de voz em Python |
| `testes/`, `tools/provar.mjs`, `tools/provar-mac.mjs` | `npm run teste`, sem janela; as provas abrem a janela de verdade |
