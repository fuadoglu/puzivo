# Native development qualification, 2026-12-04

The local workstation has Command Line Tools and lacks the complete iOS build environment, the Android API 37 compile platform and a connected test device. These checks use standard GitHub-hosted runners.

| Platform | Observed result |
| --- | --- |
| iOS iPhone 17 simulator | Xcode 26.4.1 built and installed the development application. Expo opened the launcher. The initial UI check failed when the launcher used a LAN URL for the localhost Metro server. [iOS run](https://github.com/fuadoglu/puzivo/actions/runs/47339057412/job/145061858433). |
| Android emulator | Java 17, the API 37 compile platform and the API 36 virtual device boot passed in GitHub Actions after the runtime library and AVD fixes. The previous native development job was cancelled before it recorded a complete launch. [Android run](https://github.com/fuadoglu/puzivo/actions/runs/47340654939/job/145067317016). |

The retry explicitly opens the development launcher against the loopback Metro server on both platforms. Android also has a separate clean-install, embedded bundle check that turns off emulator networking and completes the starter puzzle. The scripts and runner changes are on the native verification branch. Final two-platform UI results and clean native offline first play remain open. [Retry](https://github.com/fuadoglu/puzivo/actions/runs/47345317445) · [Native branch](https://github.com/fuadoglu/puzivo/tree/codex/p01-native-verification).
