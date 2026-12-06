#!/bin/sh
# Capítulos 1 e 3: baixa a ISO bootonly, os conjuntos e o MANIFEST, e confere tudo.
set -eu
. "$(dirname "$0")/comum.sh"
mkdir -p "$LAB/references"
MIDIA=https://download.freebsd.org/releases/ISO-IMAGES/${VERSAO%%-*}
DIST=https://download.freebsd.org/releases/amd64/$VERSAO
baixar() { [ -s "$2" ] || curl --fail --location --retry 3 --output "$2" "$1"; }

baixar "$MIDIA/FreeBSD-$VERSAO-amd64-bootonly.iso.xz" "$ISO.xz"
baixar "$MIDIA/CHECKSUM.SHA256-FreeBSD-$VERSAO-amd64" "$LAB/references/CHECKSUM.SHA256-FreeBSD-$VERSAO-amd64"
baixar "$DIST/MANIFEST" "$LAB/references/MANIFEST-$VERSAO-amd64"
baixar "$DIST/base.txz" "$LAB/references/base.txz"
baixar "$DIST/kernel.txz" "$LAB/references/kernel.txz"

esperado=$(sed -n "s/^SHA256 (FreeBSD-$VERSAO-amd64-bootonly.iso.xz) = //p" "$LAB/references/CHECKSUM.SHA256-FreeBSD-$VERSAO-amd64")
obtido=$(sha256sum "$ISO.xz" | cut -d' ' -f1)
[ -n "$esperado" ] && [ "$esperado" = "$obtido" ] || { echo "SHA-256 da ISO não confere" >&2; exit 1; }
echo "ISO conferida: $obtido"
for conjunto in base.txz kernel.txz; do
    esperado=$(awk -v a="$conjunto" '$1==a {print $2}' "$LAB/references/MANIFEST-$VERSAO-amd64")
    obtido=$(sha256sum "$LAB/references/$conjunto" | cut -d' ' -f1)
    [ "$esperado" = "$obtido" ] || { echo "SHA-256 de $conjunto não confere" >&2; exit 1; }
    echo "$conjunto conferido: $obtido"
done
xz -t "$ISO.xz"
[ -s "$ISO" ] || xz -dk "$ISO.xz"
file "$ISO"
