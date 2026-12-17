import type { ComponentType } from 'react'
import type { Command, LogRecord, Outcome, Session } from '../protocol.js'
import type { Icon } from './Icon.js'

/** Inputs passed to a contributed DevTools tab. */
export type DevtoolsTabProps = {
  /** Whether this panel is selected. Hidden panels retain their state. */
  active: boolean
} & (
  | {
      /** A connected development app. */
      mode: 'live'
      /** Current session and snapshot from the relay. */
      session: Session
      /** Recent app console output for this connection. */
      logs?: readonly LogRecord[]
      /** Clear the viewer history for this session. */
      clearLogs?(): void
      /** Connected sessions and callbacks for selecting them. */
      sessions?: readonly {
        /** Identity of the session within the workspace. */
        key: string
        /** Project registered with the relay. */
        project: string
        /** Label supplied by the connected app. */
        label: string
        /** Whether this session is selected. */
        selected: boolean
        /** Select this app in the workspace. */
        select(): void
      }[]
      /** Send a command to this session. */
      send(command: Command): Promise<Outcome>
    }
  | {
      /** A fixture session in the web workspace. */
      mode: 'preview'
      /** Selected fixture session identifier. */
      sessionId: string
    }
)

/** One panel contributed to the DevTools workspace. */
export interface DevtoolsTab {
  /** Unique tab identifier. */
  id: string
  /** Visible tab label. */
  label: string
  /** Required rail icon. Use a built-in Tabler icon name or a custom icon component. */
  icon: Parameters<typeof Icon>[0]['name'] | ComponentType
  /** Session modes where the panel is available. Defaults to both. */
  modes?: readonly DevtoolsTabProps['mode'][]
  /** Render the panel's content. */
  Panel: ComponentType<DevtoolsTabProps>
}
