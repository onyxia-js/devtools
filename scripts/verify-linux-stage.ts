import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { desktopReleaseVersion } from './desktop-release-version.ts'

async function checkFile(directory: string, name: string, expected: string) {
  const path = join(directory, name)
  if (!(await lstat(path)).isFile()) throw new Error('Release assets must be regular files')
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  if (hash.digest('hex') !== expected) throw new Error('Release asset checksum mismatch')
}

export async function verifyLinuxStage(
  directory: string,
  expected: { tag: string; sourceSha: string; workflowSha: string; runId: string; appId: string; updateUrl: string; fingerprint: string },
) {
  const record: unknown = JSON.parse(await readFile(join(directory, 'provenance.json'), 'utf8'))
  if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error('Invalid provenance')
  const fields = record as Record<string, unknown>
  const { tag, sourceSha, workflowSha, buildRunId, flatpakRunId, version, appId, updateUrl, signingFingerprint, bundle, bundleSha256, repositorySha256, publicKeySha256, ostreeCommit } = fields
  if (
    typeof tag !== 'string' || typeof sourceSha !== 'string' || !/^[a-f0-9]{40}$/.test(sourceSha) ||
    typeof workflowSha !== 'string' || !/^[a-f0-9]{40}$/.test(workflowSha) ||
    typeof buildRunId !== 'string' || !/^[1-9]\d*$/.test(buildRunId) ||
    typeof flatpakRunId !== 'string' || !/^[1-9]\d*$/.test(flatpakRunId) ||
    typeof version !== 'string' || typeof appId !== 'string' || appId.length > 255 ||
    !/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_-]*){2,}$/.test(appId) || appId === 'dev.onyxia.Devtools.Experiment' ||
    typeof updateUrl !== 'string' || typeof signingFingerprint !== 'string' || !/^([a-fA-F0-9]{40}|[a-fA-F0-9]{64})$/.test(signingFingerprint) ||
    typeof bundle !== 'string' || bundle !== `Onyxia-DevTools-${version}-linux-x86_64.flatpak` ||
    typeof bundleSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(bundleSha256) ||
    typeof repositorySha256 !== 'string' || !/^[a-f0-9]{64}$/.test(repositorySha256) ||
    typeof publicKeySha256 !== 'string' || !/^[a-f0-9]{64}$/.test(publicKeySha256) ||
    typeof ostreeCommit !== 'string' || !/^[a-f0-9]{64}$/.test(ostreeCommit)
  ) throw new Error('Invalid provenance fields')
  desktopReleaseVersion(tag, version, buildRunId)
  let url: URL
  try { url = new URL(updateUrl) } catch { throw new Error('Invalid update URL') }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || /\s/.test(updateUrl)) throw new Error('Invalid update URL')
  if (
    tag !== expected.tag || sourceSha !== expected.sourceSha || workflowSha !== expected.workflowSha ||
    buildRunId !== expected.runId || appId !== expected.appId || updateUrl !== expected.updateUrl ||
    signingFingerprint.toUpperCase() !== expected.fingerprint.toUpperCase()
  ) throw new Error('Staged artifact does not match release configuration')
  await checkFile(directory, bundle, bundleSha256)
  await checkFile(directory, 'public.gpg', publicKeySha256)
  await checkFile(directory, 'repository.tar.gz', repositorySha256)
  return { bundle, ostreeCommit }
}

if (import.meta.main) {
  const [directory, tag, sourceSha, workflowSha, runId, appId, updateUrl, fingerprint] = process.argv.slice(2)
  if (!directory || !tag || !sourceSha || !workflowSha || !runId || !appId || !updateUrl || !fingerprint) {
    throw new Error('Expected directory, release, commits, run, app ID, update URL, and fingerprint')
  }
  console.log(JSON.stringify(await verifyLinuxStage(directory, { tag, sourceSha, workflowSha, runId, appId, updateUrl, fingerprint })))
}
