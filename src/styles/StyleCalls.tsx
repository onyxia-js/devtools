import { useState } from 'react'
import { cx } from 'onyxia/cx'
import type { StyleCall } from '../style-calls.js'
import styles from '../ui/devtools.module.css'

export function StyleCalls({
  calls,
  embedded = false,
}: {
  calls: readonly StyleCall[]
  embedded?: boolean
}) {
  const [query, setQuery] = useState('')
  const filter = query.trim().toLowerCase()
  const visible = calls.filter((call) =>
    [call.location, call.source, call.className].some((text) =>
      text.toLowerCase().includes(filter),
    ),
  )

  const Heading = embedded ? 'h3' : 'h2'

  return (
    <div className={embedded ? undefined : styles.content}>
      {embedded ? (
        <h3 className={styles.editorHeading}>Panda CSS calls</h3>
      ) : (
        <input
          className={cx(styles.input, styles.styleFilter)}
          aria-label="Filter CSS calls"
          placeholder="Filter CSS calls"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      )}
      {visible.map(({ location, source, className }) => (
        <section className={cx(styles.editorGroup, styles.styleCall)} key={location}>
          <Heading className={styles.heading}>{location}</Heading>
          <pre>{source}</pre>
          <div>
            Classes <code>{className || 'None'}</code>
          </div>
        </section>
      ))}
      {!visible.length && (
        <p className={styles.empty} role="status">
          {calls.length
            ? 'No CSS calls match your filter.'
            : 'No CSS calls captured. Enable the DevTools Styles Bun plugin in the app’s development build.'}
        </p>
      )}
    </div>
  )
}
