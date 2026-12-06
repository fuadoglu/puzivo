# Native builds and offline first play

The initial offline jobs passed on disposable GitHub-hosted devices. They checked that PUZIVO was absent, disabled network access, installed the app with its JavaScript bundle embedded, used the preview, solved the 2×3 board in three swaps and asserted the completion banner and replay control. The app launch used no Metro server.

| Check | Tested revision | Environment | Result |
| --- | --- | --- | --- |
| Fresh offline first play on iOS | `6638fc974e0d070bdf0f39ee0f223354c9958e1c` | macOS 26.7.2, Xcode 26.4.1, iPhone 17 simulator with iOS 26.4 | Passed with exit 0. A pinned external HTTPS connection failed with the temporary packet filter active. The runner removed the test filter after the flow. [Job log](https://github.com/fuadoglu/puzivo/actions/runs/47564004682/job/145811521906) |
| Fresh offline first play on Android | `513221ed4a99c6c061d0bc33ad65eb343cbbfb7e` | Ubuntu 24.04 x64, JDK 17.0.21.1, Gradle 9.4.1, compile SDK 37.0, NDK 27.1.12297006, Pixel 6 emulator with Android 16 | Passed with exit 0. ADB reported no active default network before the fresh APK install. [Job log](https://github.com/fuadoglu/puzivo/actions/runs/47564121943/job/145811893029) |
| Android development build | `26a853bafe899029a84814f00d47f87c27cbc21c` | Pixel 6 emulator with Android 16 | Passed with exit 0. Maestro exercised the game preview, routed to the native test screen, detected Hermes, evaluated a Skia path and tapped a real gesture whose worklet ran. [Job log](https://github.com/fuadoglu/puzivo/actions/runs/47565696982/job/145816844661) |

The initial iOS development job compiled and installed, reached the puzzle and could see the preview control. The preview-label transition failed. The retry opens the development client with the loopback address on the first intent and targets the preview pressable by an explicit identifier. The flow still checks the visible label transition. [Previous iOS development job](https://github.com/fuadoglu/puzivo/actions/runs/47564004682/job/145811521743) · [Current revision run](https://github.com/fuadoglu/puzivo/actions/runs/47566996948).

At `254a6b7ab3d68276b68528672553024657159997`, iOS and Android both passed the offline flow again after the preview identifier was added. Android development also passed. Clean workspace checks, the Expo exports and all five Chromium tests passed locally. The pinned standalone Hermes runtime matched all 24 game vectors. [iOS offline job](https://github.com/fuadoglu/puzivo/actions/runs/47566996948/job/145820901712) · [Android offline job](https://github.com/fuadoglu/puzivo/actions/runs/47566996948/job/145820901709) · [Android development job](https://github.com/fuadoglu/puzivo/actions/runs/47566996948/job/145820901756).

The iOS development flow still failed to observe the preview transition with the preview identifier and a single loopback launch. Its retry keeps the normal native stack and injects the test-only navigation link inside the starter screen. That retry retains the application and module assertions and saves UI artifacts on failure. [iOS development job](https://github.com/fuadoglu/puzivo/actions/runs/47566996948/job/145820901395).

On the next Android development attempt the starter rendered, but an emulator OS `Process system isn't responding` modal blocked Maestro. The retry handles only that exact OS dialog, then reruns all development assertions once. [Android job](https://github.com/fuadoglu/puzivo/actions/runs/47571243432/job/145834337376) · [Failure screenshot](https://github.com/fuadoglu/puzivo/actions/runs/47571243432/artifacts/15954608722).

## Development build acceptance

| Platform | Tested revision | Result |
| --- | --- | --- |
| iOS | `78ac1c62d64c509e16157465b714a7033e595aeb` | Exit 0 with the normal native stack and in-screen test link. Preview and the test route opened. Hermes, the Skia path and the native gesture worklet passed. [Job log](https://github.com/fuadoglu/puzivo/actions/runs/47571243432/job/145834337706) |
| Android | `2978951c550ab8a60f59a1fe9296f2113f071072` | Exit 0. Preview, the in-screen Router link, Hermes, the Skia path and native gesture worklet passed. The OS-dialog recovery was not needed for this successful attempt. [Job log](https://github.com/fuadoglu/puzivo/actions/runs/47572852134/job/145839424345) |

The Android offline flow also passed at `2978951`. The iOS development evidence uses the earlier revision because the subsequent change only adds Android-specific recovery after a failed flow. All three integration checks passed on `78ac1c6`. [Android offline job](https://github.com/fuadoglu/puzivo/actions/runs/47572852134/job/145839424085) · [Foundation, workspace and database jobs](https://github.com/fuadoglu/puzivo/actions/runs/47571287556).

## Review and limits

Android development and release compile ahead of emulator boot, use only the emulator ABI and cap Gradle workers at two. The first passing Android release build took 10m 38s. The iOS and Android runs use standard GitHub-hosted runners in this public repository. Those timings describe CI pipeline work and provide no app cold-start or frame-rate measurements. [GitHub-hosted runner specifications](https://docs.github.com/en/actions/reference/runners/github-hosted-runners#standard-github-hosted-runners-for-public-repositories).

The iOS egress block and Android radio controls run on disposable test hosts. Cleanup removes the test firewall rule and releases its temporary reference. The development-only route is confined to the disposable checkout, and separate offline jobs build the app from a checkout without that route. The store-signing, real-device usability and accessibility gates require separate evidence. The dependency audit exit was 0 at the high-severity threshold and reported two moderate findings. This was a self-review.
