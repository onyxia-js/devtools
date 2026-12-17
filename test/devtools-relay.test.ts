import { expect, test } from 'bun:test'
import { connectDevtoolsBridge } from '@onyxia-js/devtools/bridge'
import { createTweakStore } from 'onyxia/tweaks'
import { startDevtoolsRelay } from '@onyxia-js/devtools/relay'
import {
  protocolVersion,
  encodeFrame,
  isSnapshot,
  parseCommand,
  parseFrame,
} from '@onyxia-js/devtools/protocol'

const origin = 'http://127.0.0.1:54321'

test('easing tweaks accept finite curves and bound both time coordinates', () => {
  const value = [0.25, -0.2, 0.75, 1.4]
  const command = { type: 'tweak.set', id: 'demo.easing', value }

  expect(parseCommand(command)).toEqual(command)
  expect(parseCommand({ ...command, value: [0.25, 0, 2, 1] })).toBeUndefined()
  expect(parseCommand({ ...command, value: [-1, 0, 0.75, 1] })).toBeUndefined()

  expect(parseCommand({ ...command, value: [0.25, Infinity, 0.75, 1] })).toBeUndefined()

  const entry = {
    id: command.id,
    name: 'Easing',
    input: { type: 'easing' },
    value,
    override: null,
  }

  const snapshot = { actions: [], tweaks: [entry] }

  expect(isSnapshot(snapshot)).toBe(true)
  expect(
    isSnapshot({
      ...snapshot,
      tweaks: [{ ...entry, override: { x: 0, y: 0 } }],
    }),
  ).toBe(false)
})

test('XY tweaks accept one finite point and require ordered axes in snapshots', () => {
  const command = {
    type: 'tweak.set',
    id: 'demo.offset',
    value: { x: 4, y: -3 },
  }

  const axis = { min: -10, max: 10, step: 1 }
  const entry = {
    id: command.id,
    name: 'Offset',
    input: { type: 'xy', xAxis: axis, yAxis: axis },
    value: { x: 0, y: 0 },
    override: command.value,
  }

  const snapshot = { actions: [], tweaks: [entry] }

  expect(parseCommand(command)).toEqual(command)
  expect(parseCommand({ ...command, value: { x: 4 } })).toBeUndefined()
  expect(parseCommand({ ...command, value: { x: 4, y: Infinity } })).toBeUndefined()

  expect(parseCommand({ ...command, value: { x: 4, y: -3, z: 0 } })).toBeUndefined()

  expect(isSnapshot(snapshot)).toBe(true)
  expect(isSnapshot({ ...snapshot, tweaks: [{ ...entry, override: 4 }] })).toBe(false)

  expect(
    isSnapshot({
      ...snapshot,
      tweaks: [{ ...entry, input: { ...entry.input, yAxis: { min: 10, max: -10 } } }],
    }),
  ).toBe(false)
})

function connect(url: string, appOrigin?: string) {
  const socket = appOrigin
    ? new WebSocket(url, { headers: { Origin: appOrigin } })
    : new WebSocket(url)

  const closed = new Promise<CloseEvent>((resolve) => {
    socket.onclose = resolve
  })

  const frames: NonNullable<ReturnType<typeof parseFrame>>[] = []

  socket.onmessage = ({ data }) => {
    const frame = parseFrame(data)

    if (frame) {
      frames.push(frame)
    }
  }

  return {
    socket,
    closed,
    opened: new Promise<void>((resolve) => {
      socket.onopen = () => resolve()
    }),
    send(type: string, fields: object) {
      socket.send(encodeFrame(type, fields))
    },
    async next(type: string) {
      for (let attempt = 0; attempt < 100; attempt++) {
        const index = frames.findIndex((frame) => frame.type === type)

        if (index >= 0) {
          return frames.splice(0, index + 1).at(-1)
        }

        await Bun.sleep(10)
      }

      throw new Error(`Missing ${type} frame`)
    },
    frames,
  }
}

