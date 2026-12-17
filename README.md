# Onyxia DevTools app

The app uses the shared workspace UI from `onyxia/devtools/ui`. Its One config selects the workspace and Styles contributions with `devtoolsPlugin({ modules: ['onyxia/devtools/workspace', 'onyxia/devtools/styles'] })`. Edit that list to choose which modules contribute tabs.

## Run the macOS app

With Bun and the One CLI installed, run these commands in this checkout.

```sh
bun install --frozen-lockfile
bun run dev
```

The macOS route loads the built live window directly from the pinned Onyxia package because it has no public export. Check that path and run the macOS test when upgrading Onyxia.

## Connect a sandbox

In a second terminal, run these commands from the root of an [Onyxia checkout](https://github.com/onyxia-js/onyxia). The launcher starts One and the local relay and opens a paired sandbox tab.

```sh
bun install --frozen-lockfile
bun run devtools:sandbox
```

The window selects the only connected session automatically. In **Tweaks**, click **Increase Step** once. In **Actions**, click **Run** next to **Increment**. The sandbox should show `Count 2`. In **Sessions**, confirm the paired sandbox is listed. Open **Logs**, then run `console.warn('DevTools log check')` in the paired browser tab's console and search for `DevTools log check`. Reload the paired tab to reconnect to its session with fresh app state.

## Preview and test

Run the web preview with sample data or the checks separately from this checkout.

```sh
bun run web
bun run check
bun run test
one test --target macos
```

To try the sandbox on a mobile device, run one of these commands from the Onyxia repository root.

```sh
bun run devtools:sandbox --target ios-simulator
bun run devtools:sandbox --target android
```

Both targets launch native apps. `ios-simulator` uses the configured iPhone 18 Pro simulator and supports live reload. `android` builds a debug APK, installs it with ADB, and launches it on a single USB-connected Android device. The Android build requires an Android-capable One CLI on x86_64 Linux with the Android SDK, NDK, and Java installed. DevTools pairing is currently available in the desktop web sandbox.
