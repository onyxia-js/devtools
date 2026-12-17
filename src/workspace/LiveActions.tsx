import { cx } from 'onyxia/cx'
import styles from '../ui/devtools.module.css'
import { Menu } from '../ui/menu.js'
import { useState } from 'react'
import type { AppCommandInfo } from 'onyxia/app-commands'
import { isRecord, type Outcome } from '../protocol.js'
import type { DevtoolsTabProps } from '../ui/contributions.js'
import { Icon } from '../ui/Icon.js'

export function LiveActions({ session, send }: Extract<DevtoolsTabProps, { mode: 'live' }>) {
  const [open, setOpen] = useState<string>()
  const [running, setRunning] = useState<string>()
  const [outcomes, setOutcomes] = useState(() => new Map<string, Outcome>())
  const [showResult, setShowResult] = useState<string>()
  const [input, setInput] = useState('{}')
  const [error, setError] = useState(false)
  const actions = session.snapshot.actions
  const action = actions.find(({ id }) => id === open)
  const results = actions.filter((item) => !hasFields(item) && outcomes.has(item.id))

  const result = showResult ? outcomes.get(showResult) : undefined
  const busy = running !== undefined

  async function run(id: string, args: Record<string, unknown>) {
    setRunning(id)
    try {
      const outcome = await send({ type: 'action.run', id, input: args })

      setOutcomes((current) => new Map(current).set(id, outcome))
    } finally {
      setRunning(undefined)
    }
  }

  function launch(item: AppCommandInfo) {
    if (hasFields(item)) {
      setInput('{}')
      setError(false)
      setOpen(item.id)
    } else {
      void run(item.id, {})
    }
  }

  function submitAction() {
    if (!action?.availability.ready || busy) {
      return
    }

    try {
      const value: unknown = JSON.parse(input)

      if (isRecord(value)) {
        setError(false)
        void run(action.id, value)
        return
      }
    } catch {}

    setError(true)
  }

  return (
    <div className={styles.tabGrid}>
      <div className={styles.bodyCell}>
        {action ? (
          <ActionEditor
            key={action.id}
            action={action}
            outcome={outcomes.get(action.id)}
            setInput={setInput}
            input={input}
            error={error}
            back={() => setOpen(undefined)}
            pending={busy}
          />
        ) : (
          <div className={cx(styles.content, styles.actionList)}>
            <ActionList
              actions={actions}
              pending={busy}
              running={running}
              outcomes={outcomes}
              launch={launch}
            />
            {result && <LiveOutcome key={showResult} outcome={result} />}
          </div>
        )}
      </div>
      {action ? (
        <footer className={cx(styles.footerCell, styles.actionFooter)}>
          <button
            type="button"
            className={cx(styles.button, styles.primary)}
            aria-label={`Run ${action.title}`}
            disabled={busy || !action.availability.ready}
            onClick={submitAction}
          >
            <Icon name="play" /> Run action
          </button>
        </footer>
      ) : (
        results.length > 0 && (
          <footer className={cx(styles.footerCell, styles.actionFooter)}>
            <Menu.Root>
              <Menu.Trigger className={styles.button}>
                Results <Icon name="down" />
              </Menu.Trigger>
              <Menu.Popup className={styles.menu} side="top" align="end">
                {results.map(({ id, title }) => (
                  <Menu.Item key={id} className={styles.menuItem} onClick={() => setShowResult(id)}>
                    {title}
                  </Menu.Item>
                ))}
              </Menu.Popup>
            </Menu.Root>
          </footer>
        )
      )}
    </div>
  )
}

function hasFields(action: AppCommandInfo) {
  return isRecord(action.input?.fields) && Object.keys(action.input.fields).length > 0
}

function ActionList({
  actions,
  pending,
  running,
  outcomes,
  launch,
}: {
  actions: AppCommandInfo[]
  pending: boolean
  running?: string
  outcomes: ReadonlyMap<string, Outcome>
  launch(action: AppCommandInfo): void
}) {
  const groups = Map.groupBy(
    actions,
    ({ group }) => (typeof group === 'string' && group.trim()) || 'General',
  )

  return (
    <>
      {Array.from(groups).map(([group, items]) => (
        <section key={group}>
          <h2 className={styles.actionGroupTitle}>{group}</h2>
          {items.map((item) => {
            const config = hasFields(item)
            const outcome = outcomes.get(item.id)
            const status = !item.availability.ready
              ? (item.availability.reason ?? 'Action unavailable')
              : running === item.id
                ? 'Running'
                : outcome
                  ? outcome.ok
                    ? 'Succeeded'
                    : 'Failed'
                  : config
                    ? 'Configure'
                    : 'Run'

            return (
              <button
                key={item.id}
                type="button"
                className={styles.actionRow}
                aria-label={`${config ? 'Configure' : 'Run'} ${item.title}, ${status}`}
                disabled={!item.availability.ready || pending}
                onClick={() => launch(item)}
              >
                <span>{item.title}</span>
                <span className={styles.meta}>{status}</span>
              </button>
            )
          })}
        </section>
      ))}
      {actions.length === 0 && <p className={styles.empty}>No registered actions.</p>}
    </>
  )
}

function LiveOutcome({ outcome }: { outcome: Outcome }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <section className={styles.outcome}>
      <div className={styles.inline}>
        <strong
          className={cx(
            styles.outcomeStatus,
            styles.fill,
            outcome.ok ? styles.success : styles.error,
          )}
          role="status"
        >
          {outcome.ok ? 'Succeeded' : 'Failed'}
        </strong>
        {outcome.ok && outcome.result && (
          <button
            className={styles.button}
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Hide details' : 'Details'}
          </button>
        )}
      </div>
      {!outcome.ok && <p className={styles.error}>{outcome.message}</p>}
      {expanded && outcome.ok && outcome.result && (
        <pre>{JSON.stringify(outcome.result, null, 2)}</pre>
      )}
    </section>
  )
}

function ActionEditor({
  action,
  outcome,
  error,
  pending,
  back,
  input,
  setInput,
}: {
  action: AppCommandInfo
  outcome?: Outcome
  error: boolean
  pending: boolean
  back(): void
  input: string
  setInput(input: string): void
}) {
  return (
    <form
      className={cx(styles.content, styles.form)}
      aria-label={action.title}
      onSubmit={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          back()
        }
      }}
    >
      <button type="button" className={styles.button} onClick={back}>
        <Icon name="left" /> Back to actions <kbd className={styles.meta}>Esc</kbd>
      </button>
      <h2>{action.title}</h2>
      {action.description && <p className={styles.meta}>{action.description}</p>}
      {action.effects?.summary && <p className={styles.meta}>{action.effects.summary}</p>}
      <label className={styles.field}>
        Arguments (JSON)
        <textarea
          className={styles.input}
          aria-label={`${action.title} arguments (JSON)`}
          disabled={pending || !action.availability.ready}
          value={input}
          onInput={(event) => setInput(event.currentTarget.value)}
        />
      </label>
      {!action.availability.ready && <p>{action.availability.reason ?? 'Action unavailable.'}</p>}
      {error && (
        <p className={styles.error} role="alert">
          Enter a JSON object.
        </p>
      )}
      {outcome && <LiveOutcome outcome={outcome} />}
    </form>
  )
}
