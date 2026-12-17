# Onyxia DevTools app

The macOS viewer, web preview, and Bun package for inspecting One apps. The desktop app uses the public `@onyxia-js/devtools/ui/macos` entry point.

## Use the package

Migrate imports from `onyxia/devtools` to `@onyxia-js/devtools`, keeping each suffix. Build a local package with `bun install --frozen-lockfile` and `bun pm pack`. Install the resulting tarball in the consuming app alongside One and Onyxia.

Use the [plugin](src/README.md) to select [workspace](src/workspace/README.md) and [Styles](src/styles/README.md) contributions. In the inspected app, enable instrumentation and connect the [bridge](src/bridge/README.md). For element picking, add the [web inspector](src/bridge/web/README.md).

```ts
// one.config.ts in the inspected app
import { devtoolsPlugin } from '@onyxia-js/devtools'

export default {
  bun: {
    plugins: [
      devtoolsPlugin({
        instrumentation: ['@onyxia-js/devtools/workspace', '@onyxia-js/devtools/styles'],
      }),
    ],
  },
}
```

In the viewer, register [custom tabs](src/ui/README.md) with `panels`. Use `modules` to enable both capabilities in a combined app.

```ts
import { devtoolsPlugin } from '@onyxia-js/devtools'

const viewer = devtoolsPlugin({ panels: ['@onyxia-js/devtools/workspace', '@onyxia-js/devtools/styles'] })
```

The [sandbox launcher](scripts/devtools-sandbox.ts) demonstrates pairing. The Bun relay scopes tickets to the inspected origin. Keep the panel grant private. Discovery records and messages must match the current protocol version.

```ts
import { startDevtoolsRelay } from '@onyxia-js/devtools/relay'
import { protocolVersion } from '@onyxia-js/devtools/protocol'

const relay = startDevtoolsRelay('http://127.0.0.1:3000')
const discovery = {
  v: protocolVersion,
  instanceId: crypto.randomUUID(),
  project: "Example",
  endpoint: relay.endpoint,
  panelGrant: relay.panelGrant,
}
const ticket = relay.createTicket()
// Pass the ticket to the inspected app. Stop the relay when the session ends.
await relay.stop()
```

## Run the macOS app

With Bun and the One CLI installed, run these commands in this checkout.

```sh
bun install --frozen-lockfile
bun run dev
```

## Connect a sandbox

In a second terminal, run this command from the same DevTools checkout. The launcher starts One and the local relay and opens a paired sandbox tab.

```sh
bun run sandbox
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

To try the sandbox on a mobile device, run one of these commands from the DevTools repository root.

```sh
bun run sandbox --target ios-simulator
bun run sandbox --target android
```

Both targets launch native apps. `ios-simulator` uses the configured iPhone 18 Pro simulator and supports live reload. `android` builds a debug APK, installs it with ADB, and launches it on a single USB-connected Android device. The Android build requires an Android-capable One CLI on x86_64 Linux with the Android SDK, NDK, and Java installed. DevTools pairing is currently available in the desktop web sandbox.
