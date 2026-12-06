#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

platform="${1:-}"
suite="${2:-first-play}"
device="${PUZIVO_SIMULATOR_ID:?Set the disposable simulator or emulator ID}"
scratch="${RUNNER_TEMP:?Set the CI runner temporary directory}"
app_id=me.puzivo.app
anchor=com.apple/puzivo-first-play
pf_token=
pf_rule_file=
pf_anchor_installed=false
photo_flow_dir=
checks_failed=0

test "${GITHUB_ACTIONS:-}" = true
test ! -e apps/mobile/app/native-module-smoke.tsx
case "$suite" in first-play|appearance) ;; *) exit 2 ;; esac

cleanup() {
  code=$?
  set +e
  if [[ "$pf_anchor_installed" == true ]]; then
    sudo -n pfctl -a "$anchor" -F rules || code=1
  fi
  if [[ -n "$pf_token" ]]; then
    sudo -n pfctl -X "$pf_token" || code=1
  fi
  if [[ -n "$pf_rule_file" ]]; then
    rm -f "$pf_rule_file"
  fi
  if [[ -n "$photo_flow_dir" ]]; then
    rm -f "$photo_flow_dir/local-photo.yaml" "$photo_flow_dir/prepare-saved-starter.yaml" "$photo_flow_dir/puzivo-ci-photo.png"
    rmdir "$photo_flow_dir" || code=1
  fi
  exit "$code"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if lsof -nP -iTCP:8081 -sTCP:LISTEN; then
  echo "The Metro port is listening." >&2
  exit 1
fi

install_clean() {
  case "$platform" in
    ios)
      if xcrun simctl get_app_container "$device" "$app_id" app >/dev/null 2>&1; then
        xcrun simctl uninstall "$device" "$app_id"
      fi
      if xcrun simctl get_app_container "$device" "$app_id" app >/dev/null 2>&1; then
        echo "The app is still installed on the simulator." >&2
        exit 1
      fi
      xcrun simctl install "$device" "$app"
      ;;
    android)
      if [[ -n "$(adb -s "$device" shell pm list packages "$app_id")" ]]; then
        adb -s "$device" uninstall "$app_id"
      fi
      test -z "$(adb -s "$device" shell pm list packages "$app_id")"
      adb -s "$device" install "$app"
      ;;
  esac
}

run_suite() {
  local suite="$1"
  local flow_dir="$2"
  local flow="$3"
  local output="$scratch/puzivo-maestro-$suite"
  mkdir -p "$output"
  if (
    cd "$flow_dir" &&
      maestro --device "$device" test --test-output-dir "$output" \
        --debug-output "$output" "$flow" 2>&1 | tee "$output/console.log"
  ); then
    printf 'Native suite %s passed.\n' "$suite"
  else
    printf 'Native suite %s failed.\n' "$suite" >&2
    checks_failed=1
  fi
}