test('the relay separates the browser origin, panel grant, and single-use app grant', async () => {
  const relay = startDevtoolsRelay(origin)

  try {
    const wrongOrigin = connect(`${relay.endpoint}/app`, 'http://127.0.0.1:54322')

    expect((await wrongOrigin.closed).code).toBe(1006)

    const browserPanel = connect(`${relay.endpoint}/panel`, origin)

    expect((await browserPanel.closed).code).toBe(1006)

    const ticket = relay.createTicket()
    const wrongRole = connect(`${relay.endpoint}/panel`)

    await wrongRole.opened
    wrongRole.send('hello', { grant: ticket })
    expect((await wrongRole.closed).code).toBe(1008)

    const app = connect(`${relay.endpoint}/app`, origin)

    await app.opened
    app.send('hello', { grant: ticket, label: 'Web' })
    expect((await app.next('ready'))?.resumeGrant).toHaveLength(64)

    const replay = connect(`${relay.endpoint}/app`, origin)

    await replay.opened
    replay.send('hello', { grant: ticket, label: 'Replay' })
    expect((await replay.closed).code).toBe(1008)
  } finally {
    await relay.stop()
  }
})

test('a resumed app gets fresh state and no pending command is replayed', async () => {
  const relay = startDevtoolsRelay(origin)

  try {
    const panel = connect(`${relay.endpoint}/panel`)

    await panel.opened
    panel.send('hello', { grant: relay.panelGrant })
    await panel.next('ready')

    const app = connect(`${relay.endpoint}/app`, origin)

    await app.opened
    app.send('hello', { grant: relay.createTicket(), label: 'Web' })

    const resumeGrant = (await app.next('ready'))?.resumeGrant
    const snapshot = {
      actions: [],
      tweaks: [
        {
          id: 'display scale',
          name: 'Scale',
          group: 'Display',
          input: { type: 'select', options: [1, 2, 'auto'] },
          value: 1,
          override: null,
        },
      ],
    }

    const styles = [
      {
        location: 'app.tsx:4:21',
        source: 'css({ padding: "4" })',
        className: 'p_4',
      },
    ]

    app.send('snapshot', { snapshot: { ...snapshot, styles } })

    const session = (await panel.next('session'))?.session as { id: string }

    expect(session).toMatchObject({ snapshot: { ...snapshot, styles } })

    const command = { type: 'action.run', id: 'demo.increment', input: {} }

    panel.send('request', {
      requestId: 'first',
      sessionId: session.id,
      command: { ...command, extra: 'ignored' },
    })

    const interrupted = await app.next('invoke')

    expect(interrupted?.command).toEqual(command)

    app.socket.close()
    await panel.next('disconnected')
    expect(await panel.next('outcome')).toMatchObject({
      requestId: 'first',
      outcome: { ok: false },
    })

    const reloaded = connect(`${relay.endpoint}/app`, origin)

    await reloaded.opened
    reloaded.send('hello', { grant: resumeGrant, label: 'Web' })
    await reloaded.next('ready')
    reloaded.send('snapshot', { snapshot })
    expect((await panel.next('session'))?.session).toMatchObject({
      id: session.id,
    })

    panel.send('request', {
      requestId: 'second',
      sessionId: session.id,
      command,
    })

    const invocation = await reloaded.next('invoke')

    expect(invocation?.requestId).not.toBe(interrupted?.requestId)
    reloaded.send('outcome', {
      requestId: interrupted?.requestId,
      outcome: { ok: true },
    })

    reloaded.send('outcome', {
      requestId: invocation?.requestId,
      outcome: { ok: true, result: { count: 1 } },
    })

    expect(await panel.next('outcome')).toMatchObject({
      requestId: 'second',
      outcome: { ok: true, result: { count: 1 } },
    })

    expect(reloaded.frames).toEqual([])
  } finally {
    await relay.stop()
  }
})

test('console records are validated and attributed to the connected app', async () => {
  const relay = startDevtoolsRelay(origin)

  try {
    const panel = connect(`${relay.endpoint}/panel`)

    await panel.opened
    panel.send('hello', { grant: relay.panelGrant })
    await panel.next('ready')

    const app = connect(`${relay.endpoint}/app`, origin)

    await app.opened
    app.send('hello', { grant: relay.createTicket(), label: 'Web' })
    await app.next('ready')
    app.send('snapshot', { snapshot: { actions: [], tweaks: [] } })

    const session = await panel.next('session')

    const entry = {
      at: '2026-12-09T00:00:00.000Z',
      level: 'warn',
      line: 'A real console warning',
    }

    app.send('log', { entry: { ...entry, level: 'invalid' } })
    app.send('log', { sessionId: 'spoofed', entry })
    expect(await panel.next('log')).toMatchObject({
      sessionId: (session?.session as { id: string } | undefined)?.id,
      entry,
    })
  } finally {
    await relay.stop()
  }
})

