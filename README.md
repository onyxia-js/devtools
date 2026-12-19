# Onyxia DevTools

Onyxia DevTools is a desktop app for inspecting and debugging One apps. View logs, inspect styles, trigger actions, and adjust app settings in real time.

## Platform support

- **macOS** — Run the desktop app on Apple Silicon with macOS 26 or later.
- **Linux** — The experimental viewer requires a source build of One. It has been tested on x86_64 with Wayland.
- **Web** — The browser preview shows the DevTools interface with sample data. For live inspection, pair the desktop app with the [web sandbox](#connect-a-sandbox).
- **iOS and Android** — The native sandboxes run without DevTools pairing.

See [desktop distribution](docs/desktop-distribution.md) for build checks and release prerequisites.

## Use the package

Install `@onyxia-js/devtools` alongside One and Onyxia in the app you want to inspect. To build the package locally, run `bun install --frozen-lockfile` and `bun pm pack` in this checkout, then install the resulting tarball in your app.

If you're migrating from `onyxia/devtools`, replace that prefix with `@onyxia-js/devtools` and keep each import suffix.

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

## Architecture

The inspected app sends data through the bridge to a local Bun relay. The relay connects the app to the desktop viewer and forwards commands back to the app. The macOS and Linux viewers use the package's public `@onyxia-js/devtools/ui/macos` and `@onyxia-js/devtools/ui/linux` entry points, respectively.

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

Both targets launch native apps. `ios-simulator` uses the configured iPhone 18 Pro simulator and supports live reload. `android` builds a debug APK, installs it with ADB, and launches it on a single USB-connected Android device. The Android build requires an Android-capable One CLI on x86_64 Linux with the Android SDK, NDK, and Java installed.

## Component previews on macOS

Run `bun run preview` in this checkout to open the sandbox examples in a separate One window. You can leave the sandbox and DevTools viewer running. The preview process needs no relay or pairing.

### Add previews to a One app

1. Install Devtools and its required TypeScript peer with `bun add -d @onyxia-js/devtools typescript@^6.0.3`. Keep One, React and Onyxia installed in the app. Use the same Bun and One CLI you use for native development.
2. Add the preview module to the plugin in the app's `one.config.ts`.

   ```ts
   import { devtoolsPlugin } from '@onyxia-js/devtools'

   export default {
     bun: {
       plugins: [
         devtoolsPlugin({
           modules: [
             '@onyxia-js/devtools/workspace',
             '@onyxia-js/devtools/styles',
             '@onyxia-js/devtools/preview',
           ],
         }),
       ],
     },
   }
   ```

3. Create `components/Avatar.preview.tsx` beside your component, outside the routes directory.

   ```tsx
   import { Avatar } from './Avatar'

   export function Default() {
     return <Avatar name="Alice" />
   }

   export function LongName() {
     return <Avatar name="Alexandria Montgomery" />
   }
   ```

4. From the app directory, run `bun run onyxia-preview`. Select **Avatar · Compare** to mount both examples. Click a canvas or its title to inspect it without resetting the other examples. Search filters the sidebar. The window follows macOS appearance. Width, height and light/dark controls apply to all canvases. Comparison starts at 300 px per canvas unless you set a width. Each card has its own props, React state, actions, logs and tweak store. **Reset** remounts visible examples. **Reload** also regenerates the catalog for One's development server. **Open source** opens the preview file in the macOS text editor. The footer shows the selected declaration line. Stop the launcher with Ctrl+C.

### Props, tweaks and providers

Use the optional helper for editable primitive props. The component determines the props type. Supply select choices explicitly for a union. Other strings, numbers and booleans get text, number and switch controls. Functions, elements and objects remain local.

```tsx
import { preview } from '@onyxia-js/devtools/preview'
import { Button } from './Button'

const button = preview(Button, { variant: ['primary', 'secondary'] })
export const Primary = button({ variant: 'primary', disabled: false, children: 'Save' })
export const Disabled = button({ variant: 'primary', disabled: true, children: 'Save' })
```

Use `useTweak` from `onyxia/tweaks` anywhere in the tree. Primitive tweaks appear alongside the props. For comparison-safe actions and logs, call `const scope = usePreview()` from `@onyxia-js/devtools/preview`, then use `scope.log(message)` and register a handler in an effect that returns the cleanup from `scope.register(name, handler)`. See [Counter](sandbox/components/Counter.preview.tsx) and [SaveButton](sandbox/components/SaveButton.preview.tsx).

Single-example mode also lists window-wide Onyxia commands (run without arguments), console messages and recorded Panda style calls. These APIs and module-level variables are process-wide. Avoid global mutable fixtures or duplicate global command registrations in comparison mode. Create providers inside the default wrapper in [preview.setup.tsx](sandbox/preview.setup.tsx) at the project root to give each card fresh context.

### Discovery and testing

The plugin scans `**/*.preview.tsx` under its root for uppercase named component exports. Reserve uppercase exports for examples. It reads syntax without executing fixtures. The launcher emits dynamic imports in a temporary `.onyxia-preview-*` One project. Selecting a card loads its module, including any module-level side effects. Bundling into separate chunks depends on One. Ordinary app builds never import this registry. Keep fixtures out of app imports and route discovery.

Set `previews: { include: ['components/**/*.preview.tsx', '../design-system/src/**/*.preview.tsx'] }` in `devtoolsPlugin` to replace the default. IDs use the relative path and export, such as `components/Avatar#LongName`. The launcher rescans every 1.2 seconds. Restart after changing configuration. The host reuses Bun plugins and has its own desktop routes and app settings. Use macOS-compatible imports.

Run `bun run test:preview` after building this package to exercise the sandbox window headlessly. In a consumer, `bun run onyxia-preview --test path/to/test.ts` runs a standalone [One test](scripts/preview-tests/window.ts) in the generated project.
