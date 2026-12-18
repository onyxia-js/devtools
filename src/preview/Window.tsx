import {
  Component,
  createElement,
  useEffect,
  useMemo,
  useLayoutEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react'
import { createTweakStore, TweakProvider, type TweakStore } from 'onyxia/tweaks'
import { listAppCommands, runAppCommand } from 'onyxia/app-commands'
import { subscribeConsole } from '../bridge/console.js'
import { styleCalls } from '../style-calls.js'
import { cx } from 'onyxia/cx'
import { ProjectBar } from '../ui/Chrome.js'
import { Icon } from '../ui/Icon.js'
import { EditorRow } from '../ui/Editors.js'
import styles from '../ui/devtools.module.css'
import { PreviewContext } from './index.js'

type Entry = {
  id: string
  groupId: string
  group: string
  name: string
  source: string
  line: number
  exportName: string
  load: () => Promise<Record<string, unknown>>
}
type Props = {
  onKeepOnTopChange?: (pinned: boolean) => void
  Setup: ComponentType<{ children?: ReactNode }>
  endpoint: string
  previews: Entry[]
}
type Example = ComponentType & {
  preview?: {
    Component: ComponentType<Record<string, unknown>>
    props: Record<string, unknown>
    options?: Record<string, readonly (string | number)[]>
  }
}
class Boundary extends Component<{ children: ReactNode }> {
  state = { message: '' }
  static getDerivedStateFromError(error: unknown) {
    return { message: String(error) }
  }
  render() {
    return this.state.message ? <p role="alert">{this.state.message}</p> : this.props.children
  }
}

function Field({
  name,
  value,
  change,
  dirty,
  revert,
  options,
  min,
  max,
  step,
}: {
  name: string
  dirty: boolean
  revert: () => void
  value: unknown
  change: (v: string | number | boolean) => void
  options?: readonly (string | number)[]
  min?: number
  max?: number
  step?: number
}) {
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean')
    return null
  if (!options && typeof value !== 'number') {
    return <EditorRow {...{ name, value, dirty, change, revert }} />
  }
  return (
    <div className={cx(styles.editorRow, dirty && styles.dirty)}>
      <span className={styles.fill}>{name}</span>
      <div className={styles.editorValue}>
        {options ? (
          <select
            className={styles.input}
            aria-label={name}
            value={String(value)}
            onChange={(e) =>
              change(
                options.find((v) => String(v) === e.currentTarget.value) ?? e.currentTarget.value,
              )
            }
          >
            {options.map((v, i) => (
              <option key={i} value={String(v)}>
                {String(v)}
              </option>
            ))}
          </select>
        ) : (
          <input
            data-testid={'preview-field-' + name}
            className={styles.input}
            aria-label={name}
            type="number"
            value={String(value)}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const next = e.currentTarget.value
              if (next && Number.isFinite(Number(next)))
                change(Math.max(min ?? -Infinity, Math.min(max ?? Infinity, Number(next))))
            }}
          />
        )}
      </div>
      <button
        className={cx(styles.button, styles.iconButton, styles.revert)}
        aria-label={'Revert ' + name}
        disabled={!dirty}
        onClick={revert}
      >
        <Icon name="revert" />
      </button>
    </div>
  )
}

function Tweaks({ store }: { store: TweakStore }) {
  const [entries, set] = useState(() => store.entries())
  useEffect(() => {
    const update = () => set(store.entries())
    update()
    return store.subscribe(update)
  }, [store])
  return (
    <>
      {entries.length > 0 && <h2 className={styles.heading}>Tweaks</h2>}
      {entries.map(({ id, name, value, override, input }) => (
        <Field
          key={id}
          name={name}
          value={override ?? value}
          dirty={override !== null}
          revert={() => store.revert(id)}
          change={(v) => store.set(id, v)}
          {...input}
        />
      ))}
    </>
  )
}

