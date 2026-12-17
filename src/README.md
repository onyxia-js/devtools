# DevTools

Experimental. The API may change before release.

A Bun plugin for assembling DevTools (module resolution, contributed tabs, build-time instrumentation)

## Usage

Use `panels` in a viewer and `instrumentation` in the inspected app. Each option requires its corresponding capability. Use `modules` for a combined build such as the sandbox. Repeated specifiers run once.

```ts
import { devtoolsPlugin } from '@onyxia-js/devtools'

const extensions = ['@onyxia-js/devtools/workspace', '@onyxia-js/devtools/styles']
const viewer = devtoolsPlugin({ panels: extensions })
const app = devtoolsPlugin({ instrumentation: extensions })
```

### Configure the DevTools plugin

Add one plugin to your One configuration. The `modules` list controls which tabs appear and in what order. Use the same module in the inspected app's development build when it needs instrumentation, such as capturing Panda CSS calls.

```ts
// one.config.ts
import { devtoolsPlugin } from '@onyxia-js/devtools'

export default {
  bun: {
    plugins: [devtoolsPlugin({ modules: ['@onyxia-js/devtools/styles'] })],
  },
}
```

### Add the workspace tabs

Add `'@onyxia-js/devtools/workspace'` to include the built-in workspace tabs. Use the [bridge](./bridge/README.md) in the inspected app and the [UI contribution interface](./ui/README.md) to author a tab.

```ts
import { devtoolsPlugin } from '@onyxia-js/devtools'

const plugin = devtoolsPlugin({
  modules: ['@onyxia-js/devtools/workspace', '@onyxia-js/devtools/styles'],
})
```

## API reference

```ts
import type { BunPlugin } from 'bun'
```

### Functions

#### `devtoolsPlugin`

Resolve DevTools modules, register their build hooks, and supply their tabs to the workspace.

```ts
export function devtoolsPlugin({
  modules,
  panels,
  instrumentation,
  root,
}: DevtoolsPluginOptions): BunPlugin
```

### Types

#### `DevtoolsModule`

A build-time contribution exported as `devtoolsModule` by a configured module.

```ts
export interface DevtoolsModule {
  tabs?: string | URL
  setup?(build: Parameters<BunPlugin['setup']>[0], root: string): void
}
```

**Properties**

- `tabs`
  Absolute path or file URL of a module exporting a `devtoolsTabs` array.

- `setup`
  Register synchronous Bun hooks for collecting data in the inspected app.

#### `DevtoolsPluginOptions`

Configure DevTools contributions in a Bun or One build.

```ts
export interface DevtoolsPluginOptions {
  modules?: readonly string[]
  panels?: readonly string[]
  instrumentation?: readonly string[]
  root?: string
}
```

**Properties**

- `modules`
  Register tabs and hooks together. A contribution may supply either or both.

- `panels`
  Register only tabs, after combined modules.

- `instrumentation`
  Register only build hooks.

- `root`
  Directory used to resolve module specifiers. Defaults to the working directory.
