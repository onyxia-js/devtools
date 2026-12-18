import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { desktopReleaseVersion } from './desktop-release-version.ts'
import { verifySparkleKey } from './verify-sparkle-key.ts'

const { RELEASE_TAG, RELEASE_BUILD_NUMBER, ONE_UPDATE_FEED, MACOS_SIGNING_IDENTITY, MACOS_BUNDLE_ID } = process.env
const required = [
  'RELEASE_TAG',
  'RELEASE_BUILD_NUMBER',
  'ONE_UPDATE_FEED',
  'MACOS_SIGNING_IDENTITY',
  'MACOS_BUNDLE_ID',
  'ONE_SPARKLE_DIR',
  'ONE_SPARKLE_PUBLIC_KEY',
  'ONE_SPARKLE_PRIVATE_KEY_FILE',
  'APPLE_API_KEY_FILE',
  'APPLE_API_KEY',
  'APPLE_API_ISSUER',
] as const

for (const name of required) {
  if (!process.env[name]) {
    throw new Error(`Missing ${name}`)
  }
}

if (MACOS_BUNDLE_ID!.length > 255 || !/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(MACOS_BUNDLE_ID!)) {
  throw new Error('MACOS_BUNDLE_ID must be a valid reverse-DNS bundle identifier')
}

const feed = new URL(ONE_UPDATE_FEED!)

if (
  feed.protocol !== 'https:' ||
  !feed.pathname.endsWith('/appcast.xml') ||
  feed.search ||
  feed.hash ||
  feed.username ||
  feed.password
) {
  throw new Error('ONE_UPDATE_FEED must be an HTTPS appcast.xml URL')
}

for (const name of ['ONE_SPARKLE_PRIVATE_KEY_FILE', 'APPLE_API_KEY_FILE'] as const) {
  if (!(await stat(process.env[name]!)).isFile()) {
    throw new Error(`${name} must name a file`)
  }
}

for (const file of [
  'bin/generate_appcast',
  'bin/sign_update',
  'Sparkle.framework/Versions/Current/Autoupdate',
  'Sparkle.framework/Versions/Current/Updater.app/Contents/MacOS/Updater',
  'Sparkle.framework/Versions/Current/XPCServices/Installer.xpc/Contents/MacOS/Installer',
  'Sparkle.framework/Versions/Current/XPCServices/Downloader.xpc/Contents/MacOS/Downloader',
]) {
  const info = await stat(join(process.env.ONE_SPARKLE_DIR!, file)).catch(() => undefined)

  if (!info?.isFile()) {
    throw new Error(`ONE_SPARKLE_DIR is missing ${file}`)
  }
}

const pkg = await Bun.file('package.json').json()
const release = desktopReleaseVersion(RELEASE_TAG!, pkg.version, RELEASE_BUILD_NUMBER!)
await verifySparkleKey(
  process.env.ONE_SPARKLE_PUBLIC_KEY!,
  process.env.ONE_SPARKLE_PRIVATE_KEY_FILE!,
  join(process.env.ONE_SPARKLE_DIR!, 'bin/sign_update'),
)
const command = Bun.spawn(
  [
    'one',
    'build',
    '--target',
    'macos',
    '--signing-identity',
    MACOS_SIGNING_IDENTITY!,
    '--version',
    release.version,
    '--build-number',
    release.buildNumber,
    '--update-feed',
    feed.href,
  ],
  { stdout: 'inherit', stderr: 'inherit', stdin: 'ignore' },
)

const code = await command.exited

if (code !== 0) {
  throw new Error(`macOS release build failed with exit code ${code}`)
}

for (const [field, expected] of [
  ['CFBundleIdentifier', MACOS_BUNDLE_ID!],
  ['SUFeedURL', feed.href],
  ['SUPublicEDKey', process.env.ONE_SPARKLE_PUBLIC_KEY!],
] as const) {
  const info = Bun.spawn(
    ['plutil', '-extract', field, 'raw', '-o', '-', '.one/native/macos/Onyxia DevTools.app/Contents/Info.plist'],
    { stdout: 'pipe', stderr: 'inherit', stdin: 'ignore' },
  )
  const value = (await new Response(info.stdout).text()).trim()
  if ((await info.exited) !== 0 || value !== expected) {
    throw new Error(`Built macOS app does not have the configured ${field}`)
  }
}
