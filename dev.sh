#!/usr/bin/env bash
set -euo pipefail
TASK_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="${HOME}/.cargo/bin:${PATH}"
# Reuse Codex's standalone Node when the shell has none or resolves to an app's
# signed runtime, which cannot load native modules signed by a different team.
# Normal development environments use their existing Node and pnpm unchanged.
TASK_NODE="$(command -v node || true)"
if [[ -z "${TASK_NODE}" || "${TASK_NODE}" == *.app/Contents/Resources/node ]]; then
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
