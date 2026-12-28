#!/bin/sh
# Builds wasm.ts for `npm run web`. Needs Emscripten.
set -e
cd "$(dirname "$0")"
em++ -O3 -std=c++20 -msimd128 -ffp-contract=off -fno-exceptions -fno-rtti wasm.cpp ../cpp/RevCore.cpp ../cpp/SimA.cpp ../cpp/SimB.cpp -o core.wasm \
     -sSTANDALONE_WASM --no-entry -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=67108864 -sSTACK_SIZE=1048576
printf '// Built by build.sh.\nexport default "%s";\n' "$(base64 core.wasm | tr -d '\n')" > wasm.ts
rm core.wasm
