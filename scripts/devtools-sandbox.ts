import { mkdir, rename, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sandboxConfig from '../sandbox/one.config.ts'
import { startDevtoolsRelay } from '@onyxia-js/devtools/relay'
import { protocolVersion, type DiscoveryRecord } from '@onyxia-js/devtools/protocol'
import { linuxDiscoveryDirectory } from '../src/ui/discovery.linux.ts'

const sandboxDirectory = fileURLToPath(new URL('../sandbox/', import.meta.url))

export async function startDevtoolsSandbox() {
  const sandbox = Bun.spawn(['one', 'dev', '--port', '0'], {
    cwd: sandboxDirectory,
    stdout: 'pipe',
    stderr: 'inherit',
  })

  let relay: ReturnType<typeof startDevtoolsRelay> | undefined
  let recordPath: string | undefined
  let stopPromise: Promise<void> | undefined
  const stop = () =>
    (stopPromise ??= (async () => {
      sandbox.kill()
      if (recordPath) {
        await unlink(recordPath).catch(() => {})
      }

      await relay?.stop()
      await sandbox.exited
    })())

  try {
    const { promise, resolve, reject } = Promise.withResolvers<URL>()
    const timeout = setTimeout(
      () => reject(new Error('One did not publish a sandbox URL.')),
      20_000,
    )

    void sandbox.exited.then(() => reject(new Error('One exited before publishing a sandbox URL.')))

    void (async () => {
      let startup = ''
      let announced = false

      try {
        for await (const chunk of sandbox.stdout.pipeThrough(new TextDecoderStream())) {
          if (announced) {
            process.stdout.write(chunk)
            continue
          }

          startup += chunk

          const match = startup.match(/http:\/\/127\.0\.0\.1:\d+\//)

          if (match) {
            announced = true
            resolve(new URL(match[0]))
            process.stdout.write(startup)
          }
        }
      } catch (error) {
        reject(error)
      }
    })()

    const url = await promise.finally(() => clearTimeout(timeout))
    const runningRelay = startDevtoolsRelay(url.origin)

    relay = runningRelay

    const instanceId = crypto.randomUUID()
    const directory =
      process.platform === 'linux'
        ? linuxDiscoveryDirectory()
        : join(homedir(), 'Library', 'Caches', 'onyxia-devtools', `v${protocolVersion}`)

    await mkdir(directory, { recursive: true, mode: 0o700 })

    const path = join(directory, `${instanceId}.json`)
    const record: DiscoveryRecord = {
      v: protocolVersion,
      instanceId,
      project: 'One Sandbox',
      endpoint: relay.endpoint,
      panelGrant: relay.panelGrant,
    }

    await writeFile(`${path}.tmp`, JSON.stringify(record), {
      mode: 0o600,
      flag: 'wx',
    })

    try {
      await rename(`${path}.tmp`, path)
    } catch (error) {
      await unlink(`${path}.tmp`).catch(() => {})
      throw error
    }

    recordPath = path

    return {
      origin: url.origin,
      record,
      exited: sandbox.exited,
      pairURL() {
        const paired = new URL('/devtools-api', url)

        paired.hash = new URLSearchParams({
          onyxiaEndpoint: record.endpoint,
          onyxiaTicket: runningRelay.createTicket(),
        }).toString()

        return paired.toString()
      },
      stop,
    }
  } catch (error) {
    await stop()
    throw error
  }
}

async function runCommand(args: string[]) {
  const command = Bun.spawn(args, {
    cwd: sandboxDirectory,
    stdout: 'inherit',
    stderr: 'inherit',
  })

  const code = await command.exited

  if (code !== 0) {
    throw new Error(`${args[0]} ${args[1]} exited with code ${code}.`)
  }
}

async function main() {
  const { values } = parseArgs({
    options: { target: { type: 'string', default: 'web' } },
  })

  const { target } = values

  if (target === 'ios-simulator') {
    const device = '776C9DF1-2853-4636-93E4-EF125CF9B24C'

    await runCommand(['xcrun', 'simctl', 'bootstatus', device, '-b'])
    await runCommand(['one', 'dev', '--port', '0', '--target', target, '--device', device])

    return
  }

  if (target === 'android') {
    const output = '.one/native/android'

    await runCommand(['one', 'build', '--target', 'android', '--outdir', output])

    await runCommand(['adb', '-d', 'install', '-r', join(output, 'app.apk')])
    await runCommand([
      'adb',
      '-d',
      'shell',
      'am',
      'start',
      '-a',
      'android.intent.action.MAIN',
      '-c',
      'android.intent.category.LAUNCHER',
      '-p',
      sandboxConfig.native.app.android.applicationId,
    ])

    return
  }

  if (target !== 'web') {
    throw new Error('Expected --target web, ios-simulator, or android.')
  }

  const sandbox = await startDevtoolsSandbox()
  const stop = () => void sandbox.stop()

  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  try {
    const open = Bun.spawn(
      [process.platform === 'linux' ? 'xdg-open' : 'open', sandbox.pairURL()],
      {
        stdout: 'ignore',
        stderr: 'ignore',
      },
    )

    if (await open.exited) {
      throw new Error('Could not open the sandbox in a browser.')
    }

    console.log('DevTools relay is running. Open the Onyxia DevTools desktop app to connect.')

    await sandbox.exited
  } finally {
    process.removeListener('SIGINT', stop)
    process.removeListener('SIGTERM', stop)
    await sandbox.stop()
  }
}

if (import.meta.main) {
  await main()
}
