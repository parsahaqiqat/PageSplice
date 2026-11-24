#!/bin/sh
set -eu
version='@VERSION@'
source_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
case "${1:-}" in
  -h|--help) printf 'Install PageSplice CLI locally. No sudo needed.\nUsage: ./install.sh [ABSOLUTE_PREFIX]\n       ./install.sh --prefix ABSOLUTE_PREFIX\nDefault: ~/.local\n'; exit 0;;
  --prefix) shift; [ "$#" -eq 1 ] || { echo 'Pass one absolute prefix after --prefix.' >&2; exit 2; };;
esac
[ "$#" -le 1 ] || { echo 'Usage: ./install.sh [ABSOLUTE_PREFIX]' >&2; exit 2; }
prefix=${1:-"$HOME/.local"}
case "$prefix" in /*) ;; *) echo 'Use an absolute install prefix.' >&2; exit 2;; esac
case "$prefix/" in "$source_dir/"*) echo 'Choose an install prefix outside this package.' >&2; exit 2;; esac
base="$prefix/share/pagesplice"
destination="$base/$version"
link="$prefix/bin/pagesplice"
if [ -e "$link" ] || [ -L "$link" ]; then
  existing=$(readlink "$link" 2>/dev/null || true)
  case "$existing" in "$base/"*/pagesplice) ;; *) echo "Refusing to replace $link; another command already uses that path." >&2; exit 2;; esac
fi
if [ -e "$destination" ] && [ ! -f "$destination/.pagesplice-installed" ]; then
  echo "Refusing to replace an unmanaged directory: $destination" >&2; exit 2
fi
mkdir -p "$prefix/bin" "$base"
if command -v shasum >/dev/null 2>&1; then
  (cd "$source_dir" && shasum -a 256 -c SHA256SUMS >/dev/null)
elif command -v sha256sum >/dev/null 2>&1; then
  (cd "$source_dir" && sha256sum -c SHA256SUMS >/dev/null)
else
  echo 'Install shasum or sha256sum to verify this package before installation.' >&2; exit 2
fi
staging=$(mktemp -d "$base/.install.XXXXXX")
trap 'rm -rf "$staging"' EXIT HUP INT TERM
cp -R "$source_dir/." "$staging/"
chmod 755 "$staging/pagesplice" "$staging/install.sh" "$staging/uninstall.sh"
PAGESPLICE_PDFIUM_PATH= "$staging/pagesplice" doctor --json > /dev/null
printf '%s\n' "$version" > "$staging/.pagesplice-installed"
backup="$base/.previous-$version-$$"
if [ -d "$destination" ]; then mv "$destination" "$backup"; fi
if ! mv "$staging" "$destination"; then
  if [ -d "$backup" ]; then mv "$backup" "$destination"; fi
  exit 1
fi
ln -s "$destination/pagesplice" "$prefix/bin/.pagesplice-$$"
mv -f "$prefix/bin/.pagesplice-$$" "$link"
if [ -d "$backup" ]; then rm -rf "$backup"; fi
printf '\nInstalled PageSplice %s\n  %s\n\n' "$version" "$link"
case ":$PATH:" in *":$prefix/bin:"*) ;; *) printf 'Add this line to your shell profile, then open a new terminal:\n  export PATH="%s/bin:$PATH"\n\n' "$prefix";; esac
printf 'Try:\n  pagesplice --help\n  pagesplice convert notes.md\n  pagesplice convert report.pdf\n  pagesplice open report.pdf\n\nAgent skill:\n  pagesplice agent install codex\n  pagesplice agent install claude-code\n  pagesplice agent config claude --allow-root /absolute/documents\n\nUninstall:\n  "%s/uninstall.sh" "%s"\n' "$destination" "$prefix"
