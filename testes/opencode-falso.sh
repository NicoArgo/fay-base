#!/usr/bin/env bash
# Faz o papel do opencode: liga a colagem em bloco e conta o estado pelo mesmo caminho do plugin (nucleo/plugin_opencode.mjs).
diz() { curl -s -m 2 -o /dev/null --unix-socket "$FAY_GANCHO" --data-binary "$1" "http://fay/$FAY_TERMINAL/agente"; }
printf '\033[?2004hopencode de teste %s\r\n' "$*"
case "$OPENCODE_CONFIG_CONTENT" in *plugin_opencode.mjs*) ;; *) echo 'SEM PLUGIN';; esac
diz '{"que":"abriu"}'
while printf '> ' && IFS= read -r l; do
  [ "$l" = sair ] && exit 0
  diz '{"que":"trabalhando","conversa":"ses_teste"}'; echo "feito: $l"
  diz '{"que":"terminou","conversa":"ses_teste","modelo":"big-pickle","titulo":"Conversa do opencode","texto":"Pronto por aqui.","ultimas":[{"quem":"dono","texto":"x"},{"quem":"agente","texto":"Falta tratar a pasta vazia."}]}'
done
