import { Collapsible as CollapsibleParts } from 'one/ui'
import type { ReactNode } from 'react'
import type { InspectValue } from '../protocol.js'
import styles from '../ui/devtools.module.css'
import { Icon } from '../ui/Icon.js'

export function InspectorSections({
  tweaks,
  props,
  styles: elementStyles,
}: {
  tweaks: ReactNode
  props?: Record<string, InspectValue>
  styles: ReactNode
}) {
  return (
    <>
      <section className={styles.inspectorSection}>
        <h2 className={styles.heading}>Tweaks</h2>
        {tweaks ?? <p className={styles.empty}>No tweaks registered.</p>}
      </section>
      <section className={styles.inspectorSection}>
        <h2 className={styles.heading}>Props</h2>
        {props && Object.keys(props).length ? (
          <InspectFields value={props} />
        ) : (
          <p className={styles.empty}>{props ? 'No props.' : 'No props registered.'}</p>
        )}
      </section>
      <section className={styles.inspectorSection}>
        <h2 className={styles.heading}>Styles</h2>
        {elementStyles}
      </section>
    </>
  )
}

function InspectFields({ value }: { value: Record<string, InspectValue> | InspectValue[] }) {
  return (
    <ul className={styles.inspectFields}>
      {Object.entries(value).map(([name, entry]) => (
        <li key={name}>
          <InspectField name={name} value={entry} />
        </li>
      ))}
    </ul>
  )
}

function InspectField({ name, value }: { name: string; value: InspectValue }) {
  if (value === null || typeof value !== 'object') {
    return (
      <div className={styles.inspectValue}>
        <span>{name}</span>
        <code>{JSON.stringify(value)}</code>
      </div>
    )
  }

  const size = Object.keys(value).length
  const summary = Array.isArray(value) ? `Array (${size})` : `Object (${size})`

  return (
    <CollapsibleParts.Root>
      <CollapsibleParts.Trigger className={styles.inspectDisclosure}>
        <Icon name="right" />
        <span>{name}</span>
        <code>{summary}</code>
      </CollapsibleParts.Trigger>
      <CollapsibleParts.Panel className={styles.inspectNested}>
        <InspectFields value={value} />
      </CollapsibleParts.Panel>
    </CollapsibleParts.Root>
  )
}
