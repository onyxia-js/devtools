# DevTools workspace tabs

Experimental. The API may change before release.

The built-in workspace contribution for DevTools (live tweaks, live actions, app console logs, connected sessions)

## Usage

### Add the workspace module

Add the workspace module to your One config. When this config builds an app that imports `onyxia/tweaks`, production builds use the supplied defaults without running React hooks. Development builds keep live edits.

```ts
import { devtoolsPlugin } from '@onyxia-js/devtools'

export default {
  bun: {
    plugins: [devtoolsPlugin({ modules: ['@onyxia-js/devtools/workspace'] })],
  },
}
```

### Inspect a connected session

On macOS, open **Sessions** and select a connected app to inspect it. Use **Tweaks** to edit the app's registered settings, **Actions** to run a registered operation, and **Logs** to see console output from that session. Enable console capture in the inspected app with `connectDevtoolsBridge({ ...options, captureConsole: true })` using the [bridge setup example](../bridge/README.md). For example, run `console.warn('Refresh took longer than expected')` in the connected app and search for `refresh` in Logs. Double-click the matching row to clear the search and jump to that entry in the full history. Select a row to copy it. With a log row focused, press **⌘A** then **⌘C** to copy all rows matching the current filter. Use **Clear logs** to clear the viewer. The viewer keeps up to 200 records per connected session while macOS DevTools is open.

```ts
import { connectDevtoolsBridge } from '@onyxia-js/devtools/bridge'

const disconnect = connectDevtoolsBridge({ ...options, captureConsole: true })
console.warn('Refresh took longer than expected')
```

### Choose an editor for a tweak

Use `useTweak` inside the app’s [tweak scope](https://github.com/onyxia-js/onyxia/blob/main/src/tweaks/README.md) to choose an editor. A number with both bounds gets a slider alongside the exact-value input. A hex color opens a picker with hue, opacity, and text entry. A boolean uses a switch. Sliders and color pickers send the new value when you release the pointer or commit a keyboard edit. Each control keeps its reset button.

```tsx
import { useTweak } from 'onyxia/tweaks'

export function Card({ children }: { children: string }) {
  const radius = useTweak(12, {
    name: 'Radius',
    group: 'Card',
    input: { type: 'number', min: 0, max: 32, step: 1 },
  })
  const border = useTweak('#2563eb', { name: 'Border color', group: 'Card' })
  const outlined = useTweak(true, { name: 'Show border', group: 'Card' })

  return (
    <article
      style={{
        borderRadius: radius,
        border: outlined ? `1px solid ${border}` : 'none',
      }}
    >
      {children}
    </article>
  )
}
```

### Edit an XY value

Register an `xy` tweak to move a point with the pad or enter either coordinate. DevTools sends the pair on release, and the row’s reset button restores both axes.

```tsx
import { useTweak } from 'onyxia/tweaks'

export function OffsetLabel() {
  const { x, y } = useTweak(
    { x: 0, y: 0 },
    {
      name: 'Label offset',
      input: {
        type: 'xy',
        xAxis: { min: -20, max: 20, step: 1 },
        yAxis: { min: -20, max: 20, step: 1 },
      },
    },
  )

  return <span style={{ position: 'relative', left: x, top: y }}>Label</span>
}
```

### Edit a Bézier curve

Register an `easing` tweak to edit both Bézier handles, apply a preset, or type an exact curve. Use **Replay** to see the transition in DevTools. Revert the tweak to restore the app’s original curve.

```tsx
import { formatCubicBezier } from 'onyxia/controls'
import { useTweak } from 'onyxia/tweaks'

export function Fade({ opacity }: { opacity: number }) {
  const easing = useTweak([0.25, 0.1, 0.25, 1], {
    name: 'Fade easing',
    input: { type: 'easing' },
  })

  return (
    <p
      style={{
        opacity,
        transitionProperty: 'opacity',
        transitionDuration: '300ms',
        transitionTimingFunction: formatCubicBezier(easing),
      }}
    >
      Preview
    </p>
  )
}
```

### Tune a spring

Register a `spring` tweak to tune both parameters in DevTools. The editor plots the response, shows overshoot and settling time, and replays the motion locally. Revert the tweak to restore both values.

```tsx
import { useValue, Values } from 'one/values'
import { useTweak } from 'onyxia/tweaks'

export function SpringCard() {
  const spring = useTweak(
    { stiffness: 170, damping: 18 },
    {
      name: 'Card spring',
      input: { type: 'spring' },
    },
  )
  const position = useValue(0)
  return (
    <button
      type="button"
      motion={{ translateX: position }}
      onClick={() => {
        position.set(0)
        void position.setSource(Values.spring(48, { ...spring, mass: 1 }))
      }}
    >
      Move card
    </button>
  )
}
```

<!-- markdown-lint: context -->

The [web preview](../ui/README.md) uses sample data to demonstrate the workspace.

## API reference

### Constants

#### `devtoolsModule`

Contributes the Actions, Tweaks, Logs, and Sessions panels to DevTools.

```ts
export const devtoolsModule: DevtoolsModule;
```
