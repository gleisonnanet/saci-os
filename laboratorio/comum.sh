# Variáveis compartilhadas pelos scripts do laboratório. Use com: . "$(dirname "$0")/comum.sh"
# SACI_LAB: pasta com downloads, discos e a pasta compartilhada. Por padrão, fica
# ao lado do repositório, como no livro (freebsd-minimal/).
REPO=$(cd "$(dirname "$0")/.." && pwd)
LAB=${SACI_LAB:-$(dirname "$REPO")/freebsd-minimal}
VERSAO=${SACI_VERSAO:-15.2-RC1}
ISO="$LAB/FreeBSD-$VERSAO-amd64-bootonly.iso"
DISCO="$LAB/freebsd-15.2-lab.qcow2"
