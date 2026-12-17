import { Tabs as TabParts } from 'one/ui'
import { Tooltip as TooltipParts } from 'one/ui'
import { useEffect, useRef, useState } from 'react'
import type { DevtoolsTab, DevtoolsTabProps } from './contributions.js'
import styles from './devtools.module.css'
import { Icon } from './Icon.js'
import { tabs } from './registry.js'

function RailTab({
  id,
  label,
  icon: Glyph,
  active,
}: Pick<DevtoolsTab, 'id' | 'label' | 'icon'> & { active: boolean }) {
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (active) {
      button.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [active])

  return (
    <TooltipParts.Root>
      <TooltipParts.Trigger
        render={
          <TabParts.Tab
            ref={button}
            className={styles.tab}
            value={id}
            aria-label={label}
            onFocus={(event) => {
              event.currentTarget.scrollIntoView({
                block: 'nearest',
                inline: 'nearest',
              })
            }}
          >
            <span className={styles.tabIcon} aria-hidden="true">
              {typeof Glyph === 'string' ? <Icon name={Glyph} /> : <Glyph />}
            </span>
          </TabParts.Tab>
        }
      />
      <TooltipParts.Viewport>
        <TooltipParts.Popup className={styles.tabTooltip} side="inline-end">
          {label}
        </TooltipParts.Popup>
      </TooltipParts.Viewport>
    </TooltipParts.Root>
  )
}

/** Renders the tab rail and contributed panels for the active session. */
export function WorkspaceTabs(
  context:
    | ({ mode: 'live' } & Pick<
        Extract<DevtoolsTabProps, { mode: 'live' }>,
        'session' | 'send' | 'logs' | 'clearLogs' | 'sessions'
      >)
    | { mode: 'preview'; sessionId: string },
) {
  const available = tabs.filter(({ modes }) => !modes || modes.includes(context.mode))

  const [selection, select] = useState<string>()
  const selected = available.find(({ id }) => id === selection)?.id ?? available[0]?.id

  if (selected === undefined) {
    return (
      <p className={styles.empty} role="status">
        No DevTools tabs configured.
      </p>
    )
  }

  return (
    <TabParts.Root
      className={styles.tabs}
      orientation="vertical"
      value={selected}
      onValueChange={(id) => select(id ?? undefined)}
    >
      <TabParts.List className={styles.rail} aria-label="DevTools panels">
        {available.map(({ id, label, icon }) => (
          <RailTab key={id} id={id} label={label} icon={icon} active={selected === id} />
        ))}
      </TabParts.List>
      {available.map(({ id, label, Panel }) => (
        <TabParts.Panel key={id} value={id} className={styles.panel} keepMounted>
          <h2 className={styles.panelTitle}>{label}</h2>
          <Panel {...context} active={selected === id} />
        </TabParts.Panel>
      ))}
    </TabParts.Root>
  )
}
