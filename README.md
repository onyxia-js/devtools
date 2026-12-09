# Onyxia DevTools app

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

The window selects the only connected session automatically. In **Tweaks**, click **Increase Step** once. In **Actions**, click **Run** next to **Increment**. The sandbox should show `Count 2`. Reload the paired tab to reconnect to its session with fresh app state.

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

`ios-simulator` launches the native sandbox on the configured iPhone 18 Pro simulator. DevTools pairing is available in the web sandbox. `android` uses ADB to open the paired web sandbox in the browser on a single USB-connected Android device with USB debugging enabled. The pinned One release lacks native Android support.
