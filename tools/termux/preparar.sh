# Roda no Termux, mandado por tools/ligar-termux.mjs, com o fay-ligar já em ~/.local/bin.
set -e
L="$HOME/.local/bin/fay-ligar"; B="$HOME/.config/termux/boot"
command -v termux-job-scheduler >/dev/null || pkg install -y termux-api >/dev/null 2>&1
command -v pgrep >/dev/null || pkg install -y procps >/dev/null 2>&1
chmod 700 "$L"; mkdir -p "$B" "$HOME/.cache"; cp "$L" "$B/fay-ligar"
touch "$HOME/.bashrc"; grep -q fay-ligar "$HOME/.bashrc" || echo '[ -n "$SSH_CONNECTION" ] || "$HOME/.local/bin/fay-ligar"' >> "$HOME/.bashrc"
[ -e "$HOME/.bash_profile" ] || [ -e "$HOME/.profile" ] || echo '. "$HOME/.bashrc"' > "$HOME/.profile"
timeout 20 termux-job-scheduler --job-id 8022 --script "$L" --period-ms 900000 --persisted true
"$L"