function Card({
  entry,
  Setup,
  width,
  height,
  dark,
  single,
  selected,
  select,
  inspect,
}: {
  entry: Entry
  Setup: Props['Setup']
  width: number
  height: number
  dark: boolean
  single: boolean
  selected: boolean
  select: () => void
  inspect: (content: ReactNode) => void
}) {
  const [store] = useState(createTweakStore)
  const [Example, setExample] = useState<Example>()
  const [error, fail] = useState('')
  const [edits, edit] = useState<Record<string, unknown>>({})
  const [logs, setLogs] = useState<string[]>([])
  const [actions, setActions] = useState(new Map<string, () => void>())
  const [commands, setCommands] = useState<ReturnType<typeof listAppCommands>>([])
  const scope = useMemo(
    () => ({
      log: (line: string) => setLogs((prev) => [...prev.slice(-29), line]),
      register(name: string, run: () => void) {
        setActions((prev) => new Map(prev).set(name, run))
        return () =>
          setActions((prev) => {
            const next = new Map(prev)
            next.delete(name)
            return next
          })
      },
    }),
    [],
  )
  useEffect(() => {
    let active = true
    entry
      .load()
      .then((module) => {
        const item = module[entry.exportName]
        if (!item) throw Error('Missing ' + entry.exportName)
        if (active) setExample(() => item as Example)
      })
      .catch((e) => {
        if (active) fail(String(e))
      })
    return () => {
      active = false
    }
  }, [entry])
  useEffect(() => {
    if (!single) return
    const stop = subscribeConsole((e) => scope.log(e.line))
    let previous = ''
    const timer = setInterval(() => {
      const next = listAppCommands()
      const signature = JSON.stringify([next, styleCalls(4096)])
      if (signature !== previous) {
        previous = signature
        setCommands(next)
      }
    }, 1000)
    return () => {
      stop()
      clearInterval(timer)
    }
  }, [single, scope])
  const meta = Example?.preview
  const props = useMemo(() => ({ ...meta?.props, ...edits }), [meta, edits])
  const content = useMemo(
    () =>
      Example ? (
        <Setup>{meta ? createElement(meta.Component, props) : <Example />}</Setup>
      ) : (
        'Loading…'
      ),
    [Example, Setup, meta, props],
  )
  // Keep controls outside the scrolling canvas. Only the selected card publishes its editors.
  useLayoutEffect(() => {
    if (!selected) return
    inspect(
      <div key={entry.id} className={styles.previewControls}>
        {meta && <h2 className={styles.heading}>Props</h2>}
        {Object.entries(props).map(([key, value]) => (
          <Field
            key={key}
            name={key}
            value={value}
            dirty={!Object.is(meta?.props[key], value)}
            revert={() =>
              edit((current) => {
                const next = { ...current }
                delete next[key]
                return next
              })
            }
            options={meta?.options?.[key]}
            change={(v) => edit({ ...edits, [key]: v })}
          />
        ))}
        <Tweaks store={store} />

        <h2 className={styles.heading}>Actions</h2>
        {!actions.size && (!single || !commands.length) && (
          <span className={styles.meta}>No actions</span>
        )}
        {[...actions].map(([name, run]) => (
          <button className={styles.button} key={name} onClick={run}>
            {name}
          </button>
        ))}
        {single &&
          commands.map((c) => (
            <button
              className={styles.button}
              key={c.id}
              onClick={() => void runAppCommand(c.id).then((result) => scope.log(result.status))}
            >
              {c.title}
            </button>
          ))}
        <h2 className={styles.heading}>Logs</h2>
        {!logs.length && <span className={styles.meta}>No messages</span>}
        {logs.map((line, i) => (
          <code className={styles.previewLog} key={i}>
            {line}
          </code>
        ))}
        {single && (
          <>
            <h2 className={styles.heading}>Styles · window</h2>
            {styleCalls(4096).map((c) => (
              <code className={styles.previewLog} key={c.location}>
                {c.location} {c.source} {c.className}
              </code>
            ))}
          </>
        )}
      </div>,
    )
    return () => inspect(null)
  }, [selected, inspect, entry, meta, props, edits, store, actions, single, commands, logs, scope])
  return (
    <section
      data-testid={entry.id}
      className={styles.previewCard}
      onClickCapture={select}
      onFocus={select}
    >
      <button
        className={cx(styles.button, styles.previewCaption)}
        aria-label={'Inspect ' + entry.name}
        aria-pressed={selected}
        onClick={select}
      >
        {entry.name}
      </button>
      <div
        className={cx(styles.previewFrame, selected && styles.previewSelected)}
        style={{
          width,
          height,
          colorScheme: dark ? 'dark' : 'light',
          backgroundColor: dark ? '#17191f' : '#fff',
          color: dark ? 'white' : '#15161a',
        }}
      >
        {error && <p role="alert">{error}</p>}
        <Boundary>
          <PreviewContext.Provider value={scope}>
            <TweakProvider store={store}>{content}</TweakProvider>
          </PreviewContext.Provider>
        </Boundary>
      </div>
    </section>
  )
}

