export const projectPath = '/projects/one-sandbox'

export const sessions = [
  {
    id: 'web',
    name: 'One Sandbox',
    platform: 'Web',
    icon: 'web',
  },
  {
    id: 'ios',
    name: 'One Sandbox',
    platform: 'iOS',
    icon: 'phone',
  },
] as const

export type Session = (typeof sessions)[number]

export type Log = {
  id: number
  at: string
  level: 'info' | 'warn' | 'error'
  line: string
}

export function sampleLogs(session: Session): Log[] {
  const records = [
    ['info', '[one] Development server ready'],
    ['info', `[app] Started One Sandbox on ${session.platform}`],
    ['info', '[router] Loaded /'],
    ['info', '[sandbox] Loaded sample preferences'],
    ['warn', '[sandbox] Using sample data for the activity feed'],
    ['info', '[router] Prefetched /settings'],
    ['error', '[sandbox] Example request failed\n  GET /api/activity → 503'],
    ['info', '[app] Ready'],
  ] as const

  return records.map(([level, line], id) => ({
    id,
    level,
    line,
    at: `10:24:${String(11 + id).padStart(2, '0')}`,
  }))
}

export type Action = {
  id: string
  title: string
  description: string
  fields?: { id: string; label: string; initial: string }[]
}

export const actionGroups: { title: string; actions: Action[] }[] = [
  {
    title: 'Application',
    actions: [
      {
        id: 'reload',
        title: 'Reload app',
        description: 'Reload the selected session.',
      },
      {
        id: 'navigate',
        title: 'Navigate to route',
        description: 'Open a route in the selected session.',
        fields: [{ id: 'path', label: 'Path', initial: '/' }],
      },
      {
        id: 'state',
        title: 'Inspect app state',
        description: 'Return the current route and platform.',
      },
    ],
  },
  {
    title: 'Diagnostics',
    actions: [
      {
        id: 'log',
        title: 'Emit log message',
        description: 'Append a message to this session’s log.',
        fields: [{ id: 'message', label: 'Message', initial: 'Hello from DevTools' }],
      },
      {
        id: 'ready',
        title: 'Check readiness',
        description: 'Check whether the app is ready.',
      },
    ],
  },
]

export const tweakDefaults = {
  'Slow animations': false,
  'Show layout guides': false,
  'Card spacing': '12',
  'Corner radius': '8',
  'Accent color': '#3b82f6',
}

type SampleElement = {
  name: string
  selector: string
  classes: string
  path: string
  props: Record<string, string>
  properties: Record<string, string>
}

export const sampleElements: SampleElement[] = [
  {
    name: 'HomeScreen',
    selector: 'main#home',
    classes: 'home content',
    path: 'html > body > main#home',
    props: { title: 'Home' },
    properties: {
      display: 'flex',
      'flex-direction': 'column',
      gap: '12px',
      padding: '16px',
    },
  },
  {
    name: 'PrimaryButton',
    selector: 'button#continue',
    classes: 'button primary',
    path: 'html > body > main#home > button#continue',
    props: { label: 'Continue', variant: 'primary' },
    properties: {
      display: 'inline-flex',
      'border-radius': '8px',
      'background-color': '#3b82f6',
      padding: '8px 12px',
    },
  },
]
