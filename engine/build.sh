#!/bin/sh
# Builds ../public/engine.js (the simulation as WebAssembly, base64) from firing-order.cpp. Needs Emscripten.
set -e
cd "$(dirname "$0")"
em++ -O3 -std=c++17 -msimd128 -ffp-contract=off -fno-exceptions -fno-rtti bridge.cpp -o firing-order.wasm \
     -sSTANDALONE_WASM --no-entry -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=33554432 -sSTACK_SIZE=1048576
printf 'window.FIRING_ORDER_WASM="%s";\n' "$(base64 firing-order.wasm | tr -d '\n')" > ../public/engine.js
rm firing-order.wasm
