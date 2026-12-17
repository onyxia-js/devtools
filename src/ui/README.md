# DevTools UI

Experimental. The API may change before release.

A shared workspace for the DevTools app (icon rail navigation, contributed panels, sample sessions)

## Usage

### Create a DevTools tab

Each tab supplies a panel and an icon for the left navigation rail. The panel receives either a live session and a command sender or the selected sample session ID. Pass a built-in Tabler icon name or a custom icon component that renders decorative artwork.

```tsx
// tabs.tsx
import { Icon, type DevtoolsTab } from '@onyxia-js/devtools/ui'

function MetricsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M3 17h4l4-9 4 6 2-4h4" />
    </svg>
  )
}

export const devtoolsTabs: readonly DevtoolsTab[] = [
  {
    id: 'connection',
    label: 'Connection',
    icon: 'sessions',
    Panel: (props) => (
      <p className="dt-content">
        <Icon name="sessions" />
        {props.mode === 'live' ? props.session.label : props.sessionId}
      </p>
    ),
  },
  {
    id: 'metrics',
    label: 'Metrics',
    icon: MetricsIcon,
    Panel: ({ mode }) => <p className="dt-content">Data source: {mode}</p>,
  },
]
```

### Register the tab module

Point the module's entry at its built tab file, then list the module in the DevTools plugin configuration. The entry runs at build time, so keep the React panel in the separate tab file.

```ts
// index.ts of your-devtools-module
import type { DevtoolsModule } from '@onyxia-js/devtools'

export const devtoolsModule: DevtoolsModule = {
  tabs: new URL('./tabs.js', import.meta.url),
}
```

```ts
// one.config.ts
import { devtoolsPlugin } from '@onyxia-js/devtools'

export default {
  bun: { plugins: [devtoolsPlugin({ panels: ['your-devtools-module'] })] },
}
```

### Render a live session

The DevTools app uses `ProjectBar` and `WorkspaceTabs` to render a live session. The app supplies its own session picker and command sender.

```tsx
import {
  ProjectBar,
  WorkspaceTabs,
  type DevtoolsTabProps,
} from '@onyxia-js/devtools/ui'

type LiveTab = Extract<DevtoolsTabProps, { mode: 'live' }>

export function ConnectedWorkspace({
  session,
  send,
}: Pick<LiveTab, 'session' | 'send'>) {
  return (
    <main className="devtools">
      <ProjectBar>{session.label}</ProjectBar>
      <WorkspaceTabs mode="live" session={session} send={send} />
    </main>
  )
}
```

### Preview a session with sample data

For a One web route with sample data, use the same configuration above and export the preview.

```tsx
export { DevtoolsPreview as default } from '@onyxia-js/devtools/ui'
```

## API reference

```ts
import { type ReactNode } from 'react'
```

```ts
import type { ComponentType } from 'react'
```

### Functions

#### `DevtoolsPreview`

Renders the sample workspace used by the DevTools web app.

```ts
export function DevtoolsPreview({
  onKeepOnTopChange,
}?: {
  onKeepOnTopChange?: (pinned: boolean) => void
}): import('one/jsx').JSX.Element
```

**Parameters**

- `props`: Pass `onKeepOnTopChange` to show the window pin control.

#### `Icon`

```ts
export function Icon({
  name,
}: {
  name: keyof typeof paths
}): import('one/jsx').JSX.Element
```

#### `ProjectBar`

```ts
export function ProjectBar({
  children,
  path,
  onKeepOnTopChange,
}: {
  children: ReactNode
  path?: string
  onKeepOnTopChange?: (pinned: boolean) => void
}): import('one/jsx').JSX.Element
```

#### `WorkspaceTabs`

Renders the tab rail and contributed panels for the active session.

```ts
export function WorkspaceTabs(
  context:
    | ({
        mode: 'live'
      } & Pick<
        Extract<
          DevtoolsTabProps,
          {
            mode: 'live'
          }
        >,
        'session' | 'send' | 'logs' | 'clearLogs' | 'sessions'
      >)
    | {
        mode: 'preview'
        sessionId: string
      },
): import('one/jsx').JSX.Element
```

### Types

#### `DevtoolsTab`

One panel contributed to the DevTools workspace.

```ts
export interface DevtoolsTab {
  id: string
  label: string
  icon: Parameters<typeof Icon>[0]['name'] | ComponentType
  modes?: readonly DevtoolsTabProps['mode'][]
  Panel: ComponentType<DevtoolsTabProps>
}
```

**Properties**

- `id`
  Unique tab identifier.

- `label`
  Visible tab label.

- `icon`
  Required rail icon. Use a built-in Tabler icon name or a custom icon component.

- `modes`
  Session modes where the panel is available. Defaults to both.

- `Panel`
  Render the panel's content.

#### `DevtoolsTabProps`

Inputs passed to a contributed DevTools tab.

```ts
export type DevtoolsTabProps = {
  active: boolean
} & (
  | {
      mode: 'live'
      session: Session
      logs?: readonly LogRecord[]
      clearLogs?(): void
      sessions?: readonly {
        key: string
        project: string
        label: string
        selected: boolean
        select(): void
      }[]
      send(command: Command): Promise<Outcome>
    }
  | {
      mode: 'preview'
      sessionId: string
    }
)
```

**Properties**

- `active`
  Whether this panel is selected. Hidden panels retain their state.

- `mode`
  A connected development app.

- `session`
  Current session and snapshot from the relay.

- `logs`
  Recent app console output for this connection.

- `clearLogs`
  Clear the viewer history for this session.

- `sessions`
  Connected sessions and callbacks for selecting them.

- `send`
  Send a command to this session.

- `key`
  Identity of the session within the workspace.

- `project`
  Project registered with the relay.

- `label`
  Label supplied by the connected app.

- `selected`
  Whether this session is selected.

- `select`
  Select this app in the workspace.

- `mode`
  A fixture session in the web workspace.

- `sessionId`
  Selected fixture session identifier.

### Constants

#### `paths`

```ts
const paths: {
    tweaks: string;
    styles: string;
    actions: string;
    logs: string;
    sessions: string;
    web: string;
    phone: string;
    dots: string;
    pin: string;
    down: string;
    right: string;
    left: string;
    latest: string;
    copy: string;
    clear: string;
    info: string;
    warn: string;
    error: string;
    pick: string;
    revert: string;
    play: string;
    plus: string;
    minus: string;
    check: string;
};
```
