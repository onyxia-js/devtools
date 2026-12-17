# DevTools bridge

Experimental. The API may change before release.

A live connection between a running app and DevTools (remote actions, live tweaks, captured style calls, optional console forwarding)

## Usage

### Connect an app to the relay

Connect a mounted development app to an Onyxia DevTools relay. Supply the same store passed to the app's `TweakProvider`. Set `captureConsole: true` to forward `console.log`, `console.info`, `console.warn`, and `console.error` from the connected development app. Keep secrets out of captured output.

```tsx
import {
  connectDevtoolsBridge,
  type DevtoolsSocket,
} from '@onyxia-js/devtools/bridge'
import { TweakProvider, createTweakStore } from 'onyxia/tweaks'
import { useEffect, useState, type ReactNode } from 'react'

function openSocket(url: string): DevtoolsSocket {
  const socket = new WebSocket(url)
  const bridgeSocket: DevtoolsSocket = {
    onopen: null,
    onmessage: null,
    onclose: null,
    send: (text) => socket.send(text),
    close: () => socket.close(),
  }
  socket.onopen = () => bridgeSocket.onopen?.()
  socket.onmessage = ({ data }) => bridgeSocket.onmessage?.({ data })
  socket.onclose = ({ code }) => bridgeSocket.onclose?.({ code })
  return bridgeSocket
}

function DebugApp({
  endpoint,
  grant,
  children,
}: {
  endpoint: string
  grant: string
  children: ReactNode
}) {
  const [tweaks] = useState(createTweakStore)

  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return
    return connectDevtoolsBridge({
      endpoint,
      grant,
      label: 'My app',
      captureConsole: true,
      tweaks,
      openSocket,
    })
  }, [endpoint, grant, tweaks])

  return <TweakProvider store={tweaks}>{children}</TweakProvider>
}
```

### Enable web element inspection

Pass the [web inspector](./web/README.md) to let a connected DevTools window pick elements in the browser. Configure the bridge in your browser entry point and use the returned cleanup when it unmounts.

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

### Capture Panda CSS calls

Use the [DevTools Styles Bun plugin](../styles/README.md) in the app's development build to include executed style calls in the bridge snapshots.

```ts
import { devtoolsPlugin } from '@onyxia-js/devtools'

export default {
  bun: {
    plugins:
      process.env.NODE_ENV === 'development'
        ? [devtoolsPlugin({ instrumentation: ['@onyxia-js/devtools/styles'] })]
        : [],
  },
}
```

## API reference

### Functions

#### `connectDevtoolsBridge`

Attach DevTools from a mounted development app. Returns cleanup for the socket,
reconnect timer, and tweak subscription.

```ts
export function connectDevtoolsBridge(
  options: DevtoolsBridgeOptions,
): () => void
```

#### `recordDevtoolsStyle`

Used by the DevTools Bun plugin to record a style call and return its original result.

```ts
export function recordDevtoolsStyle<T>(
  result: T,
  location: string,
  source: string,
): T
```

### Types

#### `DevtoolsBridgeOptions`

Connects the running app's action registry and tweak store to a local relay.

```ts
export interface DevtoolsBridgeOptions extends DevtoolsResume {
  label: string
  tweaks: TweakStore
  captureConsole?: boolean
  inspector?: DevtoolsInspector
  openSocket(url: string): DevtoolsSocket
  onResume?(resume: DevtoolsResume): void
}
```

**Properties**

- `label`
  Label shown next to this session in DevTools.

- `tweaks`
  Store supplied to the app's mounted TweakProvider.

- `captureConsole`
  Forward console.log, console.info, console.warn, and console.error calls to local DevTools. Enable only in development and keep secrets out of captured output.

- `inspector`
  Enable the element picker with an adapter for the app's host.

- `openSocket`
  Open the app-role socket at the given URL.

- `onResume`
  Save a resume credential in the app's runtime when the relay accepts it.

#### `DevtoolsInspector`

Host adapter for inspecting elements through a connected development app.

```ts
export interface DevtoolsInspector {
  start(onChange: () => void): void
  cancel(): void
  clear(): void
  read(): Inspection
}
```

**Properties**

- `start`
  Begin picking and notify the bridge when the pick ends.

- `cancel`
  Stop picking and preserve the current selection.

- `clear`
  Stop picking and remove the current selection.

- `read`
  Read whether picking is active and capture the current selection.

#### `DevtoolsResume`

A connected app's credential for resuming its session after a reload.

```ts
export interface DevtoolsResume {
  endpoint: string
  grant: string
}
```

**Properties**

- `endpoint`
  Loopback relay address.

- `grant`
  Scoped app credential issued by this relay.

#### `DevtoolsSocket`

A WebSocket opened by the app's platform.

```ts
export interface DevtoolsSocket {
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: ((event: { code: number }) => void) | null
  send(text: string): void
  close(): void
}
```

**Properties**

- `onopen`
  Called when the relay connection opens.

- `onmessage`
  Called for incoming frames.

- `onclose`
  Called when the socket closes.

- `send`
  Write one text frame.

- `close`
  Close the connection.
