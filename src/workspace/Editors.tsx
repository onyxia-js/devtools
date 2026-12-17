import { cx } from 'onyxia/cx'
import styles from '../ui/devtools.module.css'
import { useState } from 'react'
import { EditorFooter, EditorRow, EditorToolbar, useEdits } from '../ui/Editors.js'

import { Icon } from '../ui/Icon.js'

import { type Session, tweakDefaults } from './demo.js'

const tweakGroups = [
  { title: 'Framework', keys: ['Slow animations'] },
  {
    title: 'Appearance',
    keys: ['Card spacing', 'Corner radius', 'Accent color'],
  },
  { title: 'Debug', keys: ['Show layout guides'] },
] as const

export function TweaksPanel({ session }: { session: Session }) {
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<string[]>([])
  const edits = useEdits<Record<keyof typeof tweakDefaults, string | boolean>>(tweakDefaults)

  const filter = query.trim().toLowerCase()
  const groups = tweakGroups
    .map(({ title, keys }) => ({
      title,
      keys: keys.filter(
        (key) => title.toLowerCase().includes(filter) || key.toLowerCase().includes(filter),
      ),
    }))
    .filter(({ keys }) => keys.length)

  return (
    <div className={styles.tabGrid}>
      <EditorToolbar label="Filter tweaks" query={query} setQuery={setQuery} session={session} />
      <div className={cx(styles.bodyCell, styles.editorContent)}>
        {groups.map(({ title, keys }) => {
          const open = Boolean(filter) || !collapsed.includes(title)

          return (
            <section className={styles.editorGroup} key={title}>
              <h2>
                <button
                  type="button"
                  className={cx(styles.button, styles.disclosure)}
                  aria-expanded={open}
                  disabled={Boolean(filter)}
                  onClick={() =>
                    setCollapsed(
                      open ? collapsed.concat(title) : collapsed.filter((item) => item !== title),
                    )
                  }
                >
                  <Icon name={open ? 'down' : 'right'} /> {title}
                </button>
              </h2>
              {open &&
                keys.map((key) => (
                  <EditorRow
                    key={key}
                    name={key}
                    value={edits.values[key]}
                    dirty={edits.dirty.includes(key)}
                    change={(value) => edits.change(key, value)}
                    revert={() => edits.change(key, edits.saved[key])}
                  />
                ))}
            </section>
          )
        })}
        {!groups.length && <p className={styles.empty}>No tweaks match your filter.</p>}
      </div>
      <EditorFooter {...edits} />
    </div>
  )
}
