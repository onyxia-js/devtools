# DevTools Styles

Experimental. The API may change before release.

Element and Panda CSS inspection for running apps (tweaks, props, computed styles, captured style calls)

<!-- markdown-lint: context -->

Inspect Panda CSS `css()` calls from a connected development app. The Styles tab shows the source location, authored call, and most recent class string for each captured call site.

## Usage

### Inspect an element’s styles

When a connected app uses the [web inspector](../bridge/web/README.md), choose **Styles → Pick element** and click the element in the app. DevTools shows **Tweaks**, **Props**, then **Styles**. Filter computed styles by property or value. If the element has classes from a captured Panda CSS call, the Styles section shows that call and its source location.

```ts
import {
  connectDevtoolsBridge,
  type DevtoolsBridgeOptions,
} from '@onyxia-js/devtools/bridge'
import { createWebDevtoolsInspector } from '@onyxia-js/devtools/bridge/web'

export function attachWebDevtools(options: DevtoolsBridgeOptions) {
  return connectDevtoolsBridge({
    ...options,
    inspector: createWebDevtoolsInspector(),
  })
}
```

## Setup

### Set up Panda and the styles plugin

In One, run `bunx panda build` with your existing Panda config and import the generated stylesheet. Run `bunx panda dev` to rebuild the stylesheet as sources change. Use the CLI path if your build rejects the `onLoad.defer` hook used by `@pandacss/bun`. [Panda CLI guide](https://panda-css.com/docs/get-started/cli) Add the Styles module to the DevTools app config to show the tab. Use the same config in the inspected app’s development build to capture calls, then connect it using the [DevTools bridge](../bridge/README.md). The plugin preserves each call and its result.

```ts
// one.config.ts
import { devtoolsPlugin } from '@onyxia-js/devtools'

export default {
  bun: {
    plugins:
      process.env.NODE_ENV === 'development'
        ? [devtoolsPlugin({ modules: ['@onyxia-js/devtools/styles'] })]
        : [],
  },
}
```

### Find the source of a style

Render a component that uses `css()`, then open **Styles** in the connected DevTools window. Enter a filename, property, or class in **Filter CSS calls** to find the call. For example, filter by `padding` to find this component's style.

```tsx
import '../styled-system/styles.css'
import { css } from '../styled-system/css'

export function Card() {
  return (
    <section className={css({ padding: '4', _hover: { opacity: 0.8 } })}>
      Card
    </section>
  )
}
```

<!-- markdown-lint: context -->

The plugin recognizes `styled-system/css` imports, including relative and scoped paths. The example above uses a relative import.

## API reference

### Constants

#### `devtoolsModule`

Contributes the Styles panel and Panda CSS instrumentation to DevTools.

```ts
export const devtoolsModule: import('@onyxia-js/devtools').DevtoolsModule;
```
