#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"

npm --prefix "$repo_root/web" run build
printf '\nFrontend output:\n'
du -sh "$repo_root/web/dist"

if command -v idf.py >/dev/null 2>&1; then
  idf.py -C "$repo_root/firmware" build
elif [[ -n "${IDF_PATH:-}" && -f "$repo_root/firmware/build/build.ninja" ]]; then
  IDF_PATH="$IDF_PATH" cmake --build "$repo_root/firmware/build" --parallel 4
else
  printf 'ESP-IDF is not available. Export ESP-IDF or configure firmware/build first.\n' >&2
  exit 127
fi

if [[ -f "$repo_root/firmware/build/storage.bin" ]]; then
  printf '\nSPIFFS image:\n'
  stat -c '%n %s bytes' "$repo_root/firmware/build/storage.bin"
fi
