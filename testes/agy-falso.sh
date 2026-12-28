#!/usr/bin/env bash
# Faz o papel do agy: a cota no formato de "agy usage --json" (1.5.30), com 75% da semana do Gemini gastos, ou o que FAY_AGY_RESTA mandar.
case " $* " in *" --print "*) exec python3 "$(dirname "$0")/banana-falso.py" "$@";; esac # o modo Imagens
if [ "$1 $2" != "usage --json" ]; then # de terminal: conta o estado pela linha de estado, como o 1.6.1
  while [ $# -gt 0 ]; do case "$1" in --settings) aj="$2"; shift;; --conversation) sid="$2"; shift;; esac; shift; done
  c=$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).statusLine.command)' "$aj")
  diz() { printf '{"agent_state":"%s","conversation_id":"%s"%s,"model":{"display_name":"Gemini Neon (High)"},"context_window":{"used_percentage":3.4}%s}' "$1" "$sid" "${sid:+,\"conversation_title\":\"Título dele\"}" "$2" | bash -c "$c"; }
  printf '\033[?2004hagy de teste %s\r\n' "$sid"; diz initializing
  [ -f confia ] || { echo 'Confia nesta pasta?'; read -r r; echo "respondeu [$r]"; }
  diz idle
  while printf '> ' && IFS= read -r l; do
    [ "$l" = sair ] && exit 0
    sid=${sid:-11111111-2222-3333-4444-555555555555}; diz working
    [ "$l" = perigo ] && { diz tool_use ',"tool_confirmation_pending":true'; read -r _; diz working; }
    d="$FAY_PASTA_AGY/brain/$sid/.system_generated/logs"; mkdir -p "$d"
    printf '{"type":"USER_INPUT","source":"USER_EXPLICIT","content":"x"}\n{"type":"PLANNER_RESPONSE","source":"MODEL","content":"Revisei, e faltou um caso."}\n' >> "$d/transcript.jsonl"
    echo "feito: $l"; diz idle
  done; exit 0
fi
v=$(date -u -d '+3 hours' +%FT%TZ)
cat <<J
{"status":"SUCCESS","command":{"name":"usage","data":{"groups":[
{"name":"Gemini Models","description":"Models within this group: Gemini Neon, Gemini Carbon","buckets":[{"id":"gemini-weekly","window":"weekly","remaining_fraction":${FAY_AGY_RESTA:-0.25},"reset_time":"$v"},{"id":"gemini-5h","window":"5h","remaining_fraction":0.6,"reset_time":"$v"}]},
{"name":"Claude and GPT models","description":"Models within this group: Claude Opus 5.5","buckets":[{"id":"3p-weekly","window":"weekly","remaining_fraction":1},{"id":"3p-5h","window":"5h","remaining_fraction":1}]}]}}}
J
