import { listAppCommands, runAppCommand } from 'onyxia/app-commands'
import type { TweakStore } from 'onyxia/tweaks'
import {
  type Command,
  encodeFrame,
  type Inspection,
  isGrant,
  isId,
  isLoopbackSocket,
  maxFrameSize,
  type Outcome,
  parseCommand,
  parseFrame,
} from '../protocol.js'

import { recordStyle, styleCalls } from '../style-calls.js'
import { subscribeConsole } from './console.js'

/** Used by the DevTools Bun plugin to record a style call and return its original result. */
export function recordDevtoolsStyle<T>(result: T, location: string, source: string): T {
  recordStyle(result, location, source)
  return result
}

/** A connected app's credential for resuming its session after a reload. */
export interface DevtoolsResume {
  /** Loopback relay address. */
  endpoint: string
  /** Scoped app credential issued by this relay. */
  grant: string
}

/** A WebSocket opened by the app's platform. */
export interface DevtoolsSocket {
  /** Called when the relay connection opens. */
  onopen: (() => void) | null
  /** Called for incoming frames. */
  onmessage: ((event: { data: unknown }) => void) | null
  /** Called when the socket closes. */
  onclose: ((event: { code: number }) => void) | null
  /** Write one text frame. */
  send(text: string): void
  /** Close the connection. */
  close(): void
}

/** Host adapter for inspecting elements through a connected development app. */
export interface DevtoolsInspector {
  /** Begin picking and notify the bridge when the pick ends. */
  start(onChange: () => void): void
  /** Stop picking and preserve the current selection. */
  cancel(): void
  /** Stop picking and remove the current selection. */
  clear(): void
  /** Read whether picking is active and capture the current selection. */
  read(): Inspection
}

/** Connects the running app's action registry and tweak store to a local relay. */
export interface DevtoolsBridgeOptions extends DevtoolsResume {
  /** Label shown next to this session in DevTools. */
  label: string
  /** Store supplied to the app's mounted TweakProvider. */
  tweaks: TweakStore
  /** Forward console.log, console.info, console.warn, and console.error calls to local DevTools. Enable only in development and keep secrets out of captured output. */
  captureConsole?: boolean
  /** Enable the element picker with an adapter for the app's host. */
  inspector?: DevtoolsInspector
  /** Open the app-role socket at the given URL. */
  openSocket(url: string): DevtoolsSocket
  /** Save a resume credential in the app's runtime when the relay accepts it. */
  onResume?(resume: DevtoolsResume): void
}

async function execute(
  command: Command,
  { tweaks, inspector }: DevtoolsBridgeOptions,
  publish: () => void,
): Promise<Outcome> {
  switch (command.type) {
    case 'action.run': {
      const outcome = await runAppCommand(command.id, command.input)

      return outcome.status === 'succeeded'
        ? { ok: true, result: outcome.result }
        : { ok: false, message: outcome.error?.message ?? outcome.status }
    }
    case 'tweak.set':
      return tweaks.set(command.id, command.value)
        ? { ok: true }
        : {
            ok: false,
            message: 'The tweak is unavailable or rejected this value.',
          }
    case 'tweak.revert':
      if (!tweaks.entries().some((entry) => entry.id === command.id)) {
        return { ok: false, message: 'The tweak is no longer mounted.' }
      }

      tweaks.revert(command.id)
      return { ok: true }
    case 'inspect.start':
    case 'inspect.cancel':
    case 'inspect.clear':
      if (!inspector) {
        return { ok: false, message: 'Element picking is unavailable.' }
      }

      if (command.type === 'inspect.start') {
        inspector.start(publish)
      } else if (command.type === 'inspect.cancel') {
        inspector.cancel()
      } else {
        inspector.clear()
      }

      return { ok: true }
  }
}

/**
 * Attach DevTools from a mounted development app. Returns cleanup for the socket,
 * reconnect timer, and tweak subscription.
 *
 * @featured
 */
