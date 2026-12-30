#!/bin/bash
# Мастерская 3D-агента: Blender (модуль bpy) и упаковщик glb. Ставится в ~/.cache/modeler, в игру не попадает.
set -e
D=${MODELER_HOME:-$HOME/.cache/modeler}; H=$(cd "$(dirname "$0")" && pwd); mkdir -p "$D"
if ! "$D/v/bin/python" -c "import bpy, numpy, PIL" 2>/dev/null; then python3.13 -m venv "$D/v"; "$D/v/bin/pip" install -q bpy numpy pillow; fi
if [ ! -d "$D/n/node_modules/@gltf-transform/functions" ]; then mkdir -p "$D/n"; (cd "$D/n" && npm init -y >/dev/null && npm i --silent @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp); fi
echo "python: $D/v/bin/python"; echo "упаковка: node $H/pack.mjs вход.glb выход.glb"