case "$platform" in
  ios)
    pnpm --filter '@puzivo/mobile^...' build
    pnpm --filter @puzivo/mobile exec expo prebuild --platform ios
    xcodebuild -workspace apps/mobile/ios/PUZIVO.xcworkspace -scheme PUZIVO \
      -configuration Release -sdk iphonesimulator -destination "id=$device" \
      -derivedDataPath "$scratch/puzivo-ios-release" CODE_SIGNING_ALLOWED=NO -quiet build
    app="$scratch/puzivo-ios-release/Build/Products/Release-iphonesimulator/PUZIVO.app"
    test -s "$app/main.jsbundle"
    # The simulator uses the Mac's network. Deny external egress during the
    # install and first launch, leaving the local UI driver transport available.
    probe_host=github.com
    probe_ip=$(curl --ipv4 --noproxy '*' --fail --silent --show-error --max-time 10 \
      --output /dev/null --write-out '%{remote_ip}' "https://$probe_host/")
    test -n "$probe_ip"
    active_pf_rules=$(sudo -n pfctl -sr)
    if [[ -z "$active_pf_rules" ]]; then
      sudo -n pfctl -f /etc/pf.conf
      active_pf_rules=$(sudo -n pfctl -sr)
    fi
    printf '%s\n' "$active_pf_rules" | grep -F 'anchor "com.apple/*"'
    pf_rule_file=$(mktemp "$scratch/puzivo-pf.XXXXXX")
    printf '%s\n' 'block drop out quick on ! lo0 all' > "$pf_rule_file"
    pf_anchor_installed=true
    sudo -n pfctl -a "$anchor" -f "$pf_rule_file"
    pf_result=$(sudo -n pfctl -E 2>&1)
    pf_token=$(printf '%s\n' "$pf_result" | awk '/Token[[:space:]]*:/ {print $NF}')
    test -n "$pf_token"
    sudo -n pfctl -a "$anchor" -sr
    if curl --noproxy '*' --resolve "$probe_host:443:$probe_ip" \
      --silent --max-time 4 --output /dev/null "https://$probe_host/"; then
      echo "Simulator host egress is still available." >&2
      exit 1
    fi
    echo "Verified that a reachable external HTTPS endpoint is offline on the simulator host."
    ;;
  android)
    [[ "$device" =~ ^emulator-[0-9]+$ ]]
    app=apps/mobile/android/app/build/outputs/apk/release/app-release.apk
    unzip -t "$app" assets/index.android.bundle
    adb -s "$device" reverse --remove-all
    adb -s "$device" shell cmd connectivity airplane-mode enable
    adb -s "$device" shell svc wifi disable
    adb -s "$device" shell svc data disable
    test "$(adb -s "$device" shell settings get global airplane_mode_on | tr -d '\r')" = 1
    test "$(adb -s "$device" shell settings get global wifi_on | tr -d '\r')" = 0
    # ConnectivityService reports its default network after the radio changes.
    for attempt in $(seq 1 15); do
      if adb -s "$device" shell dumpsys connectivity | grep -E '^Active default network: (none|null)[[:space:]]*$'; then
        break
      fi
      sleep 1
    done
    adb -s "$device" shell dumpsys connectivity | grep -E '^Active default network: (none|null)[[:space:]]*$'
    ;;
  *) exit 2 ;;
esac

install_clean
if [[ "$suite" == appearance ]]; then
  node scripts/check-native-appearance.mjs "$platform" "$device" "$scratch/puzivo-native-appearance"
  exit 0
fi
run_suite first-play tests/native first-play.yaml

install_clean
run_suite pack tests/native offline-pack.yaml

install_clean
photo_flow_dir=$(mktemp -d "$scratch/puzivo-photo-flow.XXXXXX")
cp tests/native/local-photo.yaml tests/native/prepare-saved-starter.yaml "$photo_flow_dir/"
seed_photo="$photo_flow_dir/puzivo-ci-photo.png"
node --input-type=module - "$seed_photo" <<'NODE'
import { createRequire } from "node:module";
const requireMedia = createRequire(new URL("./packages/media-pipeline/package.json", import.meta.url));
const sharp = requireMedia("sharp");
const width = 360;
const height = 240;
const image = Buffer.alloc(width * height * 3);
for (let offset = 0; offset < image.length; offset += 3) {
  const x = (offset / 3) % width;
  const y = Math.floor(offset / 3 / width);
  image[offset] = Math.floor(x * 255 / width);
  image[offset + 1] = Math.floor(y * 255 / height);
  image[offset + 2] = 100;
}
await sharp(image, { raw: { width, height, channels: 3 } }).png().toFile(process.argv[2]);
NODE

if [[ "$platform" == android ]]; then
  # Put the synthetic image in the disposable emulator's public photo library.
  # The production app still receives access through the OS picker.
  collection=content://media/external_primary/images/media
  echo 'Inserting the synthetic Android gallery fixture.'
  adb -s "$device" shell content insert --uri "$collection" \
    --bind '_display_name:s:puzivo-ci-photo.png' --bind 'mime_type:s:image/png' \
    --bind 'relative_path:s:Pictures/PUZIVO/'
  row=$(adb -s "$device" shell \
    "content query --uri '$collection' --projection _id --where \"_display_name = 'puzivo-ci-photo.png'\"" \
    | tr -d '\r')
  if ! [[ "$row" =~ ^Row:\ 0\ _id=([1-9][0-9]*)$ ]]; then
    printf 'Expected one published fixture row. MediaStore returned: %s\n' "$row" >&2
    exit 1
  fi
  image_uri="$collection/${BASH_REMATCH[1]}"
  echo 'Writing and comparing the Android gallery fixture bytes.'
  adb -s "$device" shell -T content write --uri "$image_uri" < "$seed_photo"
  cmp "$seed_photo" <(adb -s "$device" exec-out content read --uri "$image_uri")
  echo 'Verified the published Android gallery fixture bytes.'
fi

run_suite photo "$photo_flow_dir" local-photo.yaml
exit "$checks_failed"
