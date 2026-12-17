import { FileManager } from 'one/macos/Foundation'
import { useEffect, useRef, useState } from 'react'
import {
  type Command,
  type DiscoveryRecord,
  encodeFrame,
  isDiscoveryRecord,
  isId,
  isLogEntry,
  isOutcome,
  isSession,
  type LogRecord,
  maxSessionLogs,
  type Outcome,
  parseFrame,
  protocolVersion,
  type Session,
} from '../protocol.js'

interface PanelSocket {
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: (() => void) | null
  send(text: string): void
  close(): void
}

const NativeWebSocket = (globalThis as unknown as { WebSocket: new (url: string) => PanelSocket })
  .WebSocket

export type LiveSession = Session & {
  relayId: string
  project: string
  logs: readonly LogRecord[]
  clearLogs(): void
}

type Link = {
  socket: PanelSocket
  sessions: Map<string, Session>
  logs: Map<string, LogRecord[]>
  record: DiscoveryRecord
  ready: boolean
}

type Pending = {
  link: Link
  resolve: (outcome: Outcome) => void
}

function discoveryRecords(): DiscoveryRecord[] {
  const files = FileManager.default
  const home = decodeURIComponent(new URL(files.homeDirectoryForCurrentUser).pathname)

  const path = `${home.replace(/\/$/, '')}/Library/Caches/onyxia-devtools/v${protocolVersion}`

  if (!files.fileExistsAtPath(path)) {
    return []
  }

  return files.contentsOfDirectoryAtPath(path).flatMap((name) => {
    if (!/^[\da-f-]{36}\.json$/.test(name)) {
      return []
    }

    try {
      const bytes = files.contents(`${path}/${name}`)

      if (!bytes || bytes.byteLength > 4096) {
        return []
      }

      const record: unknown = JSON.parse(new TextDecoder().decode(bytes))

      if (isDiscoveryRecord(record) && name === `${record.instanceId}.json`) {
        return [record]
      }
    } catch {}

    return []
  })
}

export function useLiveConnection() {
  const [sessions, setSessions] = useState<LiveSession[]>([])
  const [relayReady, setRelayReady] = useState(false)
  const links = useRef(new Map<string, Link>())
  const nextLogId = useRef(0)
  const pending = useRef(new Map<string, Pending>())

  useEffect(() => {
    const connections = links.current
    const requests = pending.current

    function publish() {
      const connected = [...connections.values()]

      setRelayReady(connected.some(({ ready }) => ready))
      setSessions(
        connected.flatMap(({ sessions, record, logs }) =>
          Array.from(sessions.values(), (session) => ({
            ...session,
            relayId: record.instanceId,
            project: record.project,
            logs: logs.get(session.id) ?? [],
            clearLogs() {
              logs.delete(session.id)
              publish()
            },
          })),
        ),
      )
    }

    function disconnect(link: Link) {
      if (connections.get(link.record.instanceId) !== link) {
        return
      }

      connections.delete(link.record.instanceId)
      for (const [id, request] of requests) {
        if (request.link === link) {
          requests.delete(id)
          request.resolve({
            ok: false,
            message: 'DevTools disconnected before receiving a reply.',
          })
        }
      }
    }

    function scan() {
      let records: DiscoveryRecord[]

      try {
        records = discoveryRecords()
      } catch {
        return
      }

      const ids = new Set(records.map(({ instanceId }) => instanceId))

      for (const [id, link] of connections) {
        if (!ids.has(id)) {
          disconnect(link)
          link.socket.close()
          publish()
        }
      }

      for (const record of records) {
        if (connections.has(record.instanceId)) {
          continue
        }

        let socket: PanelSocket

        try {
          socket = new NativeWebSocket(`${record.endpoint}/panel`)
        } catch {
          continue
        }

        const link: Link = {
          socket,
          sessions: new Map(),
          logs: new Map(),
          record,
          ready: false,
        }

        connections.set(record.instanceId, link)
        socket.onopen = () => socket.send(encodeFrame('hello', { grant: record.panelGrant }))

        socket.onmessage = ({ data }) => {
          if (connections.get(record.instanceId) !== link) {
            return
          }

          const frame = parseFrame(data)

          if (frame?.type === 'ready') {
            link.ready = true
            publish()
          } else if (link.ready && frame?.type === 'session' && isSession(frame.session)) {
            link.sessions.set(frame.session.id, frame.session)
            publish()
          } else if (
            link.ready &&
            frame?.type === 'log' &&
            isId(frame.sessionId) &&
            link.sessions.has(frame.sessionId) &&
            isLogEntry(frame.entry)
          ) {
            const previous = link.logs.get(frame.sessionId) ?? []

            link.logs.set(frame.sessionId, [
              ...previous.slice(-(maxSessionLogs - 1)),
              { ...frame.entry, id: ++nextLogId.current },
            ])

            publish()
          } else if (link.ready && frame?.type === 'disconnected' && isId(frame.sessionId)) {
            link.sessions.delete(frame.sessionId)
            link.logs.delete(frame.sessionId)
            publish()
          } else if (
            link.ready &&
            frame?.type === 'outcome' &&
            isId(frame.requestId) &&
            isOutcome(frame.outcome)
          ) {
            const request = requests.get(frame.requestId)

            if (request?.link === link) {
              requests.delete(frame.requestId)
              request.resolve(frame.outcome)
            }
          }
        }

        socket.onclose = () => {
          if (connections.get(record.instanceId) !== link) {
            return
          }

          disconnect(link)
          publish()
        }
      }
    }

    scan()

    const timer = setInterval(scan, 1000)

    return () => {
      clearInterval(timer)
      for (const link of connections.values()) {
        disconnect(link)
        link.socket.close()
      }
    }
  }, [])

  function send(session: LiveSession, command: Command): Promise<Outcome> {
    const link = links.current.get(session.relayId)

    if (!link?.sessions.has(session.id)) {
      return Promise.resolve({ ok: false, message: 'The app disconnected.' })
    }

    const requestId = crypto.randomUUID()

    return new Promise((resolve) => {
      try {
        pending.current.set(requestId, { link, resolve })
        link.socket.send(encodeFrame('request', { requestId, sessionId: session.id, command }))
      } catch {
        pending.current.delete(requestId)
        resolve({
          ok: false,
          message: 'Could not send the request to the app.',
        })
      }
    })
  }

  return { sessions, relayReady, send }
}
