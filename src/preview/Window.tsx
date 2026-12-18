import {
  Component,
  createElement,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react'
import { createTweakStore, TweakProvider, type TweakStore } from 'onyxia/tweaks'
import { listAppCommands, runAppCommand } from 'onyxia/app-commands'
import { subscribeConsole } from '../bridge/console.js'
import { styleCalls } from '../style-calls.js'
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
type Props = { Setup: ComponentType<{ children?: ReactNode }>; endpoint: string; previews: Entry[] }
type Example = ComponentType & {
  preview?: {
    Component: ComponentType<Record<string, unknown>>
    props: Record<string, unknown>
    options?: Record<string, readonly (string | number)[]>
  }
}
const row = { display: 'flex', alignItems: 'center', gap: 10 } as const
const column = { display: 'flex', flexDirection: 'column', gap: 10 } as const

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
  options,
  min,
  max,
  step,
}: {
  name: string
  value: unknown
  change: (v: string | number | boolean) => void
  options?: readonly (string | number)[]
  min?: number
  max?: number
  step?: number
}) {
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean')
    return null
  return (
    <label style={{ ...row, justifyContent: 'space-between' }}>
      {name}
      {options ? (
        <select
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
      ) : typeof value === 'boolean' ? (
        <button role="switch" aria-label={name} aria-checked={value} onClick={() => change(!value)}>
          {value ? 'On' : 'Off'}
        </button>
      ) : (
        <input
          data-testid={'preview-field-' + name}
          style={{ width: 126 }}
          aria-label={name}
          type={typeof value === 'number' ? 'number' : 'text'}
          value={String(value)}
          min={min}
          max={max}
          step={step}
          onChange={(e) => {
            const next = e.currentTarget.value
            if (typeof value === 'string') change(next)
            else if (next && Number.isFinite(Number(next)))
              change(Math.max(min ?? -Infinity, Math.min(max ?? Infinity, Number(next))))
          }}
        />
      )}
    </label>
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
      {entries.length > 0 && <strong>Tweaks</strong>}
      {entries.map(({ id, name, value, override, input }) => (
        <Field
          key={id}
          name={name}
          value={override ?? value}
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
  endpoint,
  width,
  height,
  dark,
  single,
}: { entry: Entry; width: number; height: number; dark: boolean; single: boolean } & Pick<
  Props,
  'Setup' | 'endpoint'
>) {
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
  const props = { ...meta?.props, ...edits }
  return (
    <section
      data-testid={entry.id}
      style={{ ...row, alignItems: 'stretch', borderBottom: '1px solid #8886' }}
    >
      <div style={{ ...column, flex: 1, minWidth: 0, padding: 16, overflow: 'auto' }}>
        <header style={row}>
          <strong>{entry.name}</strong>
          <button
            onClick={() =>
              void fetch(endpoint + '?source=' + encodeURIComponent(entry.source), {
                method: 'POST',
              })
                .then((r) => {
                  if (!r.ok) fail('Cannot open file')
                })
                .catch((e) => fail(String(e)))
            }
          >
            Open source
          </button>
          <small>
            {entry.source}:{entry.line}
          </small>
        </header>
        {error && <p role="alert">{error}</p>}
        <div
          style={{
            width,
            height,
            flexShrink: 0,
            overflow: 'auto',
            margin: 'auto',
            colorScheme: dark ? 'dark' : 'light',
            backgroundColor: dark ? '#17191f' : '#fff',
            color: dark ? 'white' : '#15161a',
            padding: 16,
            border: '1px solid #8886',
          }}
        >
          <Boundary>
            <PreviewContext.Provider value={scope}>
              <TweakProvider store={store}>
                {Example ? (
                  <Setup>{meta ? createElement(meta.Component, props) : <Example />}</Setup>
                ) : (
                  'Loading…'
                )}
              </TweakProvider>
            </PreviewContext.Provider>
          </Boundary>
        </div>
      </div>
      <aside style={{ ...column, width: 272, padding: 16, borderLeft: '1px solid #8886' }}>
        {meta && <strong>Props</strong>}
        {Object.entries(props).map(([key, value]) => (
          <Field
            key={key}
            name={key}
            value={value}
            options={meta?.options?.[key]}
            change={(v) => edit({ ...edits, [key]: v })}
          />
        ))}
        <Tweaks store={store} />
        <strong>Actions</strong>
        {[...actions].map(([name, run]) => (
          <button key={name} onClick={run}>
            {name}
          </button>
        ))}
        {single &&
          commands.map((c) => (
            <button
              key={c.id}
              onClick={() => void runAppCommand(c.id).then((result) => scope.log(result.status))}
            >
              {c.title}
            </button>
          ))}
        <strong>Logs</strong>
        {logs.map((line, i) => (
          <small key={i}>{line}</small>
        ))}
        {single && (
          <>
            <strong>Styles · window</strong>
            {styleCalls(4096).map((c) => (
              <small key={c.location}>
                {c.location} {c.source} {c.className}
              </small>
            ))}
          </>
        )}
      </aside>
    </section>
  )
}

export function PreviewWindow({ previews, Setup, endpoint }: Props) {
  const [query, search] = useState('')
  const [selection, select] = useState('')
  const [revision, reset] = useState(0)
  const [dark, theme] = useState(false)
  const [width, resize] = useState(480)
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
  return (
    <main
      style={{
        ...column,
        height: '100vh',
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      <header style={{ ...row, padding: 12, flexWrap: 'wrap' }}>
        <strong>Components</strong>
        <input
          aria-label="Search"
          placeholder="Search"
          value={query}
          onChange={(e) => search(e.currentTarget.value)}
        />
        <button onClick={() => theme(!dark)}>{dark ? 'Dark' : 'Light'}</button>
        <Field name="Width" value={width} change={(v) => resize(Number(v))} min={1} />
        <Field name="Height" value={height} change={(v) => resizeHeight(Number(v))} min={1} />
        <button onClick={() => reset(revision + 1)}>Reset</button>
        <button
          onClick={() => {
            void fetch(endpoint + '?reload', { method: 'POST' }).catch(console.error)
            reset(revision + 1)
          }}
        >
          Reload
        </button>
      </header>
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <nav
          style={{
            ...column,
            width: 196,
            padding: 12,
            overflow: 'auto',
            borderRight: '1px solid #8886',
          }}
        >
          {[...groups].map(([id, list]) => (
            <section key={id} style={column}>
              <button aria-pressed={selection === id} onClick={() => select(id)}>
                {list[0].group} · Compare
              </button>
              <small>{id}</small>
              {list.map((item) => (
                <button
                  key={item.id}
                  aria-pressed={visible.includes(item)}
                  onClick={() => select(item.id)}
                >
                  {item.name}
                </button>
              ))}
            </section>
          ))}
          {!groups.size && 'No matching previews'}
        </nav>
        <div style={{ flex: 1, minWidth: 0, overflow: 'auto' }}>
          {visible.map((entry) => (
            <Card
              key={entry.id + ':' + revision}
              {...{ entry, Setup, endpoint, width, height, dark }}
              single={visible.length === 1}
            />
          ))}
        </div>
      </div>
    </main>
  )
}
