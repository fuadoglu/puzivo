#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

serial="${PUZIVO_SIMULATOR_ID:?Set the disposable Android emulator ID}"
[[ "$serial" =~ ^emulator-[0-9]+$ ]]
test "${GITHUB_ACTIONS:-}" = true
app_id=me.puzivo.app

# A local release variant embeds the bundle and asset. Expo signs it with the
# disposable Android development key, suitable for installing on this emulator.
pnpm --filter @puzivo/mobile exec expo run:android --device "$serial" --variant release --no-bundler
adb -s "$serial" shell am force-stop "$app_id"
adb -s "$serial" reverse --remove tcp:8081
if curl --fail --max-time 2 --silent http://127.0.0.1:8081/status; then
  printf '%s\n' 'The Metro server is still reachable.' >&2
  exit 1
fi
adb -s "$serial" shell cmd connectivity airplane-mode enable
adb -s "$serial" shell svc wifi disable
adb -s "$serial" shell svc data disable
test "$(adb -s "$serial" shell settings get global airplane_mode_on | tr -d '\r')" = 1
test "$(adb -s "$serial" shell settings get global wifi_on | tr -d '\r')" = 0
adb -s "$serial" shell pm clear "$app_id" | grep -Fx Success
maestro --device "$serial" test tests/native/first-play.yaml
