#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
PACKER="vendor/reverie-paint/.agents/skills/reverie-plugin-dev/scripts/pack_plugin.py"
if [ ! -f "$PACKER" ]; then
  echo "Missing $PACKER, run: git submodule update --init --depth 1 vendor/reverie-paint" >&2
  exit 1
fi
python3 "$PACKER" --pack .
