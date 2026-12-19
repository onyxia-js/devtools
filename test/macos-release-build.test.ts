import { expect, test } from 'bun:test'
import { generateKeyPairSync } from 'node:crypto'
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { version } from '../package.json'

test('macOS release validates inputs before invoking One with the mapped version', async () => {
  const root = await mkdtemp(join(tmpdir(), 'devtools-release-'))

  try {
    const bin = join(root, 'bin')
    const sparkle = join(root, 'sparkle')
    const output = join(root, 'args')

    await mkdir(bin)
    await mkdir(join(sparkle, 'bin'), { recursive: true })
    await writeFile(join(sparkle, 'bin', 'generate_appcast'), '')
    await writeFile(
      join(sparkle, 'bin', 'sign_update'),
      '#!/usr/bin/env bun\nimport { sign } from "node:crypto"\nimport { readFileSync } from "node:fs"\nconsole.log(sign(null, readFileSync(process.argv.at(-1)), readFileSync(process.argv[3])).toString("base64"))\n',
    )
    await chmod(join(sparkle, 'bin', 'sign_update'), 0o755)
    for (const component of [
      'Autoupdate',
      'Updater.app/Contents/MacOS/Updater',
      'XPCServices/Installer.xpc/Contents/MacOS/Installer',
      'XPCServices/Downloader.xpc/Contents/MacOS/Downloader',
    ]) {
      const path = join(sparkle, 'Sparkle.framework/Versions/Current', component)

      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, '')
    }

    await writeFile(join(root, 'apple.key'), '')
    const { privateKey, publicKey } = generateKeyPairSync('ed25519')
    await writeFile(join(root, 'sparkle.key'), privateKey.export({ format: 'pem', type: 'pkcs8' }))
    await writeFile(join(bin, 'one'), '#!/bin/sh\nprintf "%s\\n" "$@" > "$TEST_ARGS"\n')
    await chmod(join(bin, 'one'), 0o755)
    await writeFile(
      join(bin, 'plutil'),
      '#!/bin/sh\ncase "$2" in CFBundleIdentifier) printf "%s\\n" "$TEST_BUNDLE_ID";; SUFeedURL) printf "%s\\n" "$TEST_FEED";; SUPublicEDKey) printf "%s\\n" "$TEST_PUBLIC_KEY";; *) exit 1;; esac\n',
    )
    await chmod(join(bin, 'plutil'), 0o755)

    const publicKeyBase64 = publicKey
      .export({ format: 'der', type: 'spki' })
      .subarray(-32)
      .toString('base64')
    const env = {
      ...process.env,
      PATH: `${bin}${delimiter}${process.env.PATH}`,
      TEST_ARGS: output,
      RELEASE_TAG: `v${version}`,
      RELEASE_BUILD_NUMBER: '42',
      ONE_UPDATE_FEED: 'https://example.test/updates/appcast.xml',
      MACOS_SIGNING_IDENTITY: 'test-identity',
      MACOS_BUNDLE_ID: 'dev.onyxia.Devtools.Candidate',
      TEST_BUNDLE_ID: 'dev.onyxia.Devtools.Candidate',
      TEST_FEED: 'https://example.test/updates/appcast.xml',
      TEST_PUBLIC_KEY: publicKeyBase64,
      ONE_SPARKLE_DIR: sparkle,
      ONE_SPARKLE_PUBLIC_KEY: publicKeyBase64,
      ONE_SPARKLE_PRIVATE_KEY_FILE: join(root, 'sparkle.key'),
      APPLE_API_KEY_FILE: join(root, 'apple.key'),
      APPLE_API_KEY: 'test-key-id',
      APPLE_API_ISSUER: 'test-issuer',
    }

    const run = (overrides: Record<string, string> = {}) =>
      Bun.spawn(['bun', 'scripts/build-macos-release.ts'], {
        env: { ...env, ...overrides },
        stdout: 'pipe',
        stderr: 'pipe',
      })

    const valid = run()

    expect(await valid.exited).toBe(0)
    expect((await readFile(output, 'utf8')).trim().split('\n')).toEqual([
      'build',
      '--target',
      'macos',
      '--signing-identity',
      'test-identity',
      '--version',
      version.split('-')[0],
      '--build-number',
      '42',
      '--update-feed',
      'https://example.test/updates/appcast.xml',
    ])

    await rm(output)

    const invalid = run({ ONE_UPDATE_FEED: 'http://example.test/appcast.xml' })

    expect(await invalid.exited).not.toBe(0)
    expect(await Bun.file(output).exists()).toBe(false)

    const invalidId = run({ MACOS_BUNDLE_ID: 'invalid id' })

    expect(await invalidId.exited).not.toBe(0)
    expect(await Bun.file(output).exists()).toBe(false)

    const missingId = run({ MACOS_BUNDLE_ID: '' })

    expect(await missingId.exited).not.toBe(0)
    expect(await Bun.file(output).exists()).toBe(false)

    const otherKey = generateKeyPairSync('ed25519')
      .publicKey.export({ format: 'der', type: 'spki' })
      .subarray(-32)
      .toString('base64')
    const wrongKey = run({ ONE_SPARKLE_PUBLIC_KEY: otherKey })

    expect(await wrongKey.exited).not.toBe(0)
    expect(await Bun.file(output).exists()).toBe(false)

    const wrongId = run({ TEST_BUNDLE_ID: 'dev.onyxia.Devtools.Other' })

    expect(await wrongId.exited).not.toBe(0)
    await rm(output)

    const wrongFeed = run({ TEST_FEED: 'https://other.test/appcast.xml' })

    expect(await wrongFeed.exited).not.toBe(0)
    await rm(output)

    const wrongEmbeddedKey = run({ TEST_PUBLIC_KEY: otherKey })

    expect(await wrongEmbeddedKey.exited).not.toBe(0)
    await rm(output)
    await rm(join(sparkle, 'Sparkle.framework/Versions/Current/Autoupdate'))

    const incomplete = run()

    expect(await incomplete.exited).not.toBe(0)
    expect(await Bun.file(output).exists()).toBe(false)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
