# Bartsim motion engine

`motion.blood` builds to `app/static/scripts/bartsim.wasm`, a freestanding module with no host imports. The three motion exports take and return `f64` values (JavaScript numbers):

| Export | Inputs | Returns |
| --- | --- | --- |
| `drift(t, phase)` | Elapsed seconds and phase offset in radians | Horizontal wind velocity, roughly ±45 px/s |
| `wash(dx, dy, radius)` | Head minus drone in pixels (positive `dy` means below), and effect radius in pixels | Outward horizontal velocity in px/s; zero above the drone or at and beyond the radius |
| `spring(delta, velocity, dt)` | Target minus position in pixels, current velocity in px/s, and frame step in seconds | Updated velocity in px/s; call once per axis and advance position by `velocity * dt` |

Use frame steps of at most 50 ms for pursuit. For a longer frame, cap the simulation step or substep so the velocity update and position advance use the same step. The spring leaves velocity unchanged for nonpositive `dt`.

## Rebuild on Ubuntu x86-64

This uses [anomalyco Blood v0.0.19](https://github.com/anomalyco/blood/releases/tag/v0.0.19) and LLVM 21. On Ubuntu 26.04, with the system `libllvm21` present, the following downloads and extracts the additional tools without installing packages. Start at the repository root:

```sh
toolchain="$HOME/tmp/2026-12-23-bartsim/blood"
mkdir -p "$toolchain/packages" "$toolchain/llvm"
(
    set -eu
    cd "$toolchain"
    archive=blood-0.0.19-linux-x86_64.tar.gz
    curl -fsSLo "$archive" "https://github.com/anomalyco/blood/releases/download/v0.0.19/$archive"
    printf '%s  %s\n' 1ed9c1a22f26a5de04901a0cd2ac4e5dc86fc74dc1151231d30cc01f88a1b9c8 "$archive" | sha256sum -c
    tar -xzf "$archive"
    cd packages
    apt download clang-21 libclang-cpp21 lld-21
    for package in *.deb; do dpkg-deb -x "$package" ../llvm; done
)

(
    set -eu
    cd bartsim
    llvm="$toolchain/llvm/usr/lib"
    export LD_LIBRARY_PATH="$llvm/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
    export BLOOD_CC="$llvm/llvm-21/bin/clang"
    export BLOOD_WASM_LD="$llvm/llvm-21/bin/wasm-ld"
    "$toolchain/blood" --db "$toolchain/bartsim-store" build bartsim.drift \
        --emit cdylib --target wasm32-unknown-unknown --release --opt z \
        -o ../app/static/scripts/bartsim.wasm
)

node bartsim/test.mjs
```

If `libllvm21` is missing, add `libllvm21` to the `apt download` line so it is extracted alongside `libclang-cpp21`. The test uses Node.js; the build does not depend on it.
