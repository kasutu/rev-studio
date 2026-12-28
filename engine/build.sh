#!/bin/sh
# Builds ../public/engine.js (the simulation as WebAssembly, base64) from firing-order.cpp, and engine-32.wasm and
# engine-24.wasm, which simulate at 32 and 24 kHz for slow devices. Needs Emscripten.
set -e
cd "$(dirname "$0")"
for r in 48 32 24; do
  t=$(mktemp -d)
  sed "s/^constexpr int    RATE = 48000;/constexpr int    RATE = ${r}000;/" firing-order.cpp > "$t/firing-order.cpp"
  grep -q "RATE = ${r}000;" "$t/firing-order.cpp"
  cp bridge.cpp cars.hpp "$t"
  em++ -O3 -std=c++17 -msimd128 -ffp-contract=off -fno-exceptions -fno-rtti "$t/bridge.cpp" -o "$t/out.wasm" \
       -sSTANDALONE_WASM --no-entry -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=33554432 -sSTACK_SIZE=1048576
  if [ $r = 48 ]; then printf 'window.FIRING_ORDER_WASM="%s";\n' "$(base64 "$t/out.wasm" | tr -d '\n')" > ../public/engine.js
  else cp "$t/out.wasm" "../public/engine-$r.wasm"; fi
  rm -r "$t"
done
