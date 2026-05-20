#!/bin/sh
set -eu

CLIENT_ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
WASM_ROOT="${CLIENT_ROOT}/src/vendor/signal-wasm"
WASM_OUT="${WASM_ROOT}/pkg"
CARGO_TARGET_DIR="${CLIENT_ROOT}/.cache/signal-wasm-target"
RUST_DOCKER_IMAGE="${SIGNAL_WASM_RUST_IMAGE:-rust:1.91-bookworm}"

if [ ! -f "${WASM_ROOT}/Cargo.toml" ]; then
  echo "signal-wasm Cargo.toml was not found at ${WASM_ROOT}" >&2
  exit 1
fi

has_signal_wasm_pkg() {
  [ -f "${WASM_OUT}/signal_wasm.js" ] && [ -f "${WASM_OUT}/signal_wasm_bg.wasm" ]
}

build_signal_wasm_locally() {
  if command -v rustup >/dev/null 2>&1; then
    echo "Ensuring wasm32-unknown-unknown target is installed."
    rustup target add wasm32-unknown-unknown
  fi

  cd "${WASM_ROOT}"
  echo "Starting local wasm-pack build for signal-wasm."
  CARGO_TARGET_DIR="${CARGO_TARGET_DIR}" wasm-pack build --target web --release --out-dir "${WASM_OUT}"
  echo "Finished local wasm-pack build for signal-wasm."
}

build_signal_wasm_with_docker() {
  docker run --rm \
    -v "${WASM_ROOT}:/work" \
    -v "${CARGO_TARGET_DIR}:/target" \
    -w /work \
    "${RUST_DOCKER_IMAGE}" \
    sh -lc 'set -eu; export PATH="/usr/local/cargo/bin:$PATH"; export CARGO_TARGET_DIR=/target; echo "Installing native Signal WASM build dependencies."; apt-get update && apt-get install -y --no-install-recommends protobuf-compiler && rm -rf /var/lib/apt/lists/*; echo "Ensuring wasm32-unknown-unknown target is installed."; rustup target add wasm32-unknown-unknown; echo "Installing wasm-pack in Docker container."; cargo install wasm-pack --locked; echo "Starting Docker wasm-pack build for signal-wasm."; wasm-pack build --target web --release --out-dir pkg; echo "Finished Docker wasm-pack build for signal-wasm."'
}

if has_signal_wasm_pkg && [ "${FORCE_SIGNAL_WASM_BUILD:-0}" != "1" ]; then
  echo "Reusing existing generated Signal WASM pkg."
elif command -v wasm-pack >/dev/null 2>&1; then
  echo "Building Signal WASM with local wasm-pack."
  build_signal_wasm_locally
elif command -v docker >/dev/null 2>&1; then
  echo "Building Signal WASM inside Docker image ${RUST_DOCKER_IMAGE}."
  build_signal_wasm_with_docker
else
  echo "Signal WASM pkg is missing and neither wasm-pack nor Docker is available to build it." >&2
  exit 1
fi

if ! has_signal_wasm_pkg; then
  echo "Signal WASM build did not produce ${WASM_OUT}/signal_wasm.js and ${WASM_OUT}/signal_wasm_bg.wasm." >&2
  exit 1
fi

echo "Signal WASM browser artifacts generated in ${WASM_OUT}"
