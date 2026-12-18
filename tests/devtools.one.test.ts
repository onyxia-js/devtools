import { expect, open, test } from 'one/test'

test(
  'the app opens the DevTools panel',
  async () => {
    const app = await open('/')

    await expect(app.getByRole('tab', { name: 'Tweaks' })).toExist()
    await expect(app.getByRole('heading', { name: 'Framework' })).toExist()
  },
  { targets: ['headless', 'web'] },
)

test(
  'the macOS DevTools window opens with its pin control',
  async () => {
    const app = await open('/')

    await expect(app.getByRole('window', { name: 'DevTools' })).toExist()
    await expect(app.getByRole('button', { name: 'Keep on top' })).toExist()
  },
  { targets: ['macos'] },
)

test(
  'the Linux DevTools window waits for a session',
  async () => {
    const app = await open('/')

    expect((await app.getByText('Start the sandbox with bun run sandbox.').count()) > 0).toEqual(true)
    await expect(app.getByRole('button', { name: 'Keep on top' })).toHaveCount(0)
  },
  { targets: ['linux'] },
)

test(
  'the desktop viewer discovers and opens a live session',
  async () => {
    const { mkdir, unlink, writeFile } = await import('node:fs/promises')
    const { homedir } = await import('node:os')
    const { join } = await import('node:path')
    const { startDevtoolsRelay } = await import('@onyxia-js/devtools/relay')
    const { encodeFrame, protocolVersion } = await import('@onyxia-js/devtools/protocol')
    const origin = 'http://127.0.0.1:54321'
    const relay = startDevtoolsRelay(origin)
    const id = crypto.randomUUID()
    const directory =
      process.platform === 'linux'
        ? (await import('../src/ui/discovery.linux.ts')).linuxDiscoveryDirectory()
        : join(homedir(), 'Library', 'Caches', 'onyxia-devtools', `v${protocolVersion}`)

    const path = join(directory, `${id}.json`)
    let socket: WebSocket | undefined

    try {
      await mkdir(directory, { recursive: true, mode: 0o700 })
      await writeFile(
        path,
        JSON.stringify({
          v: protocolVersion,
          instanceId: id,
          project: 'Relay Test',
          endpoint: relay.endpoint,
          panelGrant: relay.panelGrant,
        }),
        { mode: 0o600, flag: 'wx' },
      )

      const BunWebSocket = WebSocket as unknown as new (
        url: string,
        options: { headers: Record<string, string> },
      ) => WebSocket

      socket = new BunWebSocket(`${relay.endpoint}/app`, { headers: { Origin: origin } })

      const connected = socket
      const invocation = Promise.withResolvers<unknown>()

      await new Promise<void>((resolve, reject) => {
        connected.onopen = () => {
          connected.send(encodeFrame('hello', { grant: relay.createTicket(), label: 'Web' }))
        }

        connected.onmessage = ({ data }) => {
          const frame = JSON.parse(String(data))

          if (frame.type === 'ready') {
            connected.send(
              encodeFrame('snapshot', {
                snapshot: {
                  actions: [
                    { id: 'test.action', title: 'Test action', availability: { ready: true } },
                  ],
                  tweaks: [],
                },
              }),
            )

            resolve()
          } else if (frame.type === 'invoke') {
            invocation.resolve(frame.command)
            connected.send(
              encodeFrame('outcome', { requestId: frame.requestId, outcome: { ok: true } }),
            )
          }
        }

        connected.onerror = () => reject(new Error('Could not connect test app'))
      })

      const app = await open('/')

      for (let attempt = 0; attempt < 50; attempt++) {
        if (await app.getByText('Relay Test').count()) {
          break
        }

        await Bun.sleep(100)
      }

      expect((await app.getByText('Relay Test').count()) > 0).toEqual(true)
      const panelRole = process.platform === 'linux' ? 'tab' : 'radio'
      await expect(app.getByRole(panelRole, { name: 'Tweaks' })).toExist()
      await app.getByRole(panelRole, { name: 'Actions' }).tap()
      await app.getByRole('button', { name: 'Run Test action, Run' }).tap()

      const received = await Promise.race([
        invocation.promise,
        Bun.sleep(5000).then(() => {
          throw new Error('Action was not delivered to the app')
        }),
      ])

      expect(received).toEqual({ type: 'action.run', id: 'test.action', input: {} })
      for (let attempt = 0; attempt < 50; attempt++) {
        if (await app.getByRole('button', { name: 'Run Test action, Succeeded' }).count()) {
          break
        }

        await Bun.sleep(100)
      }

      await expect(app.getByRole('button', { name: 'Run Test action, Succeeded' })).toExist()
    } finally {
      socket?.close()
      await unlink(path).catch(() => {})
      await relay.stop()
    }
  },
  { targets: ['macos', 'linux'] },
)