export function PreviewWindow({ previews, Setup, endpoint, onKeepOnTopChange }: Props) {
  const [inspector, inspect] = useState<ReactNode>(null)
  const [focused, focus] = useState('')
  const [notice, notify] = useState('')
  const [query, search] = useState('')
  const [selection, select] = useState('')
  const [revision, reset] = useState(0)
  const [dark, theme] = useState(false)
  const [customWidth, resize] = useState<number>()
  const [height, resizeHeight] = useState(320)
  const groups = new Map<string, Entry[]>()
  for (const item of previews) {
    if (!(item.groupId + ' ' + item.name).toLowerCase().includes(query.toLowerCase())) continue
    const list = groups.get(item.groupId) ?? []
    list.push(item)
    groups.set(item.groupId, list)
  }
  const chosen = previews.filter((e) => selection === e.id || selection === e.groupId)
  const visible = chosen.length ? chosen : previews.slice(0, 1)

  // Two comparison frames fit the standard window until a width is chosen.
  const width = customWidth ?? (visible.length > 1 ? 300 : 480)
  const active = visible.find((e) => e.id === focused) ?? visible[0]
  async function request(query: string) {
    notify('')
    try {
      const response = await fetch(endpoint + '?' + query, { method: 'POST' })
      if (!response.ok) throw Error('Preview request failed')
    } catch {
      notify(query === 'reload' ? 'Reload failed' : 'Cannot open source')
    }
  }
  return (
    <main className={styles.previewShell}>
      <ProjectBar onKeepOnTopChange={onKeepOnTopChange}>
        <span className={cx(styles.projectName, styles.fill)}>Component Previews</span>
        <span role="status">{notice}</span>
        <button className={styles.button} onClick={() => reset(revision + 1)}>
          <Icon name="revert" />
          Reset
        </button>
        <button
          className={styles.button}
          onClick={() => {
            void request('reload')
            reset(revision + 1)
          }}
        >
          Reload
        </button>
      </ProjectBar>
      <div className={styles.previewBody}>
        <nav className={styles.previewNav}>
          <input
            className={styles.input}
            aria-label="Search"
            placeholder="Search components"
            value={query}
            onChange={(e) => search(e.currentTarget.value)}
          />
          <h2 className={styles.heading}>Components</h2>
          {[...groups].map(([id, list]) => (
            <section key={id} className={styles.previewGroup}>
              <button
                className={cx(styles.button, styles.previewItem, styles.projectName)}
                aria-pressed={selection === id}
                onClick={() => {
                  select(id)
                  focus(active?.groupId === id ? active.id : list[0].id)
                }}
              >
                {list[0].group} · Compare
              </button>
              {id.includes('/') && (
                <small className={styles.meta}>{id.slice(0, id.lastIndexOf('/'))}</small>
              )}
              {list.map((item) => (
                <button
                  key={item.id}
                  className={cx(styles.button, styles.previewItem, styles.previewChild)}
                  aria-pressed={active === item}
                  onClick={() => {
                    select(item.id)
                    focus(item.id)
                  }}
                >
                  {item.name}
                </button>
              ))}
            </section>
          ))}
          {!groups.size && <span className={styles.empty}>No matching previews</span>}
        </nav>
        <div className={styles.previewStage}>
          {visible.map((entry) => (
            <Card
              key={entry.id + ':' + revision}
              {...{ entry, Setup, width, height, dark, inspect }}
              single={visible.length === 1}
              selected={active === entry}
              select={() => focus(entry.id)}
            />
          ))}
          {!active && <span className={styles.empty}>Add a .preview.tsx file to get started.</span>}
        </div>
        <aside className={styles.previewInspector} aria-label="Inspector">
          <header className={cx(styles.projectBar, styles.projectName)}>
            {active ? active.group + ' / ' + active.name : 'Inspector'}
          </header>
          {inspector}
        </aside>
      </div>
      <footer className={cx(styles.inline, styles.previewFooter)}>
        <span className={styles.meta}>macOS</span>
        {['Light', 'Dark'].map((name) => (
          <button
            key={name}
            className={cx(styles.button, dark === (name === 'Dark') && styles.projectPinned)}
            aria-pressed={dark === (name === 'Dark')}
            onClick={() => theme(name === 'Dark')}
          >
            {name}
          </button>
        ))}
        <Dimension name="Width" value={width} change={resize} />
        <Dimension name="Height" value={height} change={resizeHeight} />
        <span className={cx(styles.meta, styles.fill, styles.previewPath)}>
          {active && active.source + ':' + active.line}
        </span>
        <button
          className={styles.button}
          disabled={!active}
          onClick={() => void request('source=' + encodeURIComponent(active.source))}
        >
          Open source
        </button>
      </footer>
    </main>
  )
}

function Dimension({
  name,
  value,
  change,
}: {
  name: string
  value: number
  change: (n: number) => void
}) {
  return (
    <label className={cx(styles.inline, styles.meta)}>
      {name}
      <input
        className={styles.input}
        style={{ width: 64 }}
        aria-label={name}
        type="number"
        min={1}
        value={String(value)}
        onChange={(e) => {
          const n = Number(e.currentTarget.value)
          if (Number.isFinite(n) && n > 0) change(n)
        }}
      />
    </label>
  )
}
