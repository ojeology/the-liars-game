#!/usr/bin/env bash
# Provisions headless Blender (bpy) in the sandbox, outside the repo.
#
# The wheel is ~408 MB and installs to ~919 MB, so it goes into .venv/ which is excluded
# from workspace snapshots: re-run this script when a session starts without bpy.
#
#   bash tools/blender_setup.sh          # install
#   PYTHONPATH=/home/user/.venv/bpy python3 -c "import bpy; print(bpy.app.version_string)"
#
# Notes: /tmp is a ~1 GB tmpfs, so pip's scratch dir must live on the big disk (TMPDIR below),
# otherwise the unpack fails with "No space left on device".
set -euo pipefail
PYVER=$(python3 -c 'import sys; print(f"cp{sys.version_info.major}{sys.version_info.minor}")')
DEST=/home/user/.venv/bpy
WORK=/home/user/.venv
mkdir -p "$DEST" "$WORK/tmp"
if python3 -c "import bpy" 2>/dev/null; then echo "bpy already importable"; exit 0; fi
echo "fetching bpy wheel for $PYVER"
pip download --no-deps -d "$WORK" "bpy" >/dev/null
WHEEL=$(ls -1t "$WORK"/bpy-*-"$PYVER"-manylinux*.whl | head -1)
echo "installing $WHEEL"
TMPDIR="$WORK/tmp" pip install --no-deps --no-cache-dir --target "$DEST" "$WHEEL" >/dev/null
PYTHONPATH="$DEST" python3 -c "import bpy; print('bpy', bpy.app.version_string)"
