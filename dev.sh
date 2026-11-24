#!/usr/bin/env bash
set -euo pipefail
TASK_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="${HOME}/.cargo/bin:${PATH}"
# Reuse Codex's bundled Node when this machine has no shell Node installation.
# Normal development environments use their existing Node and pnpm unchanged.
if ! command -v node >/dev/null 2>&1; then
  TASK_RUNTIME="${HOME}/.cache/codex-runtimes/codex-primary-runtime/dependencies"
  if [[ -x "${TASK_RUNTIME}/node/bin/node" ]]; then
    export PATH="${TASK_RUNTIME}/node/bin:${TASK_RUNTIME}/bin/fallback:${PATH}"
  fi
fi
for TASK_TOOL in node pnpm cargo; do
  if ! command -v "${TASK_TOOL}" >/dev/null 2>&1; then
    echo "Missing ${TASK_TOOL}. See README.md for development prerequisites." >&2
    exit 1
  fi
done
exec pnpm --dir "${TASK_ROOT}" desktop
