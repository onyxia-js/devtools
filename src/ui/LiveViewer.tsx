import { cx } from 'onyxia/cx'
import styles from './devtools.module.css'
import { useWindow } from 'one/desktop'
import { Menu } from './menu.js'
import { Icon, ProjectBar, WorkspaceTabs } from './index.js'
import { useEffect, useState } from 'react'
import type { LiveSession } from './live-client.js'
import type { useLiveConnection } from './live-client.js'

const sessionKey = (session: LiveSession) => `${session.relayId}:${session.id}`

export function LiveDevtools({
  useConnection,
  supportsKeepOnTop,
}: {
  useConnection: () => ReturnType<typeof useLiveConnection>
  supportsKeepOnTop: boolean
}) {
  const { setLevel, setTitle } = useWindow()
  const { sessions, relayReady, send } = useConnection()
  const [selected, setSelected] = useState<string>()
  const current = sessions.find((session) => sessionKey(session) === selected)
  const title = current ? `DevTools — ${current.project}` : 'DevTools'

  useEffect(() => {
    setTitle(title)
  }, [setTitle, title])

  const soleSession = sessions.length === 1 ? sessionKey(sessions[0]) : undefined

  useEffect(() => {
    if (selected || !soleSession) {
      return
    }

    const timer = setTimeout(() => setSelected((choice) => choice ?? soleSession), 200)

    return () => clearTimeout(timer)
  }, [selected, soleSession])

  return (
    <main className={styles.devtools}>
      <ProjectBar
        onKeepOnTopChange={
          supportsKeepOnTop ? (pinned) => setLevel(pinned ? 'floating' : 'normal') : undefined
        }
      >
        {sessions.length > 1 || (selected && !current && soleSession) ? (
          <Menu.Root>
            <Menu.Trigger
              className={cx(styles.button, styles.sessionTrigger)}
              aria-label="App session"
            >
              {current && <SessionIcon label={current.label} />}
              <span className={styles.projectName}>{current?.project ?? 'Choose a session'}</span>
              <Icon name="down" />
            </Menu.Trigger>
            <Menu.Popup className={cx(styles.menu, styles.sessionMenu)} align="start">
              {sessions.map((session) => (
                <Menu.Item
                  className={styles.menuItem}
                  key={sessionKey(session)}
                  onClick={() => setSelected(sessionKey(session))}
                >
                  <span className={styles.fill}>
                    {session.project} · {session.label} · {session.id.slice(0, 6)}
                  </span>
                  <SessionIcon label={session.label} />
                  {current === session && <Icon name="check" />}
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Root>
        ) : (
          <div className={styles.sessionHeading}>
            {current && <SessionIcon label={current.label} />}
            <span className={styles.projectName}>{current?.project ?? 'DevTools'}</span>
          </div>
        )}
      </ProjectBar>
      {current ? (
        <WorkspaceTabs
          mode="live"
          key={sessionKey(current)}
          session={current}
          logs={current.logs}
          clearLogs={current.clearLogs}
          sessions={sessions.map((session) => ({
            key: sessionKey(session),
            project: session.project,
            label: session.label,
            selected: current === session,
            select: () => setSelected(sessionKey(session)),
          }))}
          send={(command) => send(current, command)}
        />
      ) : (
        <div className={cx(styles.panel, styles.centered)}>
          <p className={styles.empty} role="status">
            {sessions.length > 0
              ? 'Choose an app session to open its DevTools.'
              : selected
                ? 'App disconnected. Waiting to reconnect.'
                : relayReady
                  ? 'Waiting for the app to connect.'
                  : 'Start the sandbox with bun run sandbox.'}
          </p>
        </div>
      )}
    </main>
  )
}

function SessionIcon({ label }: { label: string }) {
  return (
    <span className={styles.sessionPlatformIcon}>
      <Icon name={label === 'Web' ? 'web' : label === 'iOS' ? 'phone' : 'sessions'} />
    </span>
  )
}