test('the bridge forwards real console calls and restores the original console on cleanup', async () => {
  const relay = startDevtoolsRelay(origin)
  const original = console.info
  let stop: (() => void) | undefined

  try {
    const panel = connect(`${relay.endpoint}/panel`)

    await panel.opened
    panel.send('hello', { grant: relay.panelGrant })
    await panel.next('ready')

    stop = connectDevtoolsBridge({
      endpoint: relay.endpoint,
      grant: relay.createTicket(),
      label: 'Web',
      tweaks: createTweakStore(),
      captureConsole: true,
      openSocket: (url) => new WebSocket(url, { headers: { Origin: origin } }),
    })

    await panel.next('session')
    console.info('DevTools bridge test', { connected: true })
    expect(await panel.next('log')).toMatchObject({
      entry: { level: 'info', line: 'DevTools bridge test {"connected":true}' },
    })

    stop()
    expect(console.info).toBe(original)
  } finally {
    stop?.()
    await relay.stop()
  }
})

test('the bridge publishes one session’s inspector selection and preserves it when canceling a pick', async () => {
  const relay = startDevtoolsRelay(origin)
  let dispose: (() => void) | undefined
  let picking = false
  let selection: import('@onyxia-js/devtools/protocol').InspectedElement | undefined

  let completePick: (() => void) | undefined

  try {
    const panel = connect(`${relay.endpoint}/panel`)

    await panel.opened
    panel.send('hello', { grant: relay.panelGrant })
    await panel.next('ready')

    dispose = connectDevtoolsBridge({
      endpoint: relay.endpoint,
      grant: relay.createTicket(),
      label: 'Web',
      tweaks: createTweakStore(),
      openSocket: (url) => new WebSocket(url, { headers: { Origin: origin } }),
      inspector: {
        start(onChange) {
          picking = true
          completePick = onChange
        },
        cancel() {
          picking = false
        },
        clear() {
          picking = false
          selection = undefined
        },
        read: () => ({ picking, element: selection }),
      },
    })

    const session = (await panel.next('session'))?.session as { id: string }

    expect(session).toMatchObject({
      snapshot: { inspection: { picking: false } },
    })

    async function request(type: 'inspect.start' | 'inspect.cancel' | 'inspect.clear') {
      panel.send('request', {
        requestId: type,
        sessionId: session.id,
        command: { type },
      })

      expect(await panel.next('outcome')).toMatchObject({
        requestId: type,
        outcome: { ok: true },
      })

      return (await panel.next('session'))?.session
    }

    expect(await request('inspect.start')).toMatchObject({
      snapshot: { inspection: { picking: true } },
    })

    selection = {
      id: 1,
      name: 'Counter',
      selector: 'p',
      classes: ['counter'],
      tweakIds: ['counter.step'],
      props: { options: { levels: [1, null, true] } },
      styles: { display: 'block' },
    }

    picking = false
    completePick?.()
    expect((await panel.next('session'))?.session).toMatchObject({
      snapshot: { inspection: { picking: false, element: selection } },
    })

    await request('inspect.start')
    expect(await request('inspect.cancel')).toMatchObject({
      snapshot: { inspection: { picking: false, element: selection } },
    })

    const cleared = await request('inspect.clear')

    expect(cleared).toMatchObject({
      snapshot: { inspection: { picking: false } },
    })

    expect(cleared).not.toMatchObject({
      snapshot: { inspection: { element: selection } },
    })
  } finally {
    dispose?.()
    await relay.stop()
  }
})

test('spring tweak frames require a complete pair within the editor bounds', () => {
  const value = { stiffness: 170, damping: 18 }
  const command = { type: 'tweak.set', id: 'demo.spring', value }
  const entry = {
    id: command.id,
    name: 'Spring',
    input: { type: 'spring' },
    value,
    override: null,
  }

  expect(parseCommand(command)).toEqual(command)
  expect(parseCommand({ ...command, value: { stiffness: 170 } })).toBeUndefined()

  expect(parseCommand({ ...command, value: { stiffness: 0, damping: 18 } })).toBeUndefined()

  expect(parseCommand({ ...command, value: { stiffness: 170, damping: -1 } })).toBeUndefined()

  expect(isSnapshot({ actions: [], tweaks: [entry] })).toBe(true)
  expect(
    isSnapshot({
      actions: [],
      tweaks: [{ ...entry, override: { x: 0, y: 0 } }],
    }),
  ).toBe(false)
})

test('wire frames reject other protocol versions', () => {
  expect(parseFrame(encodeFrame('hello', {}))?.v).toBe(protocolVersion)
  expect(parseFrame(JSON.stringify({ v: protocolVersion + 1, type: 'hello' }))).toBeUndefined()
})
