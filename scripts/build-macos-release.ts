import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { desktopReleaseVersion } from './desktop-release-version.ts'

const { RELEASE_TAG, RELEASE_BUILD_NUMBER, ONE_UPDATE_FEED, MACOS_SIGNING_IDENTITY } = process.env
const required = [
  'RELEASE_TAG',
  'RELEASE_BUILD_NUMBER',
  'ONE_UPDATE_FEED',
  'MACOS_SIGNING_IDENTITY',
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
