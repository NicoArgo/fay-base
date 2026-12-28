#!/usr/bin/env bash
# Deixa a FAY ver o Ctrl da direita no Wayland, com ela atrás de outro programa.   pkexec bash "$PWD/tools/liberar-tecla.sh" [--desfazer]
set -euo pipefail
regra=/etc/udev/rules.d/70-fay-tecla.rules
[ "$(id -u)" = 0 ] || { echo 'Rode na pasta da FAY: pkexec bash "$PWD/tools/liberar-tecla.sh"'; exit 1; }
aplicar() { udevadm control --reload; udevadm trigger --subsystem-match=input --action=change; }
if [ "${1:-}" = --desfazer ]; then rm -f "$regra"; aplicar; echo "Desfeito. Reinicie o computador para valer de vez."; exit 0; fi
cat <<'FIM'
Atenção ao que isto muda. No Wayland, um programa não vê o que você digita em outro. Esta regra abre o teclado e o mouse
para QUALQUER programa da sua conta, não só para a FAY: um programa malicioso poderia ler suas senhas enquanto você digita.
No X11, que é o do Zorin, já é assim. A FAY só olha o Ctrl da direita e não guarda tecla nenhuma.
Sem isto, Ctrl+Alt+Espaço continua funcionando. Para voltar atrás: pkexec bash "$PWD/tools/liberar-tecla.sh" --desfazer
FIM
read -r -p 'Digite "sim" para liberar: ' r
[ "$r" = sim ] || { echo "Nada mudou."; exit 0; }
cat > "$regra" <<'FIM'
# Da FAY: quem está sentado neste computador lê o teclado e o mouse, para o Ctrl da direita chamá-la no Wayland.
SUBSYSTEM=="input", KERNEL=="event*", ENV{ID_INPUT_KEYBOARD}=="1", TAG+="uaccess"
SUBSYSTEM=="input", KERNEL=="event*", ENV{ID_INPUT_MOUSE}=="1", TAG+="uaccess"
FIM
aplicar
echo "Liberado. Feche a FAY e abra de novo."
