#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

platform="${1:-}"
case "$platform" in ios|android) ;; *) exit 2 ;; esac
device="${PUZIVO_SIMULATOR_ID:?Set the booted simulator or emulator ID}"
scratch="${RUNNER_TEMP:-${TMPDIR:-/tmp}}"
fixture=apps/mobile/app/native-module-smoke.tsx
home=apps/mobile/starter-round.tsx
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
pnpm --filter '@puzivo/mobile^...' build
pnpm --filter @puzivo/mobile typecheck
if [[ "$platform" == ios ]]; then
  # Compile before starting Metro to keep the simulator's first request away
  # from CocoaPods and Xcode contention on cold runners.
  pnpm --filter @puzivo/mobile exec expo prebuild --platform ios
  xcodebuild -workspace apps/mobile/ios/PUZIVO.xcworkspace -scheme PUZIVO \
    -configuration Debug -sdk iphonesimulator -destination "id=$device" \
    -derivedDataPath "$scratch/puzivo-ios-development" CODE_SIGNING_ALLOWED=NO -quiet build
  xcrun simctl install "$device" \
    "$scratch/puzivo-ios-development/Build/Products/Debug-iphonesimulator/PUZIVO.app"
fi

export REACT_NATIVE_PACKAGER_HOSTNAME=127.0.0.1
pnpm --filter @puzivo/mobile exec expo start --dev-client --localhost --port 8081 > "$scratch/puzivo-metro.log" 2>&1 &
metro_pid=$!
for attempt in $(seq 1 40); do
  if curl --fail --silent http://127.0.0.1:8081/status >/dev/null; then break; fi
  kill -0 "$metro_pid"
  sleep 1
done
curl --fail --silent http://127.0.0.1:8081/status

if [[ "$platform" == ios ]]; then
  # The pinned iOS launcher does a HEAD probe before its manifest GET.
  # Use its content negotiation and loopback authority for both requests.
  manifest_url=http://127.0.0.1:8081/
  manifest_headers=(
    -H 'Expo-Platform: ios'
    -H 'Accept: application/expo+json,application/json'
    -H 'Forwarded: host="127.0.0.1:8081";proto=http'
    -H 'X-Forwarded-Host: 127.0.0.1:8081'
    -H 'X-Forwarded-Proto: http'
  )
  curl --head --fail --silent --show-error --max-time 60 --output /dev/null \
    "${manifest_headers[@]}" "$manifest_url"
  bundle_url=$(
    curl --fail --silent --show-error --max-time 45 \
      "${manifest_headers[@]}" "$manifest_url" |
      node --input-type=module -e '
        import { readFileSync } from "node:fs";
        const asset = JSON.parse(readFileSync(0, "utf8")).launchAsset;
        const url = new URL(asset?.url, "http://127.0.0.1:8081/");
        if (url.origin !== "http://127.0.0.1:8081" || url.searchParams.get("platform") !== "ios") {
          throw new Error("Expected a local iOS Metro launch bundle");
        }
        console.log(url.href);
      '
  )
  curl --fail --silent --show-error --max-time 180 --output /dev/null "$bundle_url"
  # Leave margin below the launcher's 10-second manifest request timeout.
  check_manifest() {
    local method="$1"
    shift
    curl "$@" --fail --silent --show-error --max-time 8 --output /dev/null \
      --write-out "iOS Metro $method %{http_code} in %{time_total}s\n" \
      "${manifest_headers[@]}" "$manifest_url"
  }
  check_manifest HEAD --head
  check_manifest GET
  printf '%s\n' 'iOS Metro manifest and bundle are ready.'
  xcrun simctl openurl "$device" 'exp+puzivo://?__expo_url=http%3A%2F%2F127.0.0.1%3A8081%2F&__expo_disable_fab=1&__expo_disable_auto_launch=1&__expo_disable_onboarding=1'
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
