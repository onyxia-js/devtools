# Onyxia DevTools app

The app uses the shared workspace UI from `onyxia/devtools/ui`. Its One config selects the workspace, Styles, [Coreframe Dev](../src/devtools/coreframe/README.md), and [Queries](../src/devtools/queries/README.md) contributions. Edit that list to choose which modules contribute tabs.

Install the repository dependencies, then start the connected sandbox from the repository root. The launcher starts One and the local relay and opens a paired sandbox tab.

```sh
bun install --frozen-lockfile
bun run devtools:sandbox
```

In a second terminal, open the native DevTools window.

```sh
cd devtools-app
one dev --target macos
```

The window selects the only connected session automatically. In **Tweaks**, click **Increase Step** once. In **Actions**, click **Run** next to **Increment**. The sandbox should show `Count 2`. In **Sessions**, confirm the paired sandbox is listed. Open **Logs**, then run `console.warn('DevTools log check')` in the paired browser tab's console and search for `DevTools log check`. Reload the paired tab to reconnect to its session with fresh app state.

For a web preview with sample data or the headless smoke test, run these commands from `devtools-app/`.

```sh
one dev
one test
```

To try the sandbox on a mobile device, run one of these commands from the repository root.

```sh
bun run devtools:sandbox --target ios-simulator
bun run devtools:sandbox --target android
```

Both targets launch native apps. `ios-simulator` uses the configured iPhone 18 Pro simulator and supports live reload. `android` builds a debug APK, installs it with ADB, and launches it on a single USB-connected Android device. The Android build requires an Android-capable One CLI on x86_64 Linux with the Android SDK, NDK, and Java installed. DevTools pairing is currently available in the desktop web sandbox.
