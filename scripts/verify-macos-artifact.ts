import { createReadStream } from 'node:fs'
import { lstat, readFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { basename, join } from 'node:path'
import { desktopReleaseVersion } from './desktop-release-version.ts'

async function sha256(path: string) {
  const hash = createHash('sha256')

  for await (const chunk of createReadStream(path)) {
    hash.update(chunk)
  }

  return hash.digest('hex')
}

export async function verifyMacArtifact(
  directory: string,
  expected: { tag: string; sourceSha: string; workflowSha: string; runId: string; bundleId: string; feedUrl: string; publicKey: string },
) {
  const record: unknown = JSON.parse(await readFile(join(directory, 'provenance.json'), 'utf8'))

  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new Error('Invalid provenance')
  }

  const fields = record as Record<string, unknown>
  const {
    tag,
    sourceSha,
    workflowSha,
    buildRunId,
    buildNumber,
    version,
    bundleId,
    feedUrl,
    sparklePublicKey,
    image,
    imageSha256,
    appcastSha256,
  } = fields

  if (
    typeof tag !== 'string' ||
    typeof sourceSha !== 'string' ||
    typeof workflowSha !== 'string' ||
    typeof buildRunId !== 'string' ||
    typeof buildNumber !== 'string' ||
    typeof version !== 'string' ||
    typeof bundleId !== 'string' ||
    bundleId.length > 255 ||
    !/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(bundleId) ||
    typeof feedUrl !== 'string' ||
    typeof sparklePublicKey !== 'string' ||
    !/^[A-Za-z0-9+/]{43}=$/.test(sparklePublicKey) ||
    typeof image !== 'string' ||
    typeof imageSha256 !== 'string' ||
    typeof appcastSha256 !== 'string' ||
    !/^[a-f0-9]{40}$/.test(sourceSha) ||
    !/^[a-f0-9]{40}$/.test(workflowSha) ||
    !/^[1-9]\d*$/.test(buildRunId) ||
    !/^[a-f0-9]{64}$/.test(imageSha256) ||
    !/^[a-f0-9]{64}$/.test(appcastSha256) ||
    image !== basename(image) ||
    !/^[A-Za-z0-9][A-Za-z0-9 ._-]*\.dmg$/.test(image)
  ) {
    throw new Error('Invalid provenance fields')
  }

  desktopReleaseVersion(tag, version, buildNumber)
  if (
    tag !== expected.tag ||
    sourceSha !== expected.sourceSha ||
    workflowSha !== expected.workflowSha ||
    buildRunId !== expected.runId ||
    bundleId !== expected.bundleId ||
    feedUrl !== expected.feedUrl ||
    sparklePublicKey !== expected.publicKey
  ) {
    throw new Error('Artifact does not match the release tag, commits, or build run')
  }

  const images = (await readdir(directory)).filter((name) => name.endsWith('.dmg'))

  if (images.length !== 1 || images[0] !== image) {
    throw new Error('Expected exactly the recorded DMG')
  }

  const imagePath = join(directory, image)
  const appcastPath = join(directory, 'appcast.xml')

  if (!(await lstat(imagePath)).isFile() || !(await lstat(appcastPath)).isFile()) {
    throw new Error('Release assets must be regular files')
  }

  if ((await sha256(imagePath)) !== imageSha256 || (await sha256(appcastPath)) !== appcastSha256) {
    throw new Error('Release asset checksum mismatch')
  }

  return { image }
}

if (import.meta.main) {
  const [directory, tag, sourceSha, workflowSha, runId, bundleId, feedUrl, publicKey] = process.argv.slice(2)

  if (!directory || !tag || !sourceSha || !workflowSha || !runId || !bundleId || !feedUrl || !publicKey) {
    throw new Error('Expected directory, release, commits, run, bundle ID, feed URL, and public key')
  }

  console.log(
    JSON.stringify(await verifyMacArtifact(directory, { tag, sourceSha, workflowSha, runId, bundleId, feedUrl, publicKey })),
  )
}
