# 버스 흔들림 계산(C++)을 WebAssembly로 만들기 → public/wasm/ride.wasm
# 필요한 것: 파이썬 + ziglang 꾸러미 (pip install ziglang). 식을 바꾸면 src/engine/ridePhysics.js 도 똑같이 바꾸고 npm test 로 확인
$root = Split-Path $PSScriptRoot -Parent
New-Item -ItemType Directory -Force "$root\public\wasm" | Out-Null
python -m ziglang c++ -target wasm32-freestanding -O2 -fno-exceptions -fno-rtti -ffp-contract=off -nostdlib '-Wl,--no-entry' '-Wl,--strip-all' -o "$root\public\wasm\ride.wasm" "$PSScriptRoot\ride_physics.cpp"
if ($LASTEXITCODE -eq 0) { "ride.wasm $((Get-Item "$root\public\wasm\ride.wasm").Length) bytes" }
