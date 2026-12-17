# DevTools web inspector

Experimental. The API may change before release.

Web element picking for connected development apps (hover highlight, registered tweaks and props, computed CSS)

## Usage

### Attach the web inspector

Pass a web inspector to the [DevTools bridge](../README.md) in your browser entry point. In the DevTools app, configure the [Styles module](../../styles/README.md). Open **Styles → Pick element**, then click an element in the connected browser. Press Escape to cancel a pick. Use **Clear selection** to return to the captured CSS calls.

```tsx
import {
  connectDevtoolsBridge,
  type DevtoolsBridgeOptions,
} from '@onyxia-js/devtools/bridge'
import { createWebDevtoolsInspector } from '@onyxia-js/devtools/bridge/web'
import { useEffect } from 'react'

export function WebDevtoolsBridge({
  options,
}: {
  options: DevtoolsBridgeOptions
}) {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return
    return connectDevtoolsBridge({
      ...options,
      inspector: createWebDevtoolsInspector(),
    })
  }, [options])

  return null
}
```

### Expose component props and tweaks

Attach `useDevtoolsElement` to the component's host element to provide the **Props** and **Tweaks** rows for that element. Pass the current prop values that may be sent to DevTools and use the same explicit ID as the tweak registered under the app's [TweakProvider](https://github.com/onyxia-js/onyxia/blob/main/src/tweaks/README.md). Props are read-only. Expand an object or array to inspect its fields. Edit or reset a tweak to update it in the app. Every element can show computed styles, including elements without a registration.

```tsx
import { useDevtoolsElement } from '@onyxia-js/devtools/bridge/web'
import { useTweak } from 'onyxia/tweaks'

export function Card({ title }: { title: string }) {
  const gap = useTweak(12, { name: 'Card gap' }, 'card.gap')
  const ref = useDevtoolsElement({
    name: 'Card',
    props: { title },
    tweakIds: ['card.gap'],
  })

  return (
    <article ref={ref} style={{ gap }}>
      {title}
    </article>
  )
}
```

## API reference

### Functions

#### `createWebDevtoolsInspector`

Create an inspector for the current browser document to pass to the DevTools bridge.

```ts
export function createWebDevtoolsInspector(): DevtoolsInspector
```

#### `useDevtoolsElement`

Attach to a web element's ref to expose component props and related tweaks in development.

```ts
export function useDevtoolsElement(
  options: DevtoolsElementOptions,
): (element: Element | null) => void
```

### Types

#### `DevtoolsElementOptions`

Data an app exposes when a developer picks this component's host element.

```ts
export interface DevtoolsElementOptions {
  name: string
  props?: Readonly<Record<string, unknown>>
  tweakIds?: readonly string[]
}
```

**Properties**

- `name`
  Component name shown above the inspector sections.

- `props`
  Props approved for capture. Plain objects and arrays expand in DevTools.

- `tweakIds`
  IDs passed to useTweak for controls that affect this component.
