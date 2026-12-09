import '../../src/devtools/devtools.css'
import { useWindow } from 'one/desktop'
import { Menu, Tabs } from 'one/ui'
import { useEffect, useState } from 'react'
import type { ActionInfo } from 'onyxia/actions'
import type { TweakEntry, TweakValue } from 'onyxia/tweaks'
import { ProjectBar, TabBar } from '../../src/devtools/Chrome'
import { Icon } from '../../src/devtools/Icon'
import {
  type Command,
  isRecord,
  type Outcome,
} from '../../src/devtools/protocol'

import { StyleCalls } from '../../src/devtools/StyleCalls'
import { type LiveSession, useLiveConnection } from './live-connection.macos'

const tabs = [
  { id: 'tweaks', label: 'Tweaks' },
  { id: 'styles', label: 'Styles' },
  { id: 'actions', label: 'Actions' },
] as const

const sessionKey = (session: LiveSession) => `${session.relayId}:${session.id}`
type Send = (command: Command) => Promise<Outcome>

export default function LiveDevtools() {
  const { setLevel, setTitle } = useWindow()
  const { sessions, relayReady, send } = useLiveConnection()
  const [selected, setSelected] = useState<string>()
  const current = sessions.find((session) => sessionKey(session) === selected)
  const title = current ? `DevTools — ${current.project}` : 'DevTools'

  useEffect(() => {
    setTitle(title)
  }, [setTitle, title])

  const soleSession =
    sessions.length === 1 ? sessionKey(sessions[0]) : undefined

  useEffect(() => {
    if (selected || !soleSession) {
      return
    }

    const timer = setTimeout(
      () => setSelected((choice) => choice ?? soleSession),
      200,
    )

    return () => clearTimeout(timer)
  }, [selected, soleSession])

  return (
    <main className="devtools">
      <ProjectBar
        onKeepOnTopChange={(pinned) => setLevel(pinned ? 'floating' : 'normal')}
      >
        {sessions.length > 1 || (selected && !current && soleSession) ? (
          <Menu.Root>
            <Menu.Trigger
              className="dt-button dt-session-trigger"
              aria-label="App session"
            >
              {current && <SessionIcon label={current.label} />}
              <span className="dt-project-name">
                {current?.project ?? 'Choose a session'}
              </span>
              <Icon name="down" />
            </Menu.Trigger>
            <Menu.Popup className="dt-menu dt-session-menu" align="start">
              {sessions.map((session) => (
                <Menu.Item
                  className="dt-menu-item"
                  key={sessionKey(session)}
                  onClick={() => setSelected(sessionKey(session))}
                >
                  <span className="dt-fill">
                    {session.project} · {session.label} ·{' '}
                    {session.id.slice(0, 6)}
                  </span>
                  <SessionIcon label={session.label} />
                  {current === session && <Icon name="check" />}
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Root>
        ) : (
          <div className="dt-session-heading">
            {current && <SessionIcon label={current.label} />}
            <span className="dt-project-name">
              {current?.project ?? 'DevTools'}
            </span>
          </div>
        )}
      </ProjectBar>
      {current ? (
        <LiveSessionPanel
          key={sessionKey(current)}
          session={current}
          send={(command) => send(current, command)}
        />
      ) : (
        <div className="dt-panel dt-centered">
          <p className="dt-empty" role="status">
            {sessions.length > 0
              ? 'Choose an app session to open its DevTools.'
              : selected
                ? 'App disconnected. Waiting to reconnect.'
                : relayReady
                  ? 'Waiting for the app to connect.'
                  : 'Start the sandbox with bun run devtools:sandbox.'}
          </p>
        </div>
      )}
    </main>
  )
}

function SessionIcon({ label }: { label: string }) {
  return (
    <span className="dt-session-platform-icon">
      <Icon
        name={label === 'Web' ? 'web' : label === 'iOS' ? 'phone' : 'sessions'}
      />
    </span>
  )
}

function LiveSessionPanel({
  session,
  send,
}: {
  session: LiveSession
  send: Send
}) {
  const [tab, setTab] = useState('tweaks')
  const [query, setQuery] = useState('')
  const [feedback, setFeedback] = useState('')
  const [pending, setPending] = useState(false)
  const [open, setOpen] = useState<string>()
  const [running, setRunning] = useState<string>()
  const [outcomes, setOutcomes] = useState(() => new Map<string, Outcome>())
  const [showResult, setShowResult] = useState<string>()
  const [input, setInput] = useState('{}')
  const [error, setError] = useState(false)
  const tweaks = tab === 'tweaks'
  const styles = tab === 'styles'
  const actions = session.snapshot.actions
  const action =
    tab === 'actions' ? actions.find(({ id }) => id === open) : undefined

  const results = actions.filter(
    (item) => !hasFields(item) && outcomes.has(item.id),
  )

  const result = showResult ? outcomes.get(showResult) : undefined
  const busy = pending || running !== undefined

  async function submitTweak(command: Command) {
    setPending(true)
    setFeedback('')
    try {
      const outcome = await send(command)

      setFeedback(outcome.ok ? 'Done' : outcome.message)
    } finally {
      setPending(false)
    }
  }

  async function run(id: string, args: Record<string, unknown>) {
    setRunning(id)
    try {
      const outcome = await send({ type: 'action.run', id, input: args })

      setOutcomes((current) => new Map(current).set(id, outcome))
    } finally {
      setRunning(undefined)
    }
  }

  function launch(item: ActionInfo) {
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
    <Tabs.Root className="dt-tabs" value={tab} onValueChange={setTab}>
      <TabBar tabs={tabs} selected={tab} select={setTab} />
      <section
        className="dt-panel"
        role="tabpanel"
        aria-label={tabs.find(({ id }) => id === tab)?.label}
      >
        {tweaks && (
          <div className="dt-toolbar dt-editor-toolbar">
            <input
              className="dt-input dt-fill"
              aria-label="Filter tweaks"
              placeholder="Filter tweaks"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
          </div>
        )}
        {/* Keep the AppKit scroll host mounted when switching panels or opening an action. */}
        <div className="dt-scroll dt-live-scroll">
          {tweaks ? (
            <LiveTweaks
              entries={session.snapshot.tweaks}
              query={query}
              pending={busy}
              submit={submitTweak}
            />
          ) : styles ? (
            <StyleCalls calls={session.snapshot.styles ?? []} />
          ) : action ? (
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
            <div className="dt-content dt-action-list">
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
        {styles ? null : tweaks ? (
          feedback && (
            <p role="status" className="dt-status">
              {feedback}
            </p>
          )
        ) : action ? (
          <footer className="dt-action-footer">
            <button
              type="button"
              className="dt-button dt-primary"
              aria-label={`Run ${action.title}`}
              disabled={busy || !action.availability.ready}
              onClick={submitAction}
            >
              <Icon name="play" /> Run action
            </button>
          </footer>
        ) : (
          results.length > 0 && (
            <footer className="dt-action-footer">
              <Menu.Root>
                <Menu.Trigger className="dt-button">
                  Results <Icon name="down" />
                </Menu.Trigger>
                <Menu.Popup className="dt-menu" side="top" align="end">
                  {results.map(({ id, title }) => (
                    <Menu.Item
                      key={id}
                      className="dt-menu-item"
                      onClick={() => setShowResult(id)}
                    >
                      {title}
                    </Menu.Item>
                  ))}
                </Menu.Popup>
              </Menu.Root>
            </footer>
          )
        )}
      </section>
    </Tabs.Root>
  )
}

function LiveTweaks({
  entries,
  query,
  pending,
  submit,
}: {
  entries: readonly TweakEntry[]
  query: string
  pending: boolean
  submit(command: Command): Promise<void>
}) {
  const filter = query.trim().toLowerCase()
  const groups = Map.groupBy(
    entries,
    ({ group }) => (typeof group === 'string' && group.trim()) || 'General',
  )

  const visibleGroups = Array.from(groups, ([group, tweaks]) => ({
    group,
    tweaks: group.toLowerCase().includes(filter)
      ? tweaks
      : tweaks.filter(({ name }) => name.toLowerCase().includes(filter)),
  })).filter(({ tweaks }) => tweaks.length > 0)

  return (
    <div className="dt-editor-content">
      {visibleGroups.map(({ group, tweaks }) => (
        <section className="dt-editor-group" key={group}>
          <h2 className="dt-editor-heading">{group}</h2>
          {tweaks.map((tweak) => (
            <TweakEditor
              key={tweak.id}
              tweak={tweak}
              pending={pending}
              set={(value) =>
                submit({ type: 'tweak.set', id: tweak.id, value })
              }
              revert={() => submit({ type: 'tweak.revert', id: tweak.id })}
            />
          ))}
        </section>
      ))}
      {visibleGroups.length === 0 && (
        <p className="dt-empty">
          {entries.length
            ? 'No tweaks match your filter.'
            : 'No mounted tweaks.'}
        </p>
      )}
    </div>
  )
}

function TweakEditor({
  tweak,
  pending,
  set,
  revert,
}: {
  tweak: TweakEntry
  pending: boolean
  set(value: TweakValue): Promise<void>
  revert(): Promise<void>
}) {
  const current = tweak.override ?? tweak.value
  const [draft, setDraft] = useState<string>()
  const [invalid, setInvalid] = useState(false)
  const { input, name } = tweak
  const number = input.type === 'number'
  const saveText = (text: string) => {
    const value = number ? Number(text) : text
    const rejected = number && (!text.trim() || !Number.isFinite(value))

    setInvalid(rejected)
    if (rejected) {
      return
    }

    setDraft(undefined)
    void set(value)
  }

  return (
    <div>
      <div
        className={
          tweak.override === null ? 'dt-editor-row' : 'dt-editor-row dt-dirty'
        }
      >
        <span className="dt-fill">{name}</span>
        <div className="dt-editor-value">
          {input.type === 'boolean' ? (
            <button
              type="button"
              role="switch"
              className={
                current === true ? 'dt-switch dt-switch-on' : 'dt-switch'
              }
              aria-label={name}
              aria-checked={current === true}
              disabled={pending}
              onClick={() => void set(current !== true)}
            >
              <span />
            </button>
          ) : input.type === 'select' ? (
            <select
              className="dt-input"
              aria-label={name}
              disabled={pending}
              value={JSON.stringify(current)}
              onChange={(event) => {
                const selected = event.currentTarget.value
                const value = input.options.find(
                  (option) => JSON.stringify(option) === selected,
                )

                if (value !== undefined) {
                  void set(value)
                }
              }}
            >
              {[...new Set(input.options)].map((option) => (
                <option
                  key={JSON.stringify(option)}
                  value={JSON.stringify(option)}
                >
                  {option}
                </option>
              ))}
            </select>
          ) : (
            <>
              {input.type === 'number' && typeof current === 'number' && (
                <NumberStep
                  tweak={name}
                  value={current}
                  input={input}
                  disabled={pending}
                  set={set}
                />
              )}
              <input
                key={String(current)}
                className="dt-input"
                aria-label={name}
                aria-invalid={invalid}
                inputMode={number ? 'decimal' : 'text'}
                defaultValue={String(current)}
                onInput={(event) => setDraft(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === 'Enter' &&
                    !pending &&
                    draft !== undefined
                  ) {
                    saveText(draft)
                  }
                }}
              />
              <button
                className="dt-button"
                type="button"
                disabled={pending || draft === undefined}
                aria-label={`Apply ${name}`}
                onClick={() => {
                  if (draft !== undefined) {
                    saveText(draft)
                  }
                }}
              >
                Apply
              </button>
            </>
          )}
        </div>
        <button
          className="dt-button dt-icon-button dt-revert"
          type="button"
          aria-label={`Revert ${name}`}
          disabled={pending || tweak.override === null}
          onClick={() => {
            setInvalid(false)
            setDraft(undefined)
            void revert()
          }}
        >
          <Icon name="revert" />
        </button>
      </div>
      {invalid && (
        <p className="dt-error" role="alert">
          Enter a number.
        </p>
      )}
    </div>
  )
}

function NumberStep({
  tweak,
  value,
  input,
  disabled,
  set,
}: {
  tweak: string
  value: number
  input: Extract<TweakEntry['input'], { type: 'number' }>
  disabled: boolean
  set(value: number): Promise<void>
}) {
  const step = input.step && input.step > 0 ? input.step : 1
  const up = value + step
  const down = value - step

  return (
    <div className="dt-inline">
      <button
        className="dt-button dt-icon-button"
        type="button"
        aria-label={`Decrease ${tweak}`}
        disabled={
          disabled || !Number.isFinite(down) || down < (input.min ?? -Infinity)
        }
        onClick={() => void set(down)}
      >
        <Icon name="minus" />
      </button>
      <button
        className="dt-button dt-icon-button"
        type="button"
        aria-label={`Increase ${tweak}`}
        disabled={
          disabled || !Number.isFinite(up) || up > (input.max ?? Infinity)
        }
        onClick={() => void set(up)}
      >
        <Icon name="plus" />
      </button>
    </div>
  )
}

function hasFields(action: ActionInfo) {
  return (
    isRecord(action.input?.fields) &&
    Object.keys(action.input.fields).length > 0
  )
}

function ActionList({
  actions,
  pending,
  running,
  outcomes,
  launch,
}: {
  actions: ActionInfo[]
  pending: boolean
  running?: string
  outcomes: ReadonlyMap<string, Outcome>
  launch(action: ActionInfo): void
}) {
  const groups = Map.groupBy(
    actions,
    ({ group }) => (typeof group === 'string' && group.trim()) || 'General',
  )

  return (
    <>
      {Array.from(groups).map(([group, items]) => (
        <section key={group}>
          <h2 className="dt-action-group-title">{group}</h2>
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
                className="dt-action-row"
                aria-label={`${config ? 'Configure' : 'Run'} ${item.title}, ${status}`}
                disabled={!item.availability.ready || pending}
                onClick={() => launch(item)}
              >
                <span>{item.title}</span>
                <span className="dt-meta">{status}</span>
              </button>
            )
          })}
        </section>
      ))}
      {actions.length === 0 && (
        <p className="dt-empty">No registered actions.</p>
      )}
    </>
  )
}

