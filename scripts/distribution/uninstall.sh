#!/bin/sh
set -eu
version='@VERSION@'
case "${1:-}" in -h|--help) printf 'Remove only a managed PageSplice CLI installation.\nUsage: ./uninstall.sh [ABSOLUTE_PREFIX]\nDefault: ~/.local\nAgent skills and documents are kept.\n'; exit 0;; esac
[ "$#" -le 1 ] || { echo 'Usage: ./uninstall.sh [ABSOLUTE_PREFIX]' >&2; exit 2; }
prefix=${1:-"$HOME/.local"}
case "$prefix" in /*) ;; *) echo 'Use an absolute install prefix.' >&2; exit 2;; esac
destination="$prefix/share/pagesplice/$version"
link="$prefix/bin/pagesplice"
if [ ! -f "$destination/.pagesplice-installed" ] || [ "$(cat "$destination/.pagesplice-installed")" != "$version" ]; then
  echo "No managed PageSplice $version installation at this prefix." >&2; exit 2
fi
if [ "$(readlink "$link" 2>/dev/null || true)" = "$destination/pagesplice" ]; then rm "$link"; fi
rm -rf "$destination"
rmdir "$prefix/share/pagesplice" 2>/dev/null || true
printf 'Removed PageSplice %s. Your documents and shell profile were not changed.\n' "$version"
