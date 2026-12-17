import { cx } from 'onyxia/cx'
import { One } from 'one'
import { useEffect, useLayoutEffect, useRef, useState, type Ref } from 'react'
import type { LogRecord } from '../protocol.js'
import styles from '../ui/devtools.module.css'
import { Icon } from '../ui/Icon.js'

const logLevelClasses = {
  info: styles.logInfo,
  warn: styles.logWarn,
  error: styles.logError,
}

export function LogsPanel({
  active,
  logs,
  clear,
}: {
  active: boolean
  logs: readonly LogRecord[]
  clear?: () => void
}) {
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState<{ anchor: number; end: number }>()
  const [following, setFollowing] = useState(true)
  const [copyStatus, setCopyStatus] = useState('')
  const scroll = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const contextRow = useRef<HTMLButtonElement>(null)
  const filter = query.trim().toLowerCase()
  const visible = logs.filter((record) =>
    `${record.level} ${record.line}`.toLowerCase().includes(filter),
  )

  const selected = selection
    ? visible.filter(
        ({ id }) =>
          id >= Math.min(selection.anchor, selection.end) &&
          id <= Math.max(selection.anchor, selection.end),
      )
    : []

  const selectedIds = new Set(selected.map(({ id }) => id))

  function jumpToLatest() {
    if (scroll.current) {
      scroll.current.scrollTop = scroll.current.scrollHeight
    }

    setFollowing(true)
  }

  useLayoutEffect(() => {
    contextRow.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
    contextRow.current = null
  }, [filter])

  // New logs trigger auto-scroll.
  useEffect(() => {
    if (active && following && !filter && scroll.current) {
      scroll.current.scrollTop = scroll.current.scrollHeight
    }
  }, [active, following, filter, logs])

  async function copy() {
    const success = await One.Clipboard.setString(
      selected.map(({ at, level, line }) => `${at} ${level.toUpperCase()} ${line}`).join('\n'),
    )

    setCopyStatus(success ? 'Copied' : 'Could not copy logs')
  }

  return (
    <section
      className={styles.tabGrid}
      aria-label="Log viewer"
      onKeyDown={(event) => {
        if (!(event.metaKey || event.ctrlKey)) {
          return
        }

        const key = event.key.toLowerCase()

        if (key === 'f') {
          event.preventDefault()
          search.current?.focus()
        }

        if (event.target === search.current) {
          return
        }

        if (key === 'a') {
          event.preventDefault()

          const first = visible[0]
          const last = visible.at(-1)

          setSelection(first && last ? { anchor: first.id, end: last.id } : undefined)

          setCopyStatus('')
        }

        if (key === 'c' && selected.length) {
          event.preventDefault()
          void copy()
        }
      }}
    >
      <LogToolbar
        searchRef={search}
        query={query}
        selectedCount={selected.length}
        copyStatus={copyStatus}
        copy={copy}
        changeQuery={(next) => {
          setQuery(next)
          setSelection(undefined)
          setCopyStatus('')
        }}
        clear={
          clear &&
          (() => {
            clear()
            setSelection(undefined)
            setCopyStatus('')
            setFollowing(true)
          })
        }
      />
      <div
        className={cx(styles.bodyCell, styles.content)}
        ref={scroll}
        onScroll={(event) => {
          if (!filter && active) {
            const viewport = event.currentTarget

            setFollowing(viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop < 2)
          }
        }}
      >
        {visible.length ? (
          visible.map((record) => (
            <button
              key={record.id}
              type="button"
              className={cx(styles.log, logLevelClasses[record.level])}
              aria-label={`${record.at} ${record.level}: ${record.line}`}
              aria-pressed={selectedIds.has(record.id)}
              onDoubleClick={(event) => {
                if (filter) {
                  contextRow.current = event.currentTarget
                  setFollowing(false)
                  setSelection({ anchor: record.id, end: record.id })
                  setQuery('')
                }
              }}
              onClick={(event) => {
                setCopyStatus('')
                setSelection({
                  anchor: event.shiftKey && selection ? selection.anchor : record.id,
                  end: record.id,
                })
              }}
            >
              <time>{record.at.length === 24 ? record.at.slice(11, 19) : record.at}</time>
              <Icon name={record.level} />
              <span>{record.line}</span>
            </button>
          ))
        ) : (
          <p className={styles.empty}>
            {filter ? 'No matching log records.' : 'No log records yet.'}
          </p>
        )}
      </div>
      {!following && !filter && visible.length > 0 && (
        <button
          type="button"
          aria-label="Jump to latest logs"
          className={cx(styles.button, styles.primary, styles.jump)}
          onClick={jumpToLatest}
        >
          <Icon name="latest" />
        </button>
      )}
    </section>
  )
}

function LogToolbar({
  searchRef,
  query,
  changeQuery,
  selectedCount,
  copyStatus,
  copy,
  clear,
}: {
  searchRef: Ref<HTMLInputElement>
  query: string
  changeQuery(query: string): void
  selectedCount: number
  copyStatus: string
  copy(): Promise<void>
  clear?: () => void
}) {
  return (
    <div className={cx(styles.toolbarCell, styles.toolbar)}>
      <input
        ref={searchRef}
        className={cx(styles.input, styles.fill)}
        aria-label="Find in logs"
        placeholder="Find in logs"
        value={query}
        onChange={(event) => changeQuery(event.currentTarget.value)}
      />
      {selectedCount > 0 && (
        <button className={cx(styles.button, styles.copyHint)} type="button" onClick={copy}>
          <Icon name="copy" /> Copy {selectedCount} {selectedCount === 1 ? 'row' : 'rows'}
        </button>
      )}
      {copyStatus && (
        <span role="status" className={styles.meta}>
          {copyStatus}
        </span>
      )}
      <button
        className={cx(styles.button, styles.iconButton)}
        type="button"
        aria-label="Clear logs"
        disabled={!clear}
        onClick={clear}
      >
        <Icon name="clear" />
      </button>
    </div>
  )
}