function LiveOutcome({ outcome }: { outcome: Outcome }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <section className="dt-outcome">
      <div className="dt-inline">
        <strong
          className={`dt-outcome-status dt-fill ${outcome.ok ? 'dt-success' : 'dt-error'}`}
          role="status"
        >
          {outcome.ok ? 'Succeeded' : 'Failed'}
        </strong>
        {outcome.ok && outcome.result && (
          <button
            className="dt-button"
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Hide details' : 'Details'}
          </button>
        )}
      </div>
      {!outcome.ok && <p className="dt-error">{outcome.message}</p>}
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
  action: ActionInfo
  outcome?: Outcome
  error: boolean
  pending: boolean
  back(): void
  input: string
  setInput(input: string): void
}) {
  return (
    <form
      className="dt-content dt-form"
      aria-label={action.title}
      onSubmit={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          back()
        }
      }}
    >
      <button type="button" className="dt-button" onClick={back}>
        <Icon name="left" /> Back to actions <kbd className="dt-meta">Esc</kbd>
      </button>
      <h2>{action.title}</h2>
      <p className="dt-meta">{action.description}</p>
      <p className="dt-meta">{action.effects.summary}</p>
      <label className="dt-field">
        Arguments (JSON)
        <textarea
          className="dt-input"
          aria-label={`${action.title} arguments (JSON)`}
          disabled={pending || !action.availability.ready}
          value={input}
          onInput={(event) => setInput(event.currentTarget.value)}
        />
      </label>
      {!action.availability.ready && (
        <p>{action.availability.reason ?? 'Action unavailable.'}</p>
      )}
      {error && (
        <p className="dt-error" role="alert">
          Enter a JSON object.
        </p>
      )}
      {outcome && <LiveOutcome outcome={outcome} />}
    </form>
  )
}
