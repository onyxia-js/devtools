import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { ServerWebSocket } from 'bun'
import {
  encodeFrame,
  isGrant,
  isId,
  isLogEntry,
  isOutcome,
  isSnapshot,
  maxFrameSize,
  parseCommand,
  parseFrame,
  type Session,
} from './protocol.js'

type Socket = ServerWebSocket<{
  role: 'app' | 'panel'
  authenticated: boolean
  authTimer?: ReturnType<typeof setTimeout>
  app?: App
}>

type App = {
  id: string
  label: string
  socket?: Socket
  session?: Session
  disconnectedAt?: number
}

type Pending = {
  app: Socket
  panel: Socket
  requestId: string
  timer: ReturnType<typeof setTimeout>
}

const grant = () => randomBytes(32).toString('hex')
const matches = (value: unknown, expected: string) =>
  isGrant(value) && timingSafeEqual(Buffer.from(value), Buffer.from(expected))

export function startDevtoolsRelay(appOrigin: string) {
  const panelGrant = grant()
  const tickets = new Map<string, number>()
  const apps = new Map<string, App>()
  const panels = new Set<Socket>()
  const pending = new Map<string, Pending>()
  const maxSessions = 64

  function send(socket: Socket, type: string, fields: object = {}) {
    try {
      socket.send(encodeFrame(type, fields))
    } catch {
      socket.close(1009, 'Frame too large')
    }
  }

  function finish(id: string, operation: Pending, outcome: object) {
    pending.delete(id)
    clearTimeout(operation.timer)
    send(operation.panel, 'outcome', {
      requestId: operation.requestId,
      outcome,
    })
  }

  function authenticate(socket: Socket, frame: ReturnType<typeof parseFrame>) {
    if (frame?.type !== 'hello' || !isGrant(frame.grant)) {
      socket.close(1008, 'Authentication required')
      return
    }

    if (socket.data.role === 'panel') {
      if (!matches(frame.grant, panelGrant) || panels.size >= maxSessions) {
        socket.close(1008, 'Panel not authorized')
        return
      }

      panels.add(socket)
      socket.data.authenticated = true
      clearTimeout(socket.data.authTimer)
      send(socket, 'ready')
      for (const { session } of apps.values()) {
        if (session) {
          send(socket, 'session', { session })
        }
      }

      return
    }

    if (typeof frame.label !== 'string' || !frame.label.trim() || frame.label.length > 120) {
      socket.close(1008, 'Invalid session label')
      return
    }

    const now = Date.now()

    for (const [token, expiration] of tickets) {
      if (expiration <= now) {
        tickets.delete(token)
      }
    }

    for (const [token, app] of apps) {
      if (app.disconnectedAt !== undefined && now - app.disconnectedAt > 60 * 60_000) {
        apps.delete(token)
      }
    }

    const resume = apps.get(frame.grant)
    const paired = tickets.delete(frame.grant)
    const needsSession = !resume || resume.socket !== undefined

    if ((!paired && !resume) || (needsSession && apps.size >= maxSessions)) {
      socket.close(1008, 'App not authorized')
      return
    }

    // A duplicated browser tab can inherit session storage. Give it its own
    // credential and identity while the original socket is still active.
    const resumeGrant = needsSession ? grant() : frame.grant
    const app = needsSession ? { id: crypto.randomUUID(), label: frame.label } : resume

    app.socket = socket
    app.disconnectedAt = undefined
    apps.set(resumeGrant, app)
    socket.data.app = app
    socket.data.authenticated = true
    clearTimeout(socket.data.authTimer)
    send(socket, 'ready', { resumeGrant })
  }

  const server = Bun.serve<Socket['data']>({
    hostname: '127.0.0.1',
    port: 0,
    fetch(request, host) {
      const url = new URL(request.url)
      const origin = request.headers.get('origin')

      if (url.host === `127.0.0.1:${host.port}`) {
        const role =
          url.pathname === '/app' && origin === appOrigin
            ? 'app'
            : url.pathname === '/panel' && origin === null
              ? 'panel'
              : undefined

        if (role && host.upgrade(request, { data: { role, authenticated: false } })) {
          return
        }
      }

      return new Response(null, { status: 403 })
    },
    websocket: {
      maxPayloadLength: maxFrameSize,
      backpressureLimit: maxFrameSize * 4,
      closeOnBackpressureLimit: true,
      sendPings: true,
      idleTimeout: 30,
      open(socket) {
        socket.data.authTimer = setTimeout(() => socket.close(1008, 'Authentication expired'), 3000)
      },
      message(socket, payload) {
        const frame = parseFrame(payload)

        if (!socket.data.authenticated) {
          authenticate(socket, frame)
          return
        }

        if (!frame) {
          socket.close(1003, 'Invalid frame')
          return
        }

        const app = socket.data.app

        if (app) {
          if (frame.type === 'snapshot' && isSnapshot(frame.snapshot)) {
            app.session = {
              id: app.id,
              label: app.label,
              snapshot: frame.snapshot,
            }

            for (const panel of panels) {
              send(panel, 'session', { session: app.session })
            }
          } else if (frame.type === 'log' && app.session && isLogEntry(frame.entry)) {
            for (const panel of panels) {
              send(panel, 'log', { sessionId: app.id, entry: frame.entry })
            }
          } else if (
            frame.type === 'outcome' &&
            isId(frame.requestId) &&
            isOutcome(frame.outcome)
          ) {
            const operation = pending.get(frame.requestId)

            if (operation?.app === socket) {
              finish(frame.requestId, operation, frame.outcome)
            }
          }

          return
        }

        if (frame.type !== 'request' || !isId(frame.requestId) || !isId(frame.sessionId)) {
          return
        }

        const { requestId, sessionId } = frame
        const command = parseCommand(frame.command)
        const target = Array.from(apps.values()).find(
          ({ session }) => session?.id === sessionId,
        )?.socket

        if (
          Array.from(pending.values()).some(
            (operation) => operation.panel === socket && operation.requestId === requestId,
          )
        ) {
          return
        }

        if (!command || !target || pending.size >= 256) {
          send(socket, 'outcome', {
            requestId,
            outcome: {
              ok: false,
              message: target ? 'DevTools could not accept the request.' : 'The app disconnected.',
            },
          })

          return
        }

        const id = crypto.randomUUID()
        const operation: Pending = {
          app: target,
          panel: socket,
          requestId,
          timer: setTimeout(
            () =>
              finish(id, operation, {
                ok: false,
                message: 'No reply from the app. The action may have run.',
              }),
            60_000,
          ),
        }

        pending.set(id, operation)
        send(target, 'invoke', { requestId: id, command })
      },
      close(socket) {
        clearTimeout(socket.data.authTimer)
        panels.delete(socket)

        const app = socket.data.app

        if (app?.socket === socket) {
          app.socket = undefined
          app.session = undefined
          app.disconnectedAt = Date.now()
          for (const panel of panels) {
            send(panel, 'disconnected', { sessionId: app.id })
          }
        }

        for (const [id, operation] of pending) {
          if (operation.panel === socket) {
            pending.delete(id)
            clearTimeout(operation.timer)
          } else if (operation.app === socket) {
            finish(id, operation, {
              ok: false,
              message: 'The app disconnected before replying.',
            })
          }
        }
      },
    },
  })

  return {
    endpoint: `ws://127.0.0.1:${server.port}`,
    panelGrant,
    createTicket() {
      const ticket = grant()

      tickets.set(ticket, Date.now() + 60_000)
      return ticket
    },
    stop() {
      return server.stop(true)
    },
  }
}
