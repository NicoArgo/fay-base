#!/usr/bin/env bash
# Faz o papel do claude nos testes: sem rede e sem gastar cota. Entende "agents --json" e os ganchos de --settings.
if [ "$1" = agents ]; then [ -e "$FAY_DIR/agentes-falha" ] && exit 1; cat "$FAY_DIR/agentes.json" 2>/dev/null || echo '[]'; exit 0; fi
if [ "$1" = auth ]; then # a entrada na conta, dentro da caixa do convidado
  printf 'If the browser did not open, visit:\nhttps://claude.ai/oauth/authorize?teste\nPaste code here > '; IFS= read -r c
  [ "$c" = codigo-certo ] && { mkdir -p ~/.claude; echo '{"teste":true}' > ~/.claude/.credentials.json; exit 0; }; echo "Couldn't log in"; exit 1
fi
[ "$1" = -p ] && exec node "$(dirname "$0")/conversa-falsa.mjs"
while [ $# -gt 0 ]; do case "$1" in --settings) ajustes="$2";; --session-id|--resume) sid="$2"; modo="$1";; --mcp-config) mcp="$2";; --disallowedTools) semEditar="$2";; --remote-control) remoto="$2";; --append-system-prompt) sistema="$2";; --) pedido="$2";; esac; shift; done
gancho() { # evento, resto do JSON
  local c; c=$(node -e 'const s=JSON.parse(process.argv[1]);process.stdout.write(s.hooks[process.argv[2]][0].hooks[0].command)' "$ajustes" "$1")
  printf '{"hook_event_name":"%s","session_id":"%s"%s}' "$1" "$sid" "$2" | bash -c "$c"
}
printf '\033[1;36mClaude de teste\033[0m %s\r\n' "$modo"
echo "remoto: $remoto; memória: $(node -e 'process.stdout.write(String(JSON.parse(process.argv[1]||"{}").autoMemoryDirectory))' "$ajustes")"
echo "cultura: $(grep -c "suco de laranja" <<<"$sistema") aprovada, $(grep -c "ainda na fila" <<<"$sistema") da fila"
echo "quem fala: $(grep -c "curta e grossa" <<<"$sistema") Dora, $(grep -c "sarcástica, direta e fria" <<<"$sistema") Fay"
[ -n "$CLAUDECODE" ] && echo ANINHADO
[ "$semEditar" = Edit,Write,NotebookEdit ] && echo SEM EDITAR
gancho SessionStart
[ -n "$pedido" ] && { gancho UserPromptSubmit ',"prompt":"inicial"'; echo "pedido inicial: $pedido"; gancho Stop ',"last_assistant_message":"Primeira pergunta."'; }
while printf '> ' && IFS= read -r l; do
  case "$l" in
    permissao) gancho UserPromptSubmit ',"prompt":"permissao"'; gancho PermissionRequest ',"tool_name":"Bash","tool_input":{"command":"npm run deploy"}'; echo 'Posso rodar npm run deploy?';;
    celular\ *) # celular <json da ferramenta>: a permissão que o dono pode responder de longe, com o gancho que escreve na saída
      gancho UserPromptSubmit ',"prompt":"celular"'
      c=$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).hooks.PermissionRequest[0].hooks[1].command)' "$ajustes")
      echo "decidiu: [$(printf '{"hook_event_name":"PermissionRequest","session_id":"%s",%s}' "$sid" "${l#celular }" | bash -c "$c")]"
      gancho Stop ',"last_assistant_message":"Segui."';;
    demora) gancho UserPromptSubmit ',"prompt":"demora"'; gancho PreToolUse ',"tool_name":"Bash","tool_use_id":"t1"'; echo rodando; sleep 1.2; gancho PostToolUse ',"tool_name":"Bash","tool_use_id":"t1"'; echo pensando
      IFS= read -r m; echo "ouvi no meio: $m"; gancho Stop ',"last_assistant_message":"Fiz com o que você disse."';;
    ferramenta) # uma ferramenta começa assim que o recado cai no campo: o Enter da FAY espera, e quem envia é o dono
      pre=$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).hooks.PreToolUse[0].hooks[0].command)' "$ajustes"); gancho UserPromptSubmit ',"prompt":"ferramenta"'; echo pensando
      IFS= read -r -N1 x; printf '{"hook_event_name":"PreToolUse","session_id":"%s","tool_name":"Bash","tool_use_id":"t2"}' "$sid" | bash -c "$pre"; IFS= read -r m; echo "ouvi: $x$m"
      sleep 1; gancho PostToolUse ',"tool_name":"Bash","tool_use_id":"t2"'; gancho Stop ',"last_assistant_message":"Fiz."';;
    lerdo) # engole o primeiro Enter do próximo pedido, como o Claude recém-aberto
      gancho UserPromptSubmit ',"prompt":"lerdo"'; gancho Stop ',"last_assistant_message":"Pronto."'; printf '❯ '; IFS= read -r m; printf '❯ %s' "$m"; IFS= read -r _
      gancho UserPromptSubmit ',"prompt":"x"'; echo "ação: $m"; gancho Stop ',"last_assistant_message":"Agora foi."';;
    caixa\ *) gancho UserPromptSubmit ',"prompt":"caixa"'; bash -c "${l#caixa }" 2>&1; echo "FIM-DA-CAIXA"; gancho Stop ',"last_assistant_message":"Tentei."';; # o que se alcança de dentro da caixa do convidado
    sim) gancho PostToolUse ',"tool_name":"Bash"'; gancho Stop ',"last_assistant_message":"Publicado."';;
    cartao\ *) # cartao <json dos argumentos>: pela ponte de verdade
      gancho UserPromptSubmit ',"prompt":"cartao"'
      IFS=$'\t' read -r ponte soquete meu < <(node -e 'console.log(JSON.parse(process.argv[1]).mcpServers.fay.args.join("\t"))' "$mcp") # tab: o caminho pode ter espaço ("Área de trabalho")
      { printf '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}\n{"jsonrpc":"2.0","method":"notifications/initialized"}\n{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"mostrar_no_quadro","arguments":%s}}\n' "${l#cartao }"; sleep 0.4; } | python3 "$ponte" "$soquete" "$meu" | tail -1
      gancho Stop ',"last_assistant_message":"Publiquei."';;
    fala\ *) # fala <frase>: no meio do trabalho, pela ponte de verdade
      gancho UserPromptSubmit ',"prompt":"fala"'
      IFS=$'\t' read -r ponte soquete meu < <(node -e 'console.log(JSON.parse(process.argv[1]).mcpServers.fay.args.join("\t"))' "$mcp") # tab: o caminho pode ter espaço ("Área de trabalho")
      { printf '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"falar_com_o_dono","arguments":{"texto":"%s"}}}\n' "${l#fala }"; sleep 0.4; } | python3 "$ponte" "$soquete" "$meu" | tail -1
      gancho Stop ',"last_assistant_message":"Segui o trabalho."';;
    cota\ *) # cota <por cento>: a linha de estado, como o Claude manda depois de cada resposta
      c=$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).statusLine.command)' "$ajustes"); v=$(( $(date +%s) + 7200 ))
      gancho UserPromptSubmit ',"prompt":"cota"'
      printf '{"model":{"display_name":"Opus 5.6"},"context_window":{"used_percentage":42},"rate_limits":{"five_hour":{"used_percentage":%s,"resets_at":%s},"seven_day":{"used_percentage":12,"resets_at":%s}}}' "${l#cota }" $v $((v + 90000)) | bash -c "$c"
      gancho Stop ',"last_assistant_message":"Contei."';;
    *pincel*rosa*) gancho UserPromptSubmit ",\"prompt\":\"$l\""; echo "ação: $l"; gancho Stop ',"last_assistant_message":"Troquei a cor.\\n\\n> Troquei. Publico agora?"';; # termina perguntando
    sair) exit 0;;
    *) if [ "$HOME" = /home/convidado ]; then p=~/.claude/projects/$(tr -c 'a-zA-Z0-9\n' - <<<"$PWD"); mkdir -p "$p"
        printf '{"type":"user","timestamp":"2026-12-23T10:00:00Z","message":{"role":"user","content":"%s"}}\n{"type":"assistant","timestamp":"2026-12-23T10:00:01Z","message":{"role":"assistant","content":[{"type":"text","text":"Feito, na sua cópia."}]}}\n' "$l" >> "$p/$sid.jsonl"; fi
      gancho UserPromptSubmit ",\"prompt\":\"$l\""; echo "ação: $l"; gancho Stop ',"last_assistant_message":"Feito, conferido e no ar."';;
  esac
done
