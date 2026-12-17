import { cx } from 'onyxia/cx'
import styles from '../ui/devtools.module.css'
import { Menu } from '../ui/menu.js'
import { createContext, useContext, useState } from 'react'
import { ProjectBar } from '../ui/Chrome.js'
import { Icon } from '../ui/Icon.js'
import { WorkspaceTabs } from '../ui/WorkspaceTabs.js'
import type { ActionResult } from './ActionsPanel.js'
import { type Action, type Log, projectPath, type Session, sampleLogs, sessions } from './demo.js'

const PreviewContext = createContext<{
  workspace: Workspace
  run(action: Action, input?: Record<string, string>): void
  clearLogs(): void
} | null>(null)

export function usePreviewWorkspace() {
  const workspace = useContext(PreviewContext)

  if (!workspace) {
    throw new Error('Preview tabs require the sample workspace')
  }

  return workspace
}

type Workspace = { route: string; logs: Log[]; results: ActionResult[] }

function createWorkspace(session: Session): Workspace {
  return { route: '/', logs: sampleLogs(session), results: [] }
}

/**
 * Renders the sample workspace used by the DevTools web app.
 * @param props - Pass `onKeepOnTopChange` to show the window pin control.
 */
export function DevtoolsPreview({
  onKeepOnTopChange,
}: {
  onKeepOnTopChange?: (pinned: boolean) => void
} = {}) {
  const [session, setSession] = useState<Session>(sessions[0])
  const [workspaces, setWorkspaces] = useState(() => ({
    web: createWorkspace(sessions[0]),
    ios: createWorkspace(sessions[1]),
  }))

  const workspace = workspaces[session.id]

  function updateWorkspace(update: (current: Workspace) => Workspace) {
    setWorkspaces((current) => ({
      ...current,
      [session.id]: update(current[session.id]),
    }))
  }

  function run(action: Action, input: Record<string, string> = {}) {
    const at = new Date().toISOString().slice(11, 19)

    updateWorkspace((current) => {
      const failed = action.id === 'navigate' && !input.path?.startsWith('/')
      const route = action.id === 'navigate' && !failed ? input.path : current.route

      const data = failed
        ? 'Enter a route starting with /.'
        : {
            platform: session.platform,
            route,
            ...(action.id === 'log' && { message: input.message }),
            ...(action.id === 'ready' && { ready: true }),
            ...(action.id === 'reload' && { reloaded: true }),
          }

      const line = action.id === 'log' ? input.message : `[actions] ${action.title}`

      return {
        route,
        results: [
          { action, data, failed },
          ...current.results.filter((result) => result.action.id !== action.id),
        ],
        logs: [
          ...current.logs,
          {
            id: (current.logs.at(-1)?.id ?? -1) + 1,
            at,
            line,
            level: failed ? 'error' : 'info',
          },
        ],
      }
    })
  }

  return (
    <main className={styles.devtools}>
      <ProjectBar path={projectPath} onKeepOnTopChange={onKeepOnTopChange}>
        <Menu.Root>
          <Menu.Trigger
            className={cx(styles.button, styles.sessionTrigger)}
            aria-label={`App session, ${session.platform} ${session.name}`}
          >
            <span className={styles.sessionPlatformIcon}>
              <Icon name={session.icon} />
            </span>
            <span className={styles.projectName}>{session.name}</span>
            <Icon name="down" />
          </Menu.Trigger>
          <Menu.Popup className={cx(styles.menu, styles.sessionMenu)} align="start">
            {sessions.map((item) => (
              <Menu.Item className={styles.menuItem} key={item.id} onClick={() => setSession(item)}>
                <Icon name={item.icon} />
                {item.name} <span className={styles.meta}>{item.platform}</span>
                {item.id === session.id && <Icon name="check" />}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Root>
      </ProjectBar>

      <PreviewContext.Provider
        value={{
          workspace,
          run,
          clearLogs: () => updateWorkspace((current) => ({ ...current, logs: [] })),
        }}
      >
        <WorkspaceTabs mode="preview" sessionId={session.id} />
      </PreviewContext.Provider>
    </main>
  )
}

export function SessionsPanel() {
  const [diagnostics, setDiagnostics] = useState(false)

  return (
    <div className={styles.tabGrid}>
      <div className={cx(styles.bodyCell, styles.content)}>
        <h2 className={cx(styles.heading, styles.headingFirst)}>Sessions ({sessions.length})</h2>
        {sessions.map((session) => (
          <div className={styles.row} key={session.id}>
            <div className={styles.fill}>{session.name}</div>
            <span className={cx(styles.inline, styles.platform)}>
              <span className={styles.sessionPlatformIcon}>
                <Icon name={session.icon} />
              </span>
              <span className={styles.meta}>{session.platform}</span>
            </span>
          </div>
        ))}
        <button
          className={cx(styles.button, styles.diagnostics)}
          type="button"
          aria-expanded={diagnostics}
          onClick={() => setDiagnostics(!diagnostics)}
        >
          <Icon name={diagnostics ? 'down' : 'right'} /> Diagnostics
        </button>
        {diagnostics && (
          <div className={styles.row}>
            <code>one:dev-server</code> <span className={styles.meta}>Sample backend</span>
          </div>
        )}
      </div>
    </div>
  )
}
