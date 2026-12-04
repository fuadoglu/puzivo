#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

platform="${1:-}"
case "$platform" in ios|android) ;; *) exit 2 ;; esac
device="${PUZIVO_SIMULATOR_ID:?Set the booted simulator or emulator ID}"
scratch="${RUNNER_TEMP:-${TMPDIR:-/tmp}}"
fixture=apps/mobile/app/native-module-smoke.tsx
test ! -e "$fixture"
cp tests/native/module-smoke.tsx "$fixture"
metro_pid=
cleanup() {
  code=$?
  if [[ -n "$metro_pid" ]]; then kill "$metro_pid" 2>/dev/null || true; fi
  unlink "$fixture"
  if [[ "$code" != 0 && -f "$scratch/puzivo-metro.log" ]]; then
    tail -n 100 "$scratch/puzivo-metro.log"
  fi
}
trap cleanup EXIT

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
pnpm --filter @puzivo/mobile exec expo "run:$platform" --device "$device" --no-bundler

# The build command starts the dev launcher using its default LAN address.
# Both virtual devices in this workflow can reach Metro through loopback.
launch_url='exp+puzivo://?__expo_url=http%3A%2F%2F127.0.0.1%3A8081&__expo_disable_onboarding=1&__expo_disable_fab=1'
if [[ "$platform" == ios ]]; then
  xcrun simctl openurl "$device" "$launch_url"
else
  adb -s "$device" reverse tcp:8081 tcp:8081
  adb -s "$device" shell am start -W -a android.intent.action.VIEW -d "'${launch_url}'" me.puzivo.app
fi
maestro --device "$device" test tests/native/development.yaml
