#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

platform="${1:-}"
case "$platform" in ios|android) ;; *) exit 2 ;; esac
device="${PUZIVO_SIMULATOR_ID:?Set the booted simulator or emulator ID}"
scratch="${RUNNER_TEMP:-${TMPDIR:-/tmp}}"
fixture=apps/mobile/app/native-module-smoke.tsx
home=apps/mobile/app/index.tsx
test ! -e "$fixture"
original_home=$(mktemp "$scratch/puzivo-home.XXXXXX")
metro_pid=
cleanup() {
  code=$?
  if [[ -n "$metro_pid" ]]; then kill "$metro_pid" 2>/dev/null || true; fi
  cp "$original_home" "$home"
  rm -f "$original_home" "$fixture"
  if [[ "$code" != 0 ]]; then
    if [[ -f "$scratch/puzivo-metro.log" ]]; then
      tail -n 100 "$scratch/puzivo-metro.log"
    fi
    if [[ "$platform" == android ]]; then
      adb -s "$device" logcat -d -t 300 -s AndroidRuntime ReactNativeJS Expo DevLauncher || true
    fi
  fi
}
cp "$home" "$original_home"
trap cleanup EXIT
cp tests/native/module-smoke.tsx "$fixture"

# Keep the production native stack and mount the test link in its own screen.
node --input-type=module - "$home" <<'NODE'
import { readFileSync, writeFileSync } from "node:fs";

const screen = process.argv[2];
const source = readFileSync(screen, "utf8");
const instructions = /<Text(?=\s)[^>]*\btestID="starter-instructions"[^>]*>[\s\S]*?<\/Text>/g;
if ([...source.matchAll(instructions)].length !== 1) {
  throw new Error("The starter screen must expose one instructions element for the smoke route.");
}
const link = '<Link href="/native-module-smoke" style={styles.mode}>Open native module checks</Link>';
writeFileSync(screen, 'import { Link } from "expo-router";\n' + source.replace(
  instructions, (element) => `${element}\n            ${link}`,
));

NODE

node --version
pnpm --version
maestro --version
pnpm --filter @puzivo/first-play... build
pnpm --filter @puzivo/mobile typecheck
pnpm --filter @puzivo/mobile exec expo start --dev-client --localhost --port 8081 > "$scratch/puzivo-metro.log" 2>&1 &
metro_pid=$!
for attempt in $(seq 1 40); do
  if curl --fail --silent http://127.0.0.1:8081/status >/dev/null; then break; fi
  kill -0 "$metro_pid"
  sleep 1
done
curl --fail --silent http://127.0.0.1:8081/status
# The first launch on both virtual devices should use Metro's loopback URL.
export REACT_NATIVE_PACKAGER_HOSTNAME=127.0.0.1
if [[ "$platform" == ios ]]; then
  pnpm --filter @puzivo/mobile exec expo run:ios --device "$device" --no-bundler
else
  # Start with the forwarded URL. A second intent can arrive while the Android
  # dev launcher is still loading its first URL and be ignored.
  adb -s "$device" reverse tcp:8081 tcp:8081
  pnpm --filter @puzivo/mobile exec expo run:android --device "$device" --no-bundler \
    --binary android/app/build/outputs/apk/debug/app-debug.apk
fi

run_development_smoke() {
  maestro --device "$device" test --test-output-dir "$scratch/puzivo-maestro" tests/native/development.yaml
}

if run_development_smoke; then
  exit 0
fi

# Recover only the emulator OS dialog. An app ANR or a failed assertion still
# fails unless the Android system modal is visible and the entire smoke passes.
if [[ "$platform" == android ]] && maestro --device "$device" test \
  --test-output-dir "$scratch/puzivo-maestro" tests/native/android-system-recovery.yaml; then
  run_development_smoke
else
  exit 1
fi