export function connectDevtoolsBridge(options: DevtoolsBridgeOptions): () => void {
  const { endpoint, label, tweaks, openSocket, onResume, inspector } = options
  let grant = options.grant

  if (!isLoopbackSocket(endpoint) || !isGrant(grant)) {
    throw new Error('Invalid local DevTools connection.')
  }

  let disposed = false
  let socket: DevtoolsSocket | undefined
  let reconnect: ReturnType<typeof setTimeout> | undefined
  let publishTimer: ReturnType<typeof setInterval> | undefined
  let publish = () => {}
  let sendLog: Parameters<typeof subscribeConsole>[0] = () => {}
  const stopCapture = options.captureConsole
    ? subscribeConsole((entry) => sendLog(entry))
    : undefined

  const unsubscribe = tweaks.subscribe(() => publish())

  function open() {
    if (disposed) {
      return
    }

    let connection: DevtoolsSocket

    try {
      connection = openSocket(`${endpoint}/app`)
    } catch {
      reconnect = setTimeout(open, 1000)
      return
    }

    socket = connection

    let accepted = false
    let lastSnapshot = ''
    const inFlight = new Set<string>()
    const current = () => !disposed && socket === connection

    sendLog = (entry) => {
      if (accepted && current()) {
        try {
          connection.send(encodeFrame('log', { entry }))
        } catch {
          // Logging must continue even if the relay is unavailable.
        }
      }
    }

    publish = () => {
      if (!accepted || !current()) {
        return
      }

      try {
        const base = { actions: listAppCommands(), tweaks: tweaks.entries() }
        let snapshot: typeof base & { inspection?: Inspection } = base
        let text = encodeFrame('snapshot', { snapshot })
        // Preserve room for the relay's session envelope and keep optional data bounded.
        const budget = maxFrameSize - 1024

        if (inspector) {
          let inspection: Inspection = { picking: false }

          try {
            inspection = inspector.read()
          } catch {
            // An unavailable element should not interrupt the rest of the session.
          }

          const field = `,"inspection":${JSON.stringify(inspection)}`

          if (text.length + field.length <= budget) {
            snapshot = { ...base, inspection }
            text = encodeFrame('snapshot', { snapshot })
          }
        }

        const styles = styleCalls(Math.min(48 * 1024, budget - text.length - ',"styles":[]'.length))

        if (styles.length) {
          text = encodeFrame('snapshot', { snapshot: { ...snapshot, styles } })
        }

        if (text !== lastSnapshot) {
          connection.send(text)
          lastSnapshot = text
        }
      } catch {
        connection.close()
      }
    }

    connection.onopen = () => connection.send(encodeFrame('hello', { grant, label }))

    connection.onmessage = ({ data }) => {
      if (!current()) {
        return
      }

      const frame = parseFrame(data)

      if (!accepted && frame?.type === 'ready' && isGrant(frame.resumeGrant)) {
        accepted = true
        grant = frame.resumeGrant
        onResume?.({ endpoint, grant })
        publish()
        publishTimer = setInterval(publish, 600)
      } else if (accepted && frame?.type === 'invoke' && isId(frame.requestId)) {
        const { requestId } = frame
        const command = parseCommand(frame.command)

        if (!command || inFlight.has(requestId)) {
          return
        }

        inFlight.add(requestId)

        const reply = (outcome: Outcome) => {
          inFlight.delete(requestId)
          if (!current()) {
            return
          }

          try {
            connection.send(encodeFrame('outcome', { requestId, outcome }))
          } catch {
            try {
              connection.send(
                encodeFrame('outcome', {
                  requestId,
                  outcome: {
                    ok: false,
                    message: 'The app could not send this result.',
                  },
                }),
              )
            } catch {
              connection.close()
            }
          }

          publish()
        }

        void execute(command, options, publish).then(reply, () =>
          reply({
            ok: false,
            message: 'The app could not complete the request.',
          }),
        )
      }
    }

    connection.onclose = ({ code }) => {
      if (!current()) {
        return
      }

      socket = undefined
      clearInterval(publishTimer)
      inspector?.cancel()
      if (code !== 1008) {
        reconnect = setTimeout(open, 1000)
      }
    }
  }

  open()
  return () => {
    disposed = true
    clearTimeout(reconnect)
    clearInterval(publishTimer)
    unsubscribe()
    stopCapture?.()
    inspector?.clear()
    socket?.close()
  }
}
