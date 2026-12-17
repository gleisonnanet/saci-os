[ ! -r "$HOME/.shrc" ] || . "$HOME/.shrc"
alias la='ls -lah'
alias ll='ls -lh'

# O sh do FreeBSD mede apenas os caracteres visíveis entre os segmentos ANSI.
PS1='\[\e[30;47m\] \u \[\e[37;105m\]\[\e[30;105m\] \w \[\e[0;95m\]\[\e[0m\] '
# Marque o fim do prompt para posicionar o Monaco sobre o cursor do PTY.
if [ -n "${TMUX:-}" ]; then
    PS1="$PS1"'\[\ePtmux;\e\e]133;B\e\\\] '
else
    PS1="$PS1"'\[\e]133;B\] '
fi

alias gst='git status'
alias gd='git diff'
alias dps='docker ps'
alias dco='docker compose'
alias historia='fc -l'
# O paginador interpreta os mesmos índices ANSI do tema do terminal.
LESS_TERMCAP_md=$(printf '\033[1;36m')
LESS_TERMCAP_us=$(printf '\033[4;33m')
LESS_TERMCAP_me=$(printf '\033[0m')
LESS_TERMCAP_ue=$LESS_TERMCAP_me
export LESS_TERMCAP_md LESS_TERMCAP_us LESS_TERMCAP_me LESS_TERMCAP_ue
[ ! -r "$HOME/.config/paje/terminal/preferences.sh" ] || . "$HOME/.config/paje/terminal/preferences.sh"

# cd sem argumento retorna à área de arquivos; ~ mantém o HOME POSIX.
cd() {
    if [ "$#" -eq 0 ] && [ -d "${WORKSPACE:-}" ]; then
        command cd "$WORKSPACE"
    else
        command cd "$@"
    fi
}
