#!/usr/bin/env bash
# Builds the virtual camera with Zig (pip install ziglang, or set ZIG=path/to/zig).
set -e
cd "$(dirname "$0")"; mkdir -p build
ZIG="${ZIG:-$(ls ../.tools/py/Lib/site-packages/ziglang/zig.exe 2>/dev/null || echo zig)}"
F="-O2 -std=c++17 -s -Wall -Wno-unused-function"; L="-lole32 -loleaut32 -luuid -lstrmiids -ladvapi32 -luser32 -lwinmm"
pids=()
for a in x86_64 x86; do
  "$ZIG" c++ -target $a-windows-gnu -shared $F -fno-exceptions -fno-rtti eyelend_camera.cpp exports.def $L -o build/eyelend-camera-$a.dll & pids+=($!)
  "$ZIG" c++ -target $a-windows-gnu $F camtest.cpp $L -o build/camtest-$a.exe & pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
ls -la build/*.dll build/*.exe
