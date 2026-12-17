import { cx } from 'onyxia/cx'
import styles from './devtools.module.css'
import { type ReactNode, useState } from 'react'
import { Icon } from './Icon.js'

type Value = string | boolean

export function useEdits<T extends Record<string, Value>>(initial: T) {
  const [saved, setSaved] = useState(initial)
  const [values, setValues] = useState(initial)
  const [status, setStatus] = useState('')
  const dirty = Object.keys(values).filter((key) => values[key] !== saved[key])
  function change<K extends keyof T>(key: K, value: T[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    setStatus('')
  }

  function remove(key: keyof T) {
    setValues((current) => {
      const next = { ...current }

      delete next[key]
      return next
    })

    setStatus('')
  }

  function revert() {
    setValues(saved)
    setStatus('')
  }

  function save() {
    setSaved(values)
    setStatus('Saved in this preview')
  }

  return { values, saved, dirty, status, change, remove, revert, save }
}

export function EditorToolbar({
  label,
  query,
  setQuery,
  session,
  children,
}: {
  label: string
  query: string
  setQuery: (query: string) => void
  session: { icon: Parameters<typeof Icon>[0]['name']; platform: string }
  children?: ReactNode
}) {
  return (
    <div className={cx(styles.toolbarCell, styles.toolbar, styles.editorToolbar)}>
      <input
        className={cx(styles.input, styles.fill)}
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(event) => setQuery(event.currentTarget.value)}
      />
      <span className={cx(styles.inline, styles.meta)}>
        <Icon name={session.icon} /> {session.platform}
      </span>
      {children}
    </div>
  )
}

export function EditorRow({
  name,
  value,
  dirty,
  change,
  revert,
}: {
  name: string
  value: Value
  dirty: boolean
  change: (value: Value) => void
  revert: () => void
}) {
  return (
    <div className={cx(styles.editorRow, dirty && styles.dirty)}>
      <span className={styles.fill}>{name}</span>
      <div className={styles.editorValue}>
        {typeof value === 'boolean' ? (
          <button
            type="button"
            role="switch"
            className={cx(styles.switch, value && styles.switchOn)}
            aria-checked={value}
            aria-label={name}
            onClick={() => change(!value)}
          >
            <span />
          </button>
        ) : (
          <input
            className={styles.input}
            aria-label={name}
            value={value}
            onChange={(event) => change(event.currentTarget.value)}
          />
        )}
      </div>
      <button
        className={cx(styles.button, styles.iconButton, styles.revert)}
        type="button"
        aria-label={`Revert ${name}`}
        disabled={!dirty}
        onClick={revert}
      >
        <Icon name="revert" />
      </button>
    </div>
  )
}

export function EditorFooter({
  dirty,
  status,
  revert,
  save,
}: {
  dirty: string[]
  status: string
  revert: () => void
  save: () => void
}) {
  if (!dirty.length && !status) {
    return null
  }

  return (
    <footer className={cx(styles.footerCell, styles.footer)}>
      <span className={cx(styles.fill, styles.meta)} role="status" data-testid="editor-status">
        {dirty.length
          ? `${dirty.length} unsaved ${dirty.length === 1 ? 'change' : 'changes'}`
          : status}
      </span>
      {dirty.length > 0 && (
        <>
          <button className={styles.button} type="button" onClick={revert}>
            Revert
          </button>
          <button className={cx(styles.button, styles.primary)} type="button" onClick={save}>
            Save to source
          </button>
        </>
      )}
    </footer>
  )
}
